import type { Prisma } from '@prisma/client';
import { whatsappConfig } from '../../config/env.js';
import { evolutionClient } from '../../integrations/evolution/evolution.client.js';
import { AppError } from '../../lib/errors.js';
import { logger } from '../../lib/logger.js';
import { prisma } from '../../lib/prisma.js';
import type { Identity } from '../auth/auth.service.js';
import { renderText } from '../chatbot/chatbot.messages.js';
import { toMessage } from '../conversas/conversas.service.js';
import { protocol } from '../pedidos/pedidos.service.js';
import { getBotConfig } from '../settings/settings.service.js';

const log = logger.child({ module: 'atendimento' });

/**
 * Abas da tela de conversas:
 *  aguardando  — o cliente pediu uma pessoa e ninguém assumiu ainda
 *  minhas      — conversas que eu assumi
 *  atendimento — todas as que estão com alguém da equipe
 *  robo        — o robô está conduzindo
 *  encerradas  — já terminadas
 */
export const VIEWS = ['aguardando', 'minhas', 'atendimento', 'robo', 'encerradas'] as const;
export type View = (typeof VIEWS)[number];

function whereOf(view: View, me: string): Prisma.ConversationWhereInput {
  switch (view) {
    case 'aguardando':
      return { status: 'humano', assignedUserId: null };
    case 'minhas':
      return { status: 'humano', assignedUserId: me };
    case 'atendimento':
      return { status: 'humano', assignedUserId: { not: null } };
    case 'robo':
      return { status: 'bot' };
    case 'encerradas':
      return { status: 'encerrada' };
  }
}

const firstName = (name: string | null | undefined) => name?.trim().split(/\s+/)[0];

const conversationInclude = {
  contact: true,
  assignedUser: { select: { id: true, name: true } },
  // Última mensagem que não é aviso do sistema: mostra na lista e diz se o cliente está esperando.
  messages: { where: { role: { not: 'sistema' } }, orderBy: { createdAt: 'desc' }, take: 1 },
  requests: { orderBy: { number: 'desc' }, take: 1, include: { type: true } },
} satisfies Prisma.ConversationInclude;

type ConversationRow = Prisma.ConversationGetPayload<{ include: typeof conversationInclude }>;

/** Fila da conversa: o tipo que o cliente escolheu no robô ou o do último pedido dela. */
function queueOf(c: ConversationRow, types: Map<string, string>) {
  const typeId = (c.botData as { typeId?: unknown } | null)?.typeId;
  if (typeof typeId === 'string' && types.has(typeId)) return { id: typeId, name: types.get(typeId)! };
  const last = c.requests[0];
  return last ? { id: last.type.id, name: last.type.name } : null;
}

function toSummary(c: ConversationRow, types: Map<string, string>) {
  const last = c.messages[0];
  return {
    id: c.id,
    channel: c.channel,
    status: c.status,
    contact: { name: c.contact.name, phone: c.contact.phone },
    assignedUser: c.assignedUser,
    queue: queueOf(c, types),
    lastMessage: last ? { role: last.role, content: last.mediaFile && !last.content ? '📷 Foto' : last.content.slice(0, 140), createdAt: last.createdAt.toISOString() } : null,
    /** A última fala é do cliente: alguém precisa responder. */
    awaitingReply: last?.role === 'cliente',
    lastMessageAt: c.lastMessageAt.toISOString(),
  };
}

async function typeNames() {
  const types = await prisma.serviceType.findMany({ select: { id: true, name: true } });
  return new Map(types.map((t) => [t.id, t.name]));
}

export interface ListFilters {
  view: View;
  typeId?: string;
  q?: string;
  /** Mostrar também as conversas do simulador (para testar sem celular). */
  tests?: boolean;
}

export async function listConversations(me: Identity, f: ListFilters) {
  const channel = f.tests ? undefined : 'whatsapp';
  const where: Prisma.ConversationWhereInput = { ...whereOf(f.view, me.id), channel };
  if (f.q) {
    const digits = f.q.replace(/\D/g, '');
    where.contact = {
      OR: [{ name: { contains: f.q, mode: 'insensitive' } }, ...(digits.length >= 3 ? [{ phone: { contains: digits } }] : [])],
    };
  }
  const [rows, types, counts] = await Promise.all([
    prisma.conversation.findMany({ where, include: conversationInclude, orderBy: { lastMessageAt: f.view === 'encerradas' ? 'desc' : 'asc' }, take: 200 }),
    typeNames(),
    countViews(me, channel),
  ]);
  // Abertas: quem espera há mais tempo aparece primeiro. Encerradas: as mais recentes.
  let conversations = rows.map((r) => toSummary(r, types));
  if (f.typeId) conversations = conversations.filter((c) => c.queue?.id === f.typeId);
  return { conversations, counts };
}

async function countViews(me: Identity, channel: string | undefined) {
  const count = (view: View) => prisma.conversation.count({ where: { ...whereOf(view, me.id), channel } });
  const [aguardando, minhas, atendimento, robo] = await Promise.all([count('aguardando'), count('minhas'), count('atendimento'), count('robo')]);
  return { aguardando, minhas, atendimento, robo };
}

/** Para o aviso na barra lateral: quantas esperam alguém assumir e quantas das minhas esperam resposta. */
export async function attentionSummary(me: Identity) {
  const [waiting, mine] = await Promise.all([
    prisma.conversation.count({ where: { channel: 'whatsapp', status: 'humano', assignedUserId: null } }),
    prisma.conversation.findMany({ where: { channel: 'whatsapp', status: 'humano', assignedUserId: me.id }, include: conversationInclude }),
  ]);
  return { aguardando: waiting, minhasSemResposta: mine.filter((c) => c.messages[0]?.role === 'cliente').length };
}

