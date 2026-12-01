import { z } from 'zod';
import { apiGet, apiSend } from './api';
import { requestSchema } from './pedidos-api';

const companySchema = z.object({ name: z.string(), phone: z.string().nullable(), address: z.string().nullable(), document: z.string().nullable() });
export type CompanyInfo = z.infer<typeof companySchema>;

const technicianSchema = z.object({ id: z.string(), name: z.string(), phone: z.string().nullable(), role: z.string().nullable(), active: z.boolean(), requests: z.number() });
export type Technician = z.infer<typeof technicianSchema>;

export const osApi = {
  orders: (ids: string[]) => apiGet(`/api/os?ids=${ids.map(encodeURIComponent).join(',')}`, z.object({ company: companySchema, orders: z.array(requestSchema) })),
  markPrinted: (ids: string[]) => apiSend('POST', '/api/os/impressa', { ids }, z.object({ registered: z.number() })),

  technicians: () => apiGet('/api/tecnicos', z.object({ items: z.array(technicianSchema) })).then((r) => r.items),
  createTechnician: (input: TechnicianInput) => apiSend('POST', '/api/tecnicos', input, z.object({ item: technicianSchema })),
  updateTechnician: (id: string, input: TechnicianInput & { active?: boolean }) => apiSend('PUT', `/api/tecnicos/${id}`, input, z.object({ ok: z.boolean() })),
  deleteTechnician: (id: string) => apiSend('DELETE', `/api/tecnicos/${id}`, {}, z.object({ ok: z.boolean() })),
};

export interface TechnicianInput {
  name: string;
  phone: string;
  role: string;
}

/** Endereço da página de impressão (abre numa aba nova). */
export const osUrl = (ids: string[]) => `/imprimir/os?ids=${ids.join(',')}`;
