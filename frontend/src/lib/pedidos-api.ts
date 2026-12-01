import { z } from 'zod';
import { apiGet, apiSend } from './api';

export const STATUSES = ['aberto', 'andamento', 'concluido', 'cancelado'] as const;
export const statusSchema = z.enum(STATUSES);
export type Status = z.infer<typeof statusSchema>;

export const prioritySchema = z.enum(['normal', 'urgente']);
export type Priority = z.infer<typeof prioritySchema>;

export const STATUS_LABEL: Record<Status, string> = {
  aberto: 'Aberto',
  andamento: 'Em andamento',
  concluido: 'Concluído',
  cancelado: 'Cancelado',
};

export const serviceTypeSchema = z.object({ id: z.string(), name: z.string(), active: z.boolean(), requests: z.number() });
export type ServiceType = z.infer<typeof serviceTypeSchema>;

export const requestSchema = z.object({
  id: z.string(),
  protocol: z.string(),
  type: z.object({ id: z.string(), name: z.string() }),
  description: z.string(),
  location: z.string(),
  requesterName: z.string(),
  requesterPhone: z.string().nullable(),
  priority: prioritySchema,
  status: statusSchema,
  source: z.enum(['manual', 'whatsapp']),
  createdAt: z.string(),
  updatedAt: z.string(),
  closedAt: z.string().nullable(),
  photoFile: z.string().nullable(),
  isTest: z.boolean(),
  conversationId: z.string().nullable(),
  prismaLaunchedAt: z.string().nullable(),
  technician: z.object({ id: z.string(), name: z.string(), phone: z.string().nullable(), role: z.string().nullable() }).nullable(),
  scheduledAt: z.string().nullable(),
  instructions: z.string().nullable(),
  materials: z.array(
    z.object({ id: z.string(), materialId: z.string(), name: z.string(), unit: z.string(), quantity: z.number(), unitPriceCents: z.number(), subtotalCents: z.number() }),
  ),
  billingStatus: z.enum(['pendente', 'faturado', 'pago']),
  billedAt: z.string().nullable(),
  paidAt: z.string().nullable(),
  materialsCents: z.number(),
  laborCents: z.number(),
  totalCents: z.number(),
  costCents: z.number(),
});
export type MaintenanceRequest = z.infer<typeof requestSchema>;

const eventSchema = z.object({ id: z.string(), kind: z.string(), text: z.string(), userName: z.string().nullable(), createdAt: z.string() });
export const requestDetailSchema = requestSchema.extend({ events: z.array(eventSchema) });
export type RequestDetail = z.infer<typeof requestDetailSchema>;

const listSchema = z.object({ requests: z.array(requestSchema), counts: z.record(statusSchema, z.number()) });
const okSchema = z.object({ ok: z.boolean() });
const detail = z.object({ request: requestDetailSchema });

export interface RequestInput {
  typeId: string;
  description: string;
  location: string;
  requesterName: string;
  requesterPhone: string;
  priority: Priority;
}

export const pedidosApi = {
  types: () => apiGet('/api/tipos', z.object({ types: z.array(serviceTypeSchema) })).then((r) => r.types),
  createType: (name: string) => apiSend('POST', '/api/tipos', { name }, z.object({ type: serviceTypeSchema })),
  updateType: (id: string, input: { name?: string; active?: boolean }) => apiSend('PATCH', `/api/tipos/${id}`, input, okSchema),
  deleteType: (id: string) => apiSend('DELETE', `/api/tipos/${id}`, {}, okSchema),

  list: (filters: { status?: Status; typeId?: string; q?: string }, signal?: AbortSignal) => {
    const params = new URLSearchParams();
    for (const [k, v] of Object.entries(filters)) if (v) params.set(k, v);
    const qs = params.toString();
    return apiGet(`/api/pedidos${qs ? `?${qs}` : ''}`, listSchema, { signal });
  },
  get: (id: string) => apiGet(`/api/pedidos/${id}`, detail).then((r) => r.request),
  create: (input: RequestInput) => apiSend('POST', '/api/pedidos', input, z.object({ request: requestSchema })).then((r) => r.request),
  update: (
    id: string,
    input: Partial<RequestInput> & { status?: Status; note?: string; prismaLaunched?: boolean; technicianId?: string | null; scheduledAt?: string | null; instructions?: string | null; laborCents?: number; billingStatus?: 'pendente' | 'faturado' | 'pago' },
  ) =>
    apiSend('PATCH', `/api/pedidos/${id}`, input, detail).then((r) => r.request),
  addNote: (id: string, text: string) => apiSend('POST', `/api/pedidos/${id}/notas`, { text }, detail).then((r) => r.request),
};

/** 5511988887777 → (11) 98888-7777 */
export function formatPhone(phone: string | null) {
  if (!phone) return '';
  const d = phone.startsWith('55') ? phone.slice(2) : phone;
  if (d.length < 10) return phone;
  return `(${d.slice(0, 2)}) ${d.slice(2, d.length - 4)}-${d.slice(-4)}`;
}

/** "Hoje, 09:42", "Ontem, 17:30" ou "03/11/2026, 14:02". */
export function formatWhen(iso: string) {
  const date = new Date(iso);
  const time = date.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const days = Math.round((startOfDay(new Date()) - startOfDay(date)) / 86_400_000);
  if (days === 0) return `Hoje, ${time}`;
  if (days === 1) return `Ontem, ${time}`;
  return `${date.toLocaleDateString('pt-BR')}, ${time}`;
}
