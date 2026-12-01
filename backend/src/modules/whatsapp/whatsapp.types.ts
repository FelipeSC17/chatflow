/** Eventos da Evolution API tratados pelo sistema (formato normalizado). */
export const WhatsAppEvent = {
  MessagesUpsert: 'messages.upsert', // mensagem recebida ou enviada
  SendMessage: 'send.message', // mensagem enviada via API (pela IA/sistema)
  MessagesUpdate: 'messages.update', // status: entregue, lida...
  ConnectionUpdate: 'connection.update', // conexão do WhatsApp (open/close/connecting)
  QrCodeUpdated: 'qrcode.updated',
} as const;

export type WhatsAppEventName = (typeof WhatsAppEvent)[keyof typeof WhatsAppEvent];

export type MessageDirection = 'inbound' | 'outbound';

export type MessageContentType =
  | 'text'
  | 'image'
  | 'audio'
  | 'video'
  | 'document'
  | 'sticker'
  | 'location'
  | 'contact'
  | 'reaction'
  | 'unknown';

/** Mensagem já normalizada, independente do formato bruto da Evolution/Baileys. */
export interface NormalizedMessage {
  id: string;
  instance: string;
  direction: MessageDirection;
  /** Número do contato (somente dígitos, ex.: 5511999999999). */
  phone: string;
  remoteJid: string;
  contactName: string | null;
  type: MessageContentType;
  /** Texto da mensagem ou legenda da mídia. */
  text: string | null;
  timestamp: Date;
  raw: unknown;
}

export interface ConnectionStatus {
  instance: string;
  state: 'open' | 'close' | 'connecting' | string;
  updatedAt: Date;
}
