import { timingSafeEqual } from 'node:crypto';
import type { RequestHandler } from 'express';
import { requireWhatsAppConfig } from '../config/env.js';
import { logger } from '../lib/logger.js';

function safeCompare(received: string): boolean {
  const expected = Buffer.from(requireWhatsAppConfig().webhookSecret);
  const buf = Buffer.from(received);
  // timingSafeEqual exige buffers do mesmo tamanho; comparar tamanho antes evita exceção.
  return buf.length === expected.length && timingSafeEqual(buf, expected);
}

/**
 * Garante que a requisição veio da nossa Evolution API.
 * Aceita o segredo no header `x-webhook-secret` ou no query param `token`
 * (a Evolution só permite configurar a URL do webhook em algumas versões).
 */
export const verifyWebhookSecret: RequestHandler = (req, res, next) => {
  const header = req.get('x-webhook-secret');
  const query = typeof req.query.token === 'string' ? req.query.token : undefined;
  const received = header ?? query;

  if (!received || !safeCompare(received)) {
    logger.warn({ ip: req.ip, path: req.path }, 'Webhook rejeitado: segredo inválido');
    res.status(401).json({ error: 'Não autorizado' });
    return;
  }

  next();
};
