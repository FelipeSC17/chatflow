import { z } from 'zod';
import { apiGet, apiSend } from './api';

export const roleSchema = z.enum(['administrador', 'atendente']);
export type Role = z.infer<typeof roleSchema>;

export const userSchema = z.object({
  id: z.string(),
  name: z.string(),
  email: z.string(),
  role: roleSchema,
});
export type User = z.infer<typeof userSchema>;

const statusSchema = z.object({ needsSetup: z.boolean(), user: userSchema.nullable() });
const userResponseSchema = z.object({ user: userSchema });
const okSchema = z.object({ ok: z.boolean() });

export const ROLE_LABEL: Record<Role, string> = { administrador: 'Administrador', atendente: 'Atendente' };

export const authApi = {
  status: () => apiGet('/api/auth/status', statusSchema),
  setup: (input: { name: string; email: string; password: string }) => apiSend('POST', '/api/auth/setup', input, userResponseSchema),
  login: (input: { email: string; password: string }) => apiSend('POST', '/api/auth/login', input, userResponseSchema),
  logout: () => apiSend('POST', '/api/auth/logout', {}, okSchema),
};
