import { z } from 'zod';
import { apiGet, apiSend } from './api';

export const messageSchema = z.object({
  id: z.string(),
  role: z.enum(['cliente', 'bot', 'atendente', 'sistema']),
  content: z.string(),
  mediaFile: z.string().nullable(),
  userName: z.string().nullable().optional(),
  createdAt: z.string(),
});
export type ChatMessage = z.infer<typeof messageSchema>;

const conversationSchema = z.object({
  id: z.string(),
  channel: z.string(),
  status: z.enum(['bot', 'humano', 'encerrada']),
  contact: z.object({ name: z.string().nullable(), phone: z.string().nullable() }),
  messages: z.array(messageSchema),
  requests: z.array(z.object({ id: z.string(), protocol: z.string() })),
});
export type Conversation = z.infer<typeof conversationSchema>;

const wrapped = z.object({ conversation: conversationSchema });
const sentSchema = z.object({ status: conversationSchema.shape.status, messages: z.array(messageSchema) });

export const simulatorApi = {
  start: (name: string) => apiSend('POST', '/api/simulador/conversas', { name }, wrapped).then((r) => r.conversation),
  get: (id: string) => apiGet(`/api/simulador/conversas/${id}`, wrapped).then((r) => r.conversation),
  send: (id: string, input: { text?: string; image?: string }) => apiSend('POST', `/api/simulador/conversas/${id}/mensagens`, input, sentSchema),
  clear: () => apiSend('DELETE', '/api/simulador/testes', {}, z.object({ requests: z.number(), conversations: z.number() })),
};
