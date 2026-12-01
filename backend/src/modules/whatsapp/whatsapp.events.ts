import { EventEmitter } from 'node:events';
import type { ConnectionStatus, NormalizedMessage } from './whatsapp.types.js';

/**
 * Barramento interno de eventos do WhatsApp.
 * O webhook apenas publica aqui; os próximos módulos (IA, CRM de leads,
 * agenda, chat ao vivo via WebSocket) se inscrevem sem acoplar ao webhook.
 *
 * @example
 * whatsappEvents.on('message:received', async (msg) => { ... });
 */
interface WhatsAppEventMap {
  'message:received': [NormalizedMessage];
  'message:sent': [NormalizedMessage];
  'connection:update': [ConnectionStatus];
}

export const whatsappEvents = new EventEmitter<WhatsAppEventMap>({ captureRejections: true });