export async function getConversationDetail(id: string) {
  const c = await prisma.conversation.findUnique({
    where: { id },
    include: {
      contact: true,
      assignedUser: { select: { id: true, name: true } },
      messages: { orderBy: { createdAt: 'asc' }, take: 500 },
      requests: { orderBy: { number: 'desc' }, include: { type: true } },
    },
  });
  if (!c) throw new AppError('Conversa não encontrada', 404);
  const bot = await getBotConfig();
  return {
    id: c.id,
    channel: c.channel,
    status: c.status,
    contact: { name: c.contact.name, phone: c.contact.phone },
    assignedUser: c.assignedUser,
    closedAt: c.closedAt?.toISOString() ?? null,
    messages: c.messages.map(toMessage),
    requests: c.requests.map((r) => ({ id: r.id, protocol: protocol(r.number), type: r.type.name, status: r.status, isTest: r.isTest })),
    farewell: renderText(bot.texts.despedida, { nome: firstName(c.contact.name), empresa: bot.companyName }),
  };
}

// ─── Ações ───────────────────────────────────────────────────

async function load(id: string) {
  const c = await prisma.conversation.findUnique({ where: { id }, include: { contact: true, assignedUser: { select: { id: true, name: true } } } });
  if (!c) throw new AppError('Conversa não encontrada', 404);
  if (c.status === 'encerrada') throw new AppError('Esta conversa já foi encerrada', 409);
  return c;
}

type Loaded = Awaited<ReturnType<typeof load>>;

/** Quem pode devolver ou encerrar: quem assumiu, o administrador, ou qualquer um se ninguém assumiu. */
function assertCanHandle(c: Loaded, me: Identity) {
  if (c.assignedUser && c.assignedUser.id !== me.id && me.role !== 'administrador') {
    throw new AppError(`${c.assignedUser.name} está atendendo esta conversa. Assuma antes de continuar.`, 409);
  }
}

const systemNote = (conversationId: string, content: string) => prisma.message.create({ data: { conversationId, role: 'sistema', content } });

export async function assume(id: string, me: Identity, force = false) {
  const c = await load(id);
  if (c.assignedUser?.id === me.id) return getConversationDetail(id);
  if (c.assignedUser && !force) throw new AppError(`${c.assignedUser.name} já está atendendo esta conversa.`, 409);
  // Só assume se ninguém mudou a conversa no meio do caminho (dois atendentes clicando ao mesmo tempo).
  const { count } = await prisma.conversation.updateMany({
    where: { id, assignedUserId: c.assignedUserId, status: { not: 'encerrada' } },
    data: { status: 'humano', assignedUserId: me.id },
  });
  if (count === 0) throw new AppError('Outra pessoa acabou de mexer nesta conversa. Atualize a tela.', 409);
  await systemNote(id, c.assignedUser ? `${me.name} assumiu a conversa no lugar de ${c.assignedUser.name}.` : `${me.name} assumiu a conversa.`);
  log.info({ conversationId: id, userId: me.id }, 'Conversa assumida');
  return getConversationDetail(id);
}

/**
 * Entrega primeiro e grava depois: mensagem que não chegou ao cliente não aparece como enviada.
 * No WhatsApp, o nome do atendente vai em negrito na primeira linha.
 */
async function deliver(c: Loaded, me: Identity, text: string) {
  if (c.channel !== 'whatsapp') return;
  if (!whatsappConfig) throw new AppError('O WhatsApp não está ligado neste sistema', 503);
  if (!c.contact.phone) throw new AppError('Este contato não tem telefone', 422);
  await evolutionClient.sendText(c.contact.phone, `*${firstName(me.name)}:*\n${text}`);
}

export async function reply(id: string, me: Identity, text: string) {
  const c = await load(id);
  if (c.assignedUser && c.assignedUser.id !== me.id) {
    throw new AppError(`${c.assignedUser.name} está atendendo esta conversa. Assuma antes de responder.`, 409);
  }
  await deliver(c, me, text);
  // Responder já assume a conversa (o robô para de responder nela).
  if (!c.assignedUser || c.status !== 'humano') {
    await prisma.conversation.update({ where: { id }, data: { status: 'humano', assignedUserId: me.id } });
    await systemNote(id, `${me.name} assumiu a conversa.`);
  }
  await prisma.message.create({ data: { conversationId: id, role: 'atendente', content: text, userName: me.name } });
  await prisma.conversation.update({ where: { id }, data: { lastMessageAt: new Date() } });
  return getConversationDetail(id);
}

export async function giveBackToBot(id: string, me: Identity) {
  const c = await load(id);
  assertCanHandle(c, me);
  await prisma.conversation.update({ where: { id }, data: { status: 'bot', assignedUserId: null, botStep: 'inicio', botData: {} } });
  await systemNote(id, `${me.name} devolveu a conversa para o robô. Na próxima mensagem do cliente, o robô começa do início.`);
  return getConversationDetail(id);
}

export async function close(id: string, me: Identity, farewell?: string) {
  const c = await load(id);
  assertCanHandle(c, me);
  if (farewell) {
    await deliver(c, me, farewell);
    await prisma.message.create({ data: { conversationId: id, role: 'atendente', content: farewell, userName: me.name } });
  }
  await prisma.conversation.update({
    where: { id },
    data: { status: 'encerrada', assignedUserId: null, closedAt: new Date(), botStep: 'inicio', botData: {}, lastMessageAt: new Date() },
  });
  await systemNote(id, `${me.name} encerrou a conversa. Se o cliente escrever de novo, começa uma conversa nova com o robô.`);
  log.info({ conversationId: id, userId: me.id }, 'Conversa encerrada');
  return getConversationDetail(id);
}
