import { Router } from 'express';
import { z } from 'zod';
import { AppError } from '../../lib/errors.js';
import { prisma } from '../../lib/prisma.js';
import { normalizePhone, sanitizeText } from '../../lib/text.js';
import { audit } from '../auditoria/auditoria.service.js';
import { requireAdmin } from '../auth/auth.middleware.js';
import { getRequest } from '../pedidos/pedidos.service.js';
import { getCompanyInfo } from '../settings/settings.service.js';

const id = z.string().min(1).max(40);

// ─── Técnicos (todos veem; o administrador cadastra) ─────────

const technicianSchema = z.object({
  name: z
    .string({ error: 'Informe o nome' })
    .transform((v) => sanitizeText(v, 80) ?? '')
    .refine((v) => v.length >= 2, 'Informe o nome'),
  phone: z
    .string()
    .trim()
    .optional()
    .transform((v, ctx) => {
      if (!v) return null;
      const n = normalizePhone(v);
      if (!n) {
        ctx.addIssue({ code: 'custom', message: 'Telefone inválido. Use DDD + número.' });
        return z.NEVER;
      }
      return n;
    }),
  role: z
    .string()
    .optional()
    .transform((v) => sanitizeText(v ?? '', 60)),
  active: z.boolean().optional(),
});

const toTechnician = (t: { id: string; name: string; phone: string | null; role: string | null; active: boolean; _count?: { requests: number } }) => ({
  id: t.id,
  name: t.name,
  phone: t.phone,
  role: t.role,
  active: t.active,
  requests: t._count?.requests ?? 0,
});

export const osRouter = Router();

osRouter.get('/tecnicos', async (_req, res) => {
  const items = await prisma.technician.findMany({ orderBy: [{ active: 'desc' }, { name: 'asc' }], include: { _count: { select: { requests: true } } } });
  res.json({ items: items.map(toTechnician) });
});

osRouter.post('/tecnicos', requireAdmin, async (req, res) => {
  const data = technicianSchema.parse(req.body);
  const t = await prisma.technician.create({ data });
  await audit(req, { action: 'tecnico.criado', target: t.name });
  res.status(201).json({ item: toTechnician(t) });
});

osRouter.put('/tecnicos/:id', requireAdmin, async (req, res) => {
  const { count } = await prisma.technician.updateMany({ where: { id: id.parse(req.params.id) }, data: technicianSchema.parse(req.body) });
  if (count === 0) throw new AppError('Técnico não encontrado', 404);
  res.json({ ok: true });
});

/** Só apaga quem nunca teve pedido: com histórico, o caminho é desativar (as OS antigas continuam com o nome). */
osRouter.delete('/tecnicos/:id', requireAdmin, async (req, res) => {
  const t = await prisma.technician.findUnique({ where: { id: id.parse(req.params.id) }, include: { _count: { select: { requests: true } } } });
  if (!t) throw new AppError('Técnico não encontrado', 404);
  if (t._count.requests > 0) throw new AppError('Este técnico já tem pedidos. Desative em vez de apagar.', 409);
  await prisma.technician.delete({ where: { id: t.id } });
  await audit(req, { action: 'tecnico.apagado', target: t.name });
  res.json({ ok: true });
});

// ─── Ordem de serviço ────────────────────────────────────────

const MAX_ORDERS = 50;

const idsSchema = z
  .string({ error: 'Escolha os pedidos' })
  .transform((v) => [...new Set(v.split(',').map((s) => s.trim()).filter(Boolean))])
  .pipe(z.array(id).min(1, 'Escolha os pedidos').max(MAX_ORDERS, `No máximo ${MAX_ORDERS} ordens de serviço por vez`));

/** Tudo o que a página de impressão precisa: os dados da empresa e de cada pedido. */
osRouter.get('/os', async (req, res) => {
  const ids = idsSchema.parse(req.query.ids);
  const [company, orders] = await Promise.all([getCompanyInfo(), Promise.all(ids.map((i) => getRequest(i)))]);
  res.json({ company, orders: orders.map(({ events: _events, ...order }) => order) });
});

/** Registra no histórico de cada pedido que a OS foi impressa (e por quem). */
osRouter.post('/os/impressa', async (req, res) => {
  const ids = idsSchema.parse(z.object({ ids: z.array(z.string()) }).parse(req.body).ids.join(','));
  const { count } = await prisma.requestEvent.createMany({
    data: (await prisma.request.findMany({ where: { id: { in: ids } }, select: { id: true } })).map((r) => ({
      requestId: r.id,
      kind: 'edicao',
      text: 'Ordem de serviço impressa',
      userName: req.admin!.name,
    })),
  });
  res.json({ registered: count });
});
