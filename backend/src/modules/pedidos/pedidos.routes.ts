import { Router } from 'express';
import { z } from 'zod';
import { AppError } from '../../lib/errors.js';
import { normalizePhone, sanitizeText } from '../../lib/text.js';
import { audit } from '../auditoria/auditoria.service.js';
import { requireAdmin } from '../auth/auth.middleware.js';
import * as pedidos from './pedidos.service.js';

/** Texto obrigatório, limpo e com tamanho máximo. */
const text = (label: string, max: number, min = 2) =>
  z
    .string({ error: `Informe ${label}` })
    .transform((v) => sanitizeText(v, max) ?? '')
    .refine((v) => v.length >= min, `Informe ${label}`);

const phone = z
  .string()
  .trim()
  .transform((v, ctx) => {
    if (v === '') return null;
    const normalized = normalizePhone(v);
    if (!normalized) {
      ctx.addIssue({ code: 'custom', message: 'Telefone inválido. Use DDD + número.' });
      return z.NEVER;
    }
    return normalized;
  })
  .nullable();

const id = z.string().min(1).max(40);

const createSchema = z.object({
  typeId: id,
  description: text('o defeito', 2000, 5),
  location: text('o local', 300),
  requesterName: text('quem pediu', 120),
  requesterPhone: phone.optional(),
  priority: z.enum(pedidos.PRIORITIES).default('normal'),
});

const updateSchema = z
  .object({
    typeId: id,
    description: text('o defeito', 2000, 5),
    location: text('o local', 300),
    requesterName: text('quem pediu', 120),
    requesterPhone: phone,
    priority: z.enum(pedidos.PRIORITIES),
    status: z.enum(pedidos.STATUSES),
    note: z.string().transform((v) => sanitizeText(v, 500) ?? undefined),
    prismaLaunched: z.boolean(),
    technicianId: id.nullable(),
    laborCents: z.number({ error: 'Valor inválido' }).int('Valor inválido').min(0, 'Valor inválido').max(100_000_000, 'Valor muito alto'),
    billingStatus: z.enum(['pendente', 'faturado', 'pago']),
    scheduledAt: z.iso
      .datetime({ offset: true, error: 'Data prevista inválida' })
      .nullable()
      .transform((v) => (v ? new Date(v) : null)),
    instructions: z
      .string()
      .max(2000, 'Instruções muito longas')
      // eslint-disable-next-line no-control-regex
      .transform((v) => v.replace(/[\u0000-\u0009\u000B\u000C\u000E-\u001F\u007F]/g, '').replace(/\r\n?/g, '\n').trim() || null)
      .nullable(),
  })
  .partial();

const listSchema = z.object({
  status: z.enum(pedidos.STATUSES).optional(),
  typeId: id.optional(),
  q: z
    .string()
    .max(80)
    .transform((v) => sanitizeText(v, 80) ?? undefined)
    .optional(),
});

const typeNameSchema = text('o nome do tipo', 40);

export const pedidosRouter = Router();

// ─── Tipos de serviço (todos veem; só o administrador muda) ───

pedidosRouter.get('/tipos', async (_req, res) => {
  res.json({ types: await pedidos.listTypes() });
});

pedidosRouter.post('/tipos', requireAdmin, async (req, res) => {
  const type = await pedidos.createType(z.object({ name: typeNameSchema }).parse(req.body).name);
  await audit(req, { action: 'tipo.criado', target: type.name });
  res.status(201).json({ type });
});

pedidosRouter.patch('/tipos/:id', requireAdmin, async (req, res) => {
  const input = z.object({ name: typeNameSchema.optional(), active: z.boolean().optional() }).parse(req.body);
  await pedidos.updateType(id.parse(req.params.id), input);
  await audit(req, { action: 'tipo.alterado', target: String(req.params.id), details: input });
  res.json({ ok: true });
});

pedidosRouter.delete('/tipos/:id', requireAdmin, async (req, res) => {
  await pedidos.deleteType(id.parse(req.params.id));
  await audit(req, { action: 'tipo.apagado', target: String(req.params.id) });
  res.json({ ok: true });
});

// ─── Pedidos ─────────────────────────────────────────────────

pedidosRouter.get('/pedidos', async (req, res) => {
  res.json(await pedidos.listRequests(listSchema.parse(req.query)));
});

pedidosRouter.post('/pedidos', async (req, res) => {
  const request = await pedidos.createRequest(createSchema.parse(req.body), req.admin!.name);
  res.status(201).json({ request });
});

pedidosRouter.get('/pedidos/:id', async (req, res) => {
  res.json({ request: await pedidos.getRequest(id.parse(req.params.id)) });
});

pedidosRouter.patch('/pedidos/:id', async (req, res) => {
  const input = updateSchema.parse(req.body);
  // Valores e faturamento ficam com o administrador.
  if ((input.billingStatus !== undefined || input.laborCents !== undefined) && req.admin!.role !== 'administrador') {
    throw new AppError('Só o administrador muda valores e faturamento', 403);
  }
  const request = await pedidos.updateRequest(id.parse(req.params.id), input, req.admin!.name);
  res.json({ request });
});

pedidosRouter.post('/pedidos/:id/notas', async (req, res) => {
  const { text: note } = z.object({ text: text('a anotação', 1000) }).parse(req.body);
  res.status(201).json({ request: await pedidos.addNote(id.parse(req.params.id), note, req.admin!.name) });
});
