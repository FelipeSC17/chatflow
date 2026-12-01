import { sanitizeText } from '../../lib/text.js';
import type { MessageData } from './whatsapp.schemas.js';
import type { MessageContentType, NormalizedMessage } from './whatsapp.types.js';

type RawMessage = Record<string, any>;

/** Mapeia a chave do objeto `message` (Baileys) para um tipo simplificado. */
const TYPE_BY_KEY: Record<string, MessageContentType> = {
  conversation: 'text',
  extendedTextMessage: 'text',
  buttonsResponseMessage: 'text',
  listResponseMessage: 'text',
  templateButtonReplyMessage: 'text',
  imageMessage: 'image',
  audioMessage: 'audio',
  videoMessage: 'video',
  documentMessage: 'document',
  documentWithCaptionMessage: 'document',
  stickerMessage: 'sticker',
  locationMessage: 'location',
  liveLocationMessage: 'location',
  contactMessage: 'contact',
  contactsArrayMessage: 'contact',
  reactionMessage: 'reaction',
};

function detectType(message: RawMessage | null | undefined, messageType?: string): MessageContentType {
  if (messageType && TYPE_BY_KEY[messageType]) return TYPE_BY_KEY[messageType];
  if (!message) return 'unknown';
  const key = Object.keys(message).find((k) => k in TYPE_BY_KEY);
  return key ? (TYPE_BY_KEY[key] ?? 'unknown') : 'unknown';
}

function extractText(message: RawMessage | null | undefined): string | null {
  if (!message) return null;
  const candidate =
    message.conversation ??
    message.extendedTextMessage?.text ??
    message.imageMessage?.caption ??
    message.videoMessage?.caption ??
    message.documentMessage?.caption ??
    message.documentWithCaptionMessage?.message?.documentMessage?.caption ??
    message.buttonsResponseMessage?.selectedDisplayText ??
    message.listResponseMessage?.title ??
    message.templateButtonReplyMessage?.selectedDisplayText ??
    message.reactionMessage?.text;
  return sanitizeText(candidate);
}

function parseTimestamp(value: number | string | undefined): Date {
  const seconds = typeof value === 'string' ? Number(value) : value;
  return seconds && Number.isFinite(seconds) ? new Date(seconds * 1000) : new Date();
}

export function jidToPhone(jid: string): string {
  return jid.split('@')[0]?.split(':')[0]?.replace(/\D/g, '') ?? '';
}

export function isGroupOrBroadcast(jid: string): boolean {
  return jid.endsWith('@g.us') || jid.endsWith('@broadcast') || jid.endsWith('@newsletter');
}

/**
 * Contas em modo "@lid" escondem o número no remoteJid; ele vem em outro campo.
 * Sem esse campo, devolve vazio: o identificador não é um telefone.
 */
function phoneFromKey(key: MessageData['key']): string {
  if (!key.remoteJid.endsWith('@lid')) return jidToPhone(key.remoteJid);
  const alternative = [key.remoteJidAlt, key.senderPn].find((value) => typeof value === 'string');
  return typeof alternative === 'string' ? jidToPhone(alternative) : '';
}

export function normalizeMessage(instance: string, data: MessageData): NormalizedMessage {
  const message = data.message as RawMessage | null | undefined;
  return {
    id: data.key.id,
    instance,
    direction: data.key.fromMe ? 'outbound' : 'inbound',
    phone: phoneFromKey(data.key),
    remoteJid: data.key.remoteJid,
    contactName: sanitizeText(data.pushName, 120),
    type: detectType(message, data.messageType),
    text: extractText(message),
    timestamp: parseTimestamp(data.messageTimestamp),
    raw: data,
  };
}
