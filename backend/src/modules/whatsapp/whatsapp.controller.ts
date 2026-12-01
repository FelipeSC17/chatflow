import type { Request, Response } from 'express';
import { logger } from '../../lib/logger.js';
import { webhookPayloadSchema } from './whatsapp.schemas.js';
import { processWebhookEvent } from './whatsapp.service.js';

/**
 * POST /webhook/whatsapp[/:event]
 *
 * Responde 200 imediatamente e processa o evento em seguida, para que a
 * Evolution API não sofra timeout nem reenvie o evento enquanto a IA trabalha.
 */
export function receiveWebhook(req: Request, res: Response): void {
  const body = { ...req.body };
  // Com "webhook by events" ativo, o nome do evento também chega no path.
  if (!body.event && typeof req.params.event === 'string') body.event = req.params.event;

  const parsed = webhookPayloadSchema.safeParse(body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Payload inválido', details: parsed.error.flatten() });
    return;
  }

  res.status(200).json({ received: true });

  setImmediate(() => {
    try {
      processWebhookEvent(parsed.data);
    } catch (err) {
      logger.error({ err, event: parsed.data.event }, 'Falha ao processar evento do webhook');
    }
  });
}
