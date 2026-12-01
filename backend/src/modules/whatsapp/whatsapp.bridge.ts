import { whatsappConfig } from '../../config/env.js';
import { evolutionClient } from '../../integrations/evolution/evolution.client.js';
import { logger } from '../../lib/logger.js';
import { saveImage } from '../../lib/uploads.js';
import { receiveWhatsAppMessage } from '../conversas/conversas.service.js';
import { whatsappEvents } from './whatsapp.events.js';
import type { MessageContentType, NormalizedMessage } from './whatsapp.types.js';

const log = logger.child({ module: 'whatsapp-bridge' });

/** Ao reconectar, o WhatsApp pode reenviar mensagens antigas: o robô não responde essas. */
const MAX_MESSAGE_AGE_MS = 10 * 60 * 1000;
const MAX_TEXT = 4000;

/** O robô só entende texto e foto. O resto entra na conversa como aviso. */
const UNSUPPORTED_LABEL: Partial<Record<MessageContentType, string>> = {
  audio: 'um áudio',
  video: 'um vídeo',
  document: 'um documento',
  sticker: 'uma figurinha',
  location: 'uma localização',
  contact: 'um contato',
};

// Fila por telefone: mensagens seguidas não criam duas conversas nem saem de ordem.
const queues = new Map<string, Promise<void>>();

function enqueue(phone: string, task: () => Promise<unknown>) {
  const next = (queues.get(phone) ?? Promise.resolve())
    .then(task)
    .then(() => undefined)
    .catch((err) => log.error({ err }, 'Falha ao processar mensagem do WhatsApp'))
    .finally(() => {
      if (queues.get(phone) === next) queues.delete(phone);
    });
  queues.set(phone, next);
}

/** A foto vem dentro do webhook (base64); se não vier, busca na Evolution. */
async function photoOf(message: NormalizedMessage): Promise<string | undefined> {
  const raw = message.raw as { message?: { base64?: unknown } };
  const inline = typeof raw.message?.base64 === 'string' ? raw.message.base64 : null;
  try {
    const base64 = inline ?? (await evolutionClient.getMediaBase64(message.id));
    return base64 ? await saveImage(base64) : undefined;
  } catch (err) {
    log.warn({ err, id: message.id }, 'Não foi possível guardar a foto recebida');
    return undefined;
  }
}

async function handle(message: NormalizedMessage) {
  const text = (message.text ?? '').slice(0, MAX_TEXT);

  if (message.type === 'image') {
    const photoFile = await photoOf(message);
    if (!photoFile) {
      return receiveWhatsAppMessage(message.phone, message.contactName, { text: text || '[foto]', unsupported: 'foto_falhou' });
    }
    return receiveWhatsAppMessage(message.phone, message.contactName, { text, photoFile });
  }

  const unsupported = UNSUPPORTED_LABEL[message.type];
  if (unsupported) {
    return receiveWhatsAppMessage(message.phone, message.contactName, {
      text: `[O cliente enviou ${unsupported}]`,
      unsupported: 'midia_nao_suportada',
    });
  }

  if (!text) return;
  return receiveWhatsAppMessage(message.phone, message.contactName, { text });
}

function handleInbound(message: NormalizedMessage) {
  if (message.type === 'reaction' || message.type === 'unknown') return;
  if (!message.phone) {
    log.warn({ id: message.id }, 'Mensagem ignorada: o WhatsApp não informou o número');
    return;
  }
  if (Date.now() - message.timestamp.getTime() > MAX_MESSAGE_AGE_MS) {
    log.info({ id: message.id }, 'Mensagem antiga ignorada');
    return;
  }
  enqueue(message.phone, () => handle(message));
}

/** Liga o WhatsApp às conversas. Sem a Evolution configurada, nada muda (só o simulador funciona). */
export function startWhatsAppBridge() {
  if (!whatsappConfig) return;
  whatsappEvents.on('message:received', handleInbound);
}
