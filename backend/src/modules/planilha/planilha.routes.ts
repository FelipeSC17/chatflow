import { Router } from 'express';
import { z } from 'zod';
import { AppError } from '../../lib/errors.js';
import { audit } from '../auditoria/auditoria.service.js';
import { requireAdmin } from '../auth/auth.middleware.js';
import { STATUSES } from '../pedidos/pedidos.service.js';
import * as google from './planilha.google.js';
import { exportWorkbook, markLaunched, type ExportFilters } from './planilha.service.js';

const day = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Data inválida')
  .refine((v) => !Number.isNaN(Date.parse(v)), 'Data inválida');

const filtersSchema = z
  .object({
    de: day.optional(),
    ate: day.optional(),
    tipo: z.string().min(1).max(40).optional(),
    situacao: z.enum(STATUSES).optional(),
    pendentes: z.enum(['1', '0']).optional(),
    limite: z.iso.datetime().optional(),
  })
  .refine((f) => !f.de || !f.ate || f.de <= f.ate, 'A data inicial é depois da final')
  .transform(
    (f): ExportFilters => ({
      from: f.de,
      to: f.ate,
      typeId: f.tipo,
      status: f.situacao,
      onlyPending: f.pendentes === '1',
      until: f.limite ? new Date(f.limite) : undefined,
    }),
  );

const XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

export const planilhaRouter = Router();

// ─── Excel para baixar (toda a equipe) ───────────────────────

planilhaRouter.get('/planilha/excel', async (req, res) => {
  const { total, file } = await exportWorkbook(filtersSchema.parse(req.query));
  const today = new Date().toISOString().slice(0, 10);
  res.setHeader('Content-Type', XLSX);
  res.setHeader('Content-Disposition', `attachment; filename="pedidos-${today}.xlsx"`);
  res.setHeader('X-Total-Pedidos', String(total));
  res.setHeader('Cache-Control', 'no-store');
  res.send(file);
});

planilhaRouter.post('/planilha/lancados', async (req, res) => {
  const filters = filtersSchema.parse(req.body);
  // Sem o "limite", pedidos que chegaram depois do download seriam marcados sem estar na planilha.
  if (!filters.until) throw new AppError('Baixe a planilha antes de marcar os pedidos', 400);
  const marked = await markLaunched(filters, req.admin!.name);
  await audit(req, { action: 'planilha.lancados', details: { marcados: marked } });
  res.json({ marked });
});

// ─── Planilha Google (só o administrador configura) ──────────

planilhaRouter.get('/planilha/google', requireAdmin, async (_req, res) => {
  res.json(await google.getStatus());
});

planilhaRouter.get('/planilha/google/codigo', requireAdmin, async (req, res) => {
  await audit(req, { action: 'planilha.codigo-visto' });
  res.json({ script: await google.getScript() });
});

planilhaRouter.put('/planilha/google', requireAdmin, async (req, res) => {
  const { url } = z
    .object({
      url: z
        .string({ error: 'Cole o endereço do App da Web' })
        .trim()
        .regex(google.SCRIPT_URL, 'Este não é um endereço de App da Web do Google. Ele começa com https://script.google.com/macros/s/ e termina com /exec'),
    })
    .parse(req.body);
  try {
    const result = await google.connect(url);
    await audit(req, { action: 'planilha.ligada' });
    res.json(result);
  } catch (err) {
    // O endereço fica salvo para tentar de novo, mas a pessoa vê na hora o que deu errado.
    throw new AppError(err instanceof Error ? err.message : 'A planilha não respondeu', 502);
  }
});

planilhaRouter.post('/planilha/google/testar', requireAdmin, async (_req, res) => {
  try {
    res.json(await google.sendTest());
  } catch (err) {
    throw new AppError(err instanceof Error ? err.message : 'A planilha não respondeu', 502);
  }
});

planilhaRouter.post('/planilha/google/reenviar', requireAdmin, async (req, res) => {
  await google.resendAll();
  await audit(req, { action: 'planilha.reenviar' });
  res.json({ ok: true });
});

planilhaRouter.delete('/planilha/google', requireAdmin, async (req, res) => {
  await google.disconnect();
  await audit(req, { action: 'planilha.desligada' });
  res.json({ ok: true });
});
