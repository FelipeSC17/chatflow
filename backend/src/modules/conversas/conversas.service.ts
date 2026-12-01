import type { Prisma } from '@prisma/client';
import { whatsappConfig } from '../../config/env.js';
import { evolutionClient } from '../../integrations/evolution/evolution.client.js';
import { AppError } from '../../lib/errors.js';
import { logger } from '../../lib/logger.js';
import { prisma } from '../../lib/prisma.js';
import { phoneVariants } from '../../lib/text.js';
import { deleteImage } from '../../lib/uploads.js';
import { confirmationMessage, INITIAL_STATE, runBot, type BotData, type BotStep } from '../chatbot/chatbot.flow.js';
import { createRequest } from '../pedidos/pedidos.service.js';
import type { MessageKey } from '../chatbot/chatbot.messages.js';
import { renderText } from '../chatbot/chatbot.messages.js';
import { getBotConfig } from '../settings/settings.service.js';

const log = logger.child({ module: 'conversas' });

export type Channel = 'simulador' | 'whatsapp';

type MessageRow = { id: string; role: string; content: string; mediaFile: string | null; userName?: string | null; createdAt: Date };

export const toMessage = (m: MessageRow) => ({
  id: m.id,
  role: m.role,
  content: m.content,
  mediaFile: m.mediaFile,
  userName: m.userName ?? null,
  createdAt: m.createdAt.toISOString(),
});

export async function getConversation(id: string) {
  const c = await prisma.conversation.findUnique({
    where: { id },
    include: { contact: true, messages: { orderBy: { createdAt: 'asc' } }, requests: { orderBy: { number: 'desc' }, take: 5 } },
  });
  if (!c) throw new AppError('Conversa não encontrada', 404);
  return {
    id: c.id,
    channel: c.channel,
    status: c.status,
    contact: { name: c.contact.name, phone: c.contact.phone },
    messages: c.messages.map(toMessage),
    requests: c.requests.map((r) => ({ id: r.id, protocol: `PD-${String(r.number).padStart(4, '0')}` })),
  };
}

/** Conversa nova do simulador: um contato de teste, sem telefone. */
export async function startSimulatorConversation(name: string) {
  const c = await prisma.conversation.create({ data: { channel: 'simulador', contact: { create: { name } } } });
  return getConversation(c.id);
}

/**
 * Mensagem que chegou do cliente (pelo simulador ou pelo WhatsApp).
 * Grava a mensagem, roda o roteiro do chatbot e grava as respostas.
 * Devolve só as mensagens novas, na ordem.
 */
export interface ClientInput {
  text: string;
  photoFile?: string;
  /** Mensagem que o robô não sabe ler (áudio, vídeo, foto que não abriu): em vez de seguir o roteiro, responde este aviso. */
  unsupported?: Extract<MessageKey, 'midia_nao_suportada' | 'foto_falhou'>;
}

/** Depois deste tempo sem ninguém falar, a conversa que estava com um atendente volta para o robô. */
const HUMAN_IDLE_MS = 2 * 60 * 60 * 1000;

