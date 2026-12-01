import { z } from 'zod';

/**
 * Schemas do payload de webhook da Evolution API (v2).
 * São propositalmente permissivos (`passthrough`) porque a Evolution adiciona
 * campos novos entre versões; validamos apenas o que o sistema realmente usa.
 *
 * Exemplo de payload `messages.upsert`:
 * {
 *   "event": "messages.upsert",
 *   "instance": "clinica-principal",
 *   "data": {
 *     "key": { "remoteJid": "5511999999999@s.whatsapp.net", "fromMe": false, "id": "3EB0..." },
 *     "pushName": "Maria",
 *     "message": { "conversation": "Olá, quero agendar uma avaliação" },
 *     "messageType": "conversation",
 *     "messageTimestamp": 1730000000
 *   },
 *   "date_time": "2026-10-29T10:00:00.000Z",
 *   "sender": "5511888888888@s.whatsapp.net",
 *   "apikey": "..."
 * }
 */

export const messageKeySchema = z
  .object({
    remoteJid: z.string().min(1),
    fromMe: z.boolean().default(false),
    id: z.string().min(1),
    participant: z.string().optional(),
  })
  .passthrough();

export const messageDataSchema = z
  .object({
    key: messageKeySchema,
    pushName: z.string().nullish(),
    message: z.record(z.string(), z.unknown()).nullish(),
    messageType: z.string().optional(),
    messageTimestamp: z.union([z.number(), z.string()]).optional(),
    status: z.string().optional(),
  })
  .passthrough();

export const webhookPayloadSchema = z
  .object({
    event: z.string().min(1),
    instance: z.string().min(1),
    data: z.unknown(),
    date_time: z.string().optional(),
    sender: z.string().optional(),
    server_url: z.string().optional(),
  })
  .passthrough();

export type WebhookPayload = z.infer<typeof webhookPayloadSchema>;
export type MessageData = z.infer<typeof messageDataSchema>;
