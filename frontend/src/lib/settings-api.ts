import { z } from 'zod';
import { apiGet, apiSend } from './api';

const okSchema = z.object({ ok: z.boolean() });
const whatsappSchema = z.object({ configured: z.boolean(), state: z.string() });
export type WhatsappStatus = z.infer<typeof whatsappSchema>;

export interface CompanyData {
  name: string;
  phone: string;
  address: string;
  document: string;
}

export const settingsApi = {
  company: () => apiGet('/api/empresa', z.object({ name: z.string(), phone: z.string().nullable(), address: z.string().nullable(), document: z.string().nullable(), timezone: z.string() })),
  saveCompany: (data: CompanyData) => apiSend('PUT', '/api/empresa', data, okSchema),

  whatsapp: (signal?: AbortSignal) => apiGet('/api/whatsapp', whatsappSchema, { signal }),
  qrcode: () => apiSend('POST', '/api/whatsapp/qrcode', {}, z.object({ qrcode: z.string().nullable(), pairingCode: z.string().nullable() })),
  disconnect: () => apiSend('POST', '/api/whatsapp/desconectar', {}, okSchema),
};
