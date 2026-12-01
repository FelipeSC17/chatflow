import { requireWhatsAppConfig } from '../../config/env.js';
import { logger } from '../../lib/logger.js';
import { TtlCache } from '../../lib/ttl-cache.js';
import { isGroupOrBroadcast, normalizeMessage } from './message.parser.js';
import { messageDataSchema, type WebhookPayload } from './whatsapp.schemas.js';
import { whatsappEvents } from './whatsapp.events.js';
import { WhatsAppEvent } from './whatsapp.types.js';

const log = logger.child({ module: 'whatsapp-webhook' });

// Evita processar a mesma mensagem duas vezes em caso de retry da Evolution.
const processedMessages = new TtlCache(10 * 60 * 1000);

/**
 * Normaliza o nome do evento. A Evolution pode enviar `messages.upsert`,
 * `MESSAGES_UPSERT` ou, com "webhook by events", o sufixo `messages-upsert` na URL.
 */
export function normalizeEventName(event: string): string {
  return event.trim().toLowerCase().replace(/[_-]/g, '.');
}

function handleMessages(payload: WebhookPayload, ignoreGroups: boolean): void {
  // Em algumas versões `data` é um objeto; em outras, um array de mensagens.
  const items = Array.isArray(payload.data) ? payload.data : [payload.data];

  for (const item of items) {
    const parsed = messageDataSchema.safeParse(item);
    if (!parsed.success) {
      log.warn({ issues: parsed.error.issues }, 'Mensagem ignorada: formato inesperado');
      continue;
    }

    const { remoteJid, id } = parsed.data.key;
    if (ignoreGroups && isGroupOrBroadcast(remoteJid)) continue;
    if (processedMessages.seen(`${payload.instance}:${id}`)) {
      log.debug({ id }, 'Mensagem duplicada ignorada');
      continue;
    }

    const message = normalizeMessage(payload.instance, parsed.data);
    // Telefone mascarado: o log não deve virar uma lista de contatos de clientes.
    log.info(
      { id: message.id, direction: message.direction, phone: `•••${message.phone.slice(-4)}`, type: message.type },
      message.direction === 'inbound' ? 'Mensagem recebida' : 'Mensagem enviada',
    );

    whatsappEvents.emit(message.direction === 'inbound' ? 'message:received' : 'message:sent', message);
  }
}

function handleConnectionUpdate(payload: WebhookPayload): void {
  const data = (payload.data ?? {}) as { state?: unknown };
  const state = typeof data.state === 'string' ? data.state : 'unknown';
  log.info({ instance: payload.instance, state }, 'Status da conexão atualizado');
  whatsappEvents.emit('connection:update', { instance: payload.instance, state, updatedAt: new Date() });
}

/** Roteia cada evento do webhook para o handler correspondente. */
export function processWebhookEvent(payload: WebhookPayload): void {
  const config = requireWhatsAppConfig();
  if (payload.instance !== config.instanceName) {
    log.warn({ instance: payload.instance }, 'Evento de instância desconhecida ignorado');
    return;
  }

  const event = normalizeEventName(payload.event);

  switch (event) {
    case WhatsAppEvent.MessagesUpsert:
    case WhatsAppEvent.SendMessage:
      handleMessages(payload, config.ignoreGroups);
      break;
    case WhatsAppEvent.ConnectionUpdate:
      handleConnectionUpdate(payload);
      break;
    default:
      log.debug({ event }, 'Evento sem handler, ignorado');
  }
}
