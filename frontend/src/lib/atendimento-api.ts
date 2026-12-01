import { z } from 'zod';
import { apiGet, apiSend } from './api';
import { messageSchema } from './chat-api';

export const VIEWS = ['aguardando', 'minhas', 'atendimento', 'robo', 'encerradas'] as const;
export type View = (typeof VIEWS)[number];

export const VIEW_LABEL: Record<View, string> = {
  aguardando: 'Aguardando',
  minhas: 'Minhas',
  atendimento: 'Em atendimento',
  robo: 'Com o robô',
  encerradas: 'Encerradas',
};

const statusSchema = z.enum(['bot', 'humano', 'encerrada']);
const userRef = z.object({ id: z.string(), name: z.string() }).nullable();

const summarySchema = z.object({
  id: z.string(),
  channel: z.string(),
  status: statusSchema,
  contact: z.object({ name: z.string().nullable(), phone: z.string().nullable() }),
  assignedUser: userRef,
  queue: z.object({ id: z.string(), name: z.string() }).nullable(),
  lastMessage: z.object({ role: z.string(), content: z.string(), createdAt: z.string() }).nullable(),
  awaitingReply: z.boolean(),
  lastMessageAt: z.string(),
});
export type ConversationSummary = z.infer<typeof summarySchema>;

const detailSchema = z.object({
  id: z.string(),
  channel: z.string(),
  status: statusSchema,
  contact: z.object({ name: z.string().nullable(), phone: z.string().nullable() }),
  assignedUser: userRef,
  closedAt: z.string().nullable(),
  messages: z.array(messageSchema),
  requests: z.array(z.object({ id: z.string(), protocol: z.string(), type: z.string(), status: z.string(), isTest: z.boolean() })),
  farewell: z.string(),
});
export type ConversationDetail = z.infer<typeof detailSchema>;

const listSchema = z.object({
  conversations: z.array(summarySchema),
  counts: z.object({ aguardando: z.number(), minhas: z.number(), atendimento: z.number(), robo: z.number() }),
});
const wrapped = z.object({ conversation: detailSchema });

const quickSchema = z.object({ id: z.string(), title: z.string(), text: z.string() });
export type QuickReply = z.infer<typeof quickSchema>;

export const atendimentoApi = {
  list: (f: { view: View; typeId?: string; q?: string; tests?: boolean }, signal?: AbortSignal) => {
    const params = new URLSearchParams({ aba: f.view });
    if (f.typeId) params.set('tipo', f.typeId);
    if (f.q) params.set('q', f.q);
    if (f.tests) params.set('testes', '1');
    return apiGet(`/api/conversas?${params}`, listSchema, { signal });
  },
  summary: (signal?: AbortSignal) => apiGet('/api/conversas/resumo', z.object({ aguardando: z.number(), minhasSemResposta: z.number() }), { signal }),
  get: (id: string, signal?: AbortSignal) => apiGet(`/api/conversas/${id}`, wrapped, { signal }).then((r) => r.conversation),
  assume: (id: string, force = false) => apiSend('POST', `/api/conversas/${id}/assumir`, { forcar: force }, wrapped).then((r) => r.conversation),
  reply: (id: string, text: string) => apiSend('POST', `/api/conversas/${id}/mensagens`, { text }, wrapped).then((r) => r.conversation),
  giveBack: (id: string) => apiSend('POST', `/api/conversas/${id}/devolver`, {}, wrapped).then((r) => r.conversation),
  close: (id: string, farewell?: string) => apiSend('POST', `/api/conversas/${id}/encerrar`, farewell ? { despedida: farewell } : {}, wrapped).then((r) => r.conversation),

  quickReplies: () => apiGet('/api/mensagens-rapidas', z.object({ items: z.array(quickSchema) })).then((r) => r.items),
  createQuick: (input: { title: string; text: string }) => apiSend('POST', '/api/mensagens-rapidas', input, z.object({ item: quickSchema })),
  updateQuick: (id: string, input: { title: string; text: string }) => apiSend('PUT', `/api/mensagens-rapidas/${id}`, input, z.object({ ok: z.boolean() })),
  deleteQuick: (id: string) => apiSend('DELETE', `/api/mensagens-rapidas/${id}`, {}, z.object({ ok: z.boolean() })),
};

/** "há 5 min", "há 2 h", "ontem" ou a data. */
export function timeAgo(iso: string, now = Date.now()): string {
  const minutes = Math.floor((now - new Date(iso).getTime()) / 60_000);
  if (minutes < 1) return 'agora';
  if (minutes < 60) return `há ${minutes} min`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `há ${hours} h`;
  if (hours < 48) return 'ontem';
  return new Date(iso).toLocaleDateString('pt-BR');
}
