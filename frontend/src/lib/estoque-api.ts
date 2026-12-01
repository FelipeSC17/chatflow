import { z } from 'zod';
import { apiGet, apiSend } from './api';

const materialSchema = z.object({
  id: z.string(),
  name: z.string(),
  code: z.string().nullable(),
  unit: z.string(),
  costCents: z.number(),
  priceCents: z.number(),
  quantity: z.number(),
  minQuantity: z.number(),
  active: z.boolean(),
  low: z.boolean(),
});
export type Material = z.infer<typeof materialSchema>;

const movementSchema = z.object({
  id: z.string(),
  material: z.string(),
  unit: z.string(),
  kind: z.enum(['entrada', 'saida', 'estorno', 'ajuste']),
  quantity: z.number(),
  balance: z.number(),
  protocol: z.string().nullable(),
  note: z.string().nullable(),
  userName: z.string().nullable(),
  createdAt: z.string(),
});
export type Movement = z.infer<typeof movementSchema>;

export const BILLING_STATUSES = ['pendente', 'faturado', 'pago'] as const;
export type BillingStatus = (typeof BILLING_STATUSES)[number];
export const BILLING_LABEL: Record<BillingStatus, string> = { pendente: 'Pendente', faturado: 'Faturado', pago: 'Pago' };

const reportSchema = z.object({
  items: z.array(
    z.object({
      id: z.string(),
      protocol: z.string(),
      type: z.string(),
      requesterName: z.string(),
      location: z.string(),
      closedAt: z.string().nullable(),
      billingStatus: z.enum(BILLING_STATUSES),
      materialsCents: z.number(),
      laborCents: z.number(),
      totalCents: z.number(),
      costCents: z.number(),
    }),
  ),
  summary: z.object({
    count: z.number(),
    totalCents: z.number(),
    materialsCents: z.number(),
    laborCents: z.number(),
    costCents: z.number(),
    pendenteCents: z.number(),
    faturadoCents: z.number(),
    pagoCents: z.number(),
  }),
});
export type BillingReport = z.infer<typeof reportSchema>;

export interface MaterialInput {
  name: string;
  code: string;
  unit: string;
  costCents: number;
  priceCents: number;
  minQuantity: string;
  active?: boolean;
}

const ok = z.object({ ok: z.boolean() });

export const estoqueApi = {
  materials: () => apiGet('/api/materiais', z.object({ items: z.array(materialSchema) })).then((r) => r.items),
  createMaterial: (input: MaterialInput & { quantity: string }) => apiSend('POST', '/api/materiais', input, z.object({ item: materialSchema })),
  updateMaterial: (id: string, input: MaterialInput) => apiSend('PUT', `/api/materiais/${id}`, input, ok),
  move: (id: string, input: { kind: 'entrada' | 'ajuste'; quantity: string; note: string }) => apiSend('POST', `/api/materiais/${id}/movimentos`, input, z.object({ item: materialSchema })),
  movements: (materialId?: string) => apiGet(`/api/movimentos${materialId ? `?material=${materialId}` : ''}`, z.object({ items: z.array(movementSchema) })).then((r) => r.items),

  useInRequest: (requestId: string, materialId: string, quantity: string) => apiSend('POST', `/api/pedidos/${requestId}/materiais`, { materialId, quantity }, ok),
  removeFromRequest: (requestId: string, itemId: string) => apiSend('DELETE', `/api/pedidos/${requestId}/materiais/${itemId}`, {}, ok),

  billing: (f: { de?: string; ate?: string; situacao?: BillingStatus }) => {
    const params = new URLSearchParams();
    for (const [k, v] of Object.entries(f)) if (v) params.set(k, v);
    return apiGet(`/api/faturamento?${params}`, reportSchema);
  },
};

/** 1250 → "R$ 12,50" */
export const formatBRL = (cents: number) => (cents / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

/** "12,50" / "R$ 1.234,5" → 1250 / 123450. Vazio → 0. Inválido → null. */
export function parseBRL(text: string): number | null {
  const clean = text.replace(/[R$\s]/g, '').trim();
  if (!clean) return 0;
  const normalized = clean.includes(',') ? clean.replace(/\./g, '').replace(',', '.') : clean;
  const n = Number(normalized);
  return Number.isFinite(n) && n >= 0 ? Math.round(n * 100) : null;
}

/** 1250 → "12,50" (para preencher um campo). */
export const centsToInput = (cents: number) => (cents / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** 2.5 → "2,5" */
export const formatQty = (n: number) => n.toLocaleString('pt-BR', { maximumFractionDigits: 3 });