export async function receiveClientMessage(conversationId: string, input: ClientInput) {
  const conversation = await prisma.conversation.findUnique({ where: { id: conversationId }, include: { contact: true } });
  if (!conversation) throw new AppError('Conversa não encontrada', 404);
  if (conversation.status === 'encerrada') throw new AppError('Esta conversa foi encerrada', 409);

  const created: MessageRow[] = [];
  const say = async (role: string, content: string, mediaFile?: string) => {
    created.push(await prisma.message.create({ data: { conversationId, role, content, mediaFile } }));
  };

  await say('cliente', input.text, input.photoFile);

  if (conversation.status === 'humano' && Date.now() - conversation.lastMessageAt.getTime() > HUMAN_IDLE_MS) {
    // Ninguém respondeu por 2 horas: a conversa volta para o robô e sai do nome do atendente.
    conversation.status = 'bot';
    conversation.botStep = INITIAL_STATE.step;
    conversation.botData = {};
    await prisma.conversation.update({ where: { id: conversationId }, data: { assignedUserId: null } });
  }

  if (conversation.status === 'bot' && input.unsupported) {
    const { texts } = await getBotConfig();
    await say('bot', renderText(texts[input.unsupported], { nome: conversation.contact.name?.trim().split(/\s+/)[0] }));
    await prisma.conversation.update({ where: { id: conversationId }, data: { status: 'bot', lastMessageAt: new Date() } });
    return { status: 'bot', messages: created.map(toMessage) };
  }

  // Com um atendente na conversa, o robô fica calado.
  if (conversation.status === 'bot') {
    const types = await prisma.serviceType.findMany({ where: { active: true }, orderBy: [{ position: 'asc' }, { name: 'asc' }], select: { id: true, name: true } });
    const state = { step: conversation.botStep as BotStep, data: (conversation.botData ?? {}) as BotData };
    const bot = await getBotConfig();
    const result = runBot(state, input, { companyName: bot.companyName, contactName: conversation.contact.name, types, texts: bot.texts, askPhoto: bot.askPhoto });

    let nextState = result.state;
    let status = conversation.status;
    for (const reply of result.replies) await say('bot', reply);

    if (result.action?.kind === 'criar-pedido') {
      try {
        const request = await createRequest(
          {
            ...result.action.data,
            requesterName: conversation.contact.name ?? 'Cliente',
            requesterPhone: conversation.contact.phone,
            priority: 'normal',
            source: 'whatsapp',
            conversationId,
            isTest: conversation.channel === 'simulador',
          },
          null,
        );
        await say('bot', confirmationMessage(request.protocol, { texts: bot.texts, contactName: conversation.contact.name, typeName: request.type.name, location: request.location }));
      } catch (err) {
        // Ex.: o tipo foi desativado no meio da conversa. Nada se perde: o atendente assume.
        log.error({ err, conversationId }, 'Chatbot não conseguiu gravar o pedido');
        await say('bot', renderText(bot.texts.erro_registro, { nome: conversation.contact.name?.trim().split(/\s+/)[0] }));
        status = 'humano';
        nextState = INITIAL_STATE;
      }
    } else if (result.action?.kind === 'chamar-atendente') {
      status = 'humano';
      await say('sistema', 'O cliente pediu para falar com um atendente. O robô parou de responder nesta conversa.');
    }

    await prisma.conversation.update({
      where: { id: conversationId },
      data: { status, botStep: nextState.step, botData: nextState.data as Prisma.InputJsonValue, lastMessageAt: new Date() },
    });
    return { status, messages: created.map(toMessage) };
  }

  await prisma.conversation.update({ where: { id: conversationId }, data: { lastMessageAt: new Date() } });
  return { status: conversation.status, messages: created.map(toMessage) };
}

/**
 * Mensagem que chegou pelo WhatsApp: acha (ou cria) o contato e a conversa aberta,
 * passa pelo mesmo caminho do simulador e envia as respostas do robô de volta.
 */
export async function receiveWhatsAppMessage(phone: string, contactName: string | null, input: ClientInput) {
  // O WhatsApp às vezes manda o celular sem o nono dígito: as duas formas são a mesma pessoa.
  let contact = await prisma.contact.findFirst({ where: { phone: { in: phoneVariants(phone) } } });
  if (!contact) contact = await prisma.contact.create({ data: { phone, name: contactName } });
  else if (!contact.name && contactName) contact = await prisma.contact.update({ where: { id: contact.id }, data: { name: contactName } });

  const open = await prisma.conversation.findFirst({
    where: { contactId: contact.id, channel: 'whatsapp', status: { not: 'encerrada' } },
    orderBy: { lastMessageAt: 'desc' },
  });
  const conversation = open ?? (await prisma.conversation.create({ data: { contactId: contact.id, channel: 'whatsapp' } }));

  const result = await receiveClientMessage(conversation.id, input);
  if (whatsappConfig) {
    for (const message of result.messages) {
      if (message.role !== 'bot') continue;
      try {
        await evolutionClient.sendText(contact.phone ?? phone, message.content);
      } catch (err) {
        // A resposta fica gravada na conversa; o aviso deixa claro que ela não chegou ao cliente.
        log.error({ err, conversationId: conversation.id }, 'Resposta do robô não foi entregue no WhatsApp');
        await prisma.message.create({
          data: { conversationId: conversation.id, role: 'sistema', content: 'A resposta acima não foi entregue: o WhatsApp está desconectado.' },
        });
        break;
      }
    }
  }
  return { conversationId: conversation.id, ...result };
}

/** Apaga tudo o que foi criado pelo simulador: conversas, pedidos de teste e fotos. */
export async function clearSimulatorData() {
  const [messages, requests] = await Promise.all([
    prisma.message.findMany({ where: { mediaFile: { not: null }, conversation: { channel: 'simulador' } }, select: { mediaFile: true } }),
    prisma.request.findMany({ where: { isTest: true, photoFile: { not: null } }, select: { photoFile: true } }),
  ]);
  const files = new Set([...messages.map((m) => m.mediaFile!), ...requests.map((r) => r.photoFile!)]);

  const [deletedRequests, , deletedContacts] = await prisma.$transaction([
    prisma.request.deleteMany({ where: { isTest: true } }),
    prisma.conversation.deleteMany({ where: { channel: 'simulador' } }),
    prisma.contact.deleteMany({ where: { phone: null, conversations: { none: {} } } }),
  ]);
  await Promise.all([...files].map(deleteImage));
  log.info({ requests: deletedRequests.count, contacts: deletedContacts.count }, 'Dados do simulador apagados');
  return { requests: deletedRequests.count, conversations: deletedContacts.count };
}
