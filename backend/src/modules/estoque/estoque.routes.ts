import { Router } from 'express';
import { z } from 'zod';
import { sanitizeText } from '../../lib/text.js';
import { audit } from '../auditoria/auditoria.service.js';
import { requireAdmin } from '../auth/auth.middleware.js';
import * as estoque from './estoque.service.js';
import { BILLING_STATUSES, billingReport } from './faturamento.service.js';

const id = z.string().min(1).max(40);

/** Quantidade: aceita "2,5" ou 2.5; até 3 casas; nunca negativa nem absurda. */
export const quantitySchema = (label = 'a quantidade', allowZero = false) =>
  z
    .union([z.number(), z.string()])
    .transform((v, ctx) => {
      const n = typeof v === 'number' ? v : Number(String(v).replace(/\./g, '').replace(',', '.'));
      if (!Number.isFinite(n) || n < 0 || (!allowZero && n === 0) || n > 1_000_000) {
        ctx.addIssue({ code: 'custom', message: `Informe ${label}` });
        return z.NEVER;
      }
      return estoque.round3(n);
    });

/** Dinheiro em centavos (o painel já manda em centavos). */
export const centsSchema = z.number({ error: 'Valor inválido' }).int('Valor inválido').min(0, 'Valor inválido').max(100_000_000, 'Valor muito alto');

const materialSchema = z.object({
  name: z
    .string({ error: 'Informe o nome do material' })
    .transform((v) => sanitizeText(v, 80) ?? '')
    .refine((v) => v.length >= 2, 'Informe o nome do material'),
  code: z
    .string()
    .optional()
    .transform((v) => sanitizeText(v ?? '', 30)),
  unit: z
    .string({ error: 'Informe a unidade' })
    .transform((v) => sanitizeText(v, 12) ?? '')
    .refine((v) => v.length >= 1, 'Informe a unidade'),
  costCents: centsSchema.default(0),
  priceCents: centsSchema.default(0),
  minQuantity: quantitySchema('o estoque mínimo', true).default(0),
  active: z.boolean().optional(),
});

const note = z
  .string()
  .optional()
  .transform((v) => sanitizeText(v ?? '', 200));

export const estoqueRouter = Router();

// ─── Materiais (toda a equipe consulta; o administrador cadastra e movimenta) ───

estoqueRouter.get('/materiais', async (_req, res) => {
  res.json({ items: await estoque.listMaterials() });
});

estoqueRouter.post('/materiais', requireAdmin, async (req, res) => {
  const input = materialSchema.extend({ quantity: quantitySchema('o estoque inicial', true).default(0) }).parse(req.body);
  const item = await estoque.createMaterial(input, req.admin!.name);
  await audit(req, { action: 'material.criado', target: item.name });
  res.status(201).json({ item });
});

estoqueRouter.put('/materiais/:id', requireAdmin, async (req, res) => {
  await estoque.updateMaterial(id.parse(req.params.id), materialSchema.parse(req.body));
  await audit(req, { action: 'material.alterado', target: String(req.params.id) });
  res.json({ ok: true });
});

estoqueRouter.post('/materiais/:id/movimentos', requireAdmin, async (req, res) => {
  const input = z
    .object({ kind: z.enum(['entrada', 'ajuste']), quantity: quantitySchema('a quantidade', true), note })
    .refine((v) => v.kind === 'ajuste' || v.quantity > 0, 'Informe a quantidade que entrou')
    .parse(req.body);
  const item = await estoque.moveStock(id.parse(req.params.id), input, req.admin!.name);
  await audit(req, { action: `estoque.${input.kind}`, target: item.name, details: { quantidade: input.quantity } });
  res.status(201).json({ item });
});

estoqueRouter.get('/movimentos', async (req, res) => {
  const materialId = id.optional().parse(req.query.material || undefined);
  res.json({ items: await estoque.listMovements(materialId) });
});

// ─── Materiais usados no pedido (toda a equipe) ──────────────

estoqueRouter.post('/pedidos/:id/materiais', async (req, res) => {
  const { materialId, quantity } = z.object({ materialId: id, quantity: quantitySchema() }).parse(req.body);
  await estoque.addToRequest(id.parse(req.params.id), materialId, quantity, req.admin!.name);
  res.status(201).json({ ok: true });
});

estoqueRouter.delete('/pedidos/:id/materiais/:item', async (req, res) => {
  await estoque.removeFromRequest(id.parse(req.params.id), id.parse(req.params.item), req.admin!.name);
  res.json({ ok: true });
});

// ─── Faturamento (só o administrador) ────────────────────────

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Data inválida');

estoqueRouter.get('/faturamento', requireAdmin, async (req, res) => {
  const f = z
    .object({ de: day.optional(), ate: day.optional(), situacao: z.enum(BILLING_STATUSES).optional() })
    .refine((v) => !v.de || !v.ate || v.de <= v.ate, 'A data inicial é depois da final')
    .parse(req.query);
  res.json(await billingReport({ from: f.de, to: f.ate, status: f.situacao }));
});
