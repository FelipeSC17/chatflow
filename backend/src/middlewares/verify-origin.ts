import type { RequestHandler } from 'express';
import { env } from '../config/env.js';
import { logger } from '../lib/logger.js';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);
const allowed = new Set(env.CORS_ORIGIN.split(',').map((origin) => origin.trim()));

/**
 * Proteção extra contra CSRF (além do cookie SameSite=Lax): ações que mudam dados
 * só são aceitas quando o navegador diz que vieram do próprio painel.
 * Sem cabeçalho Origin (ex.: scripts no servidor), a requisição ainda precisa do cookie de login.
 */
export const verifyOrigin: RequestHandler = (req, res, next) => {
  const origin = req.get('origin');
  if (SAFE_METHODS.has(req.method) || !origin || allowed.has(origin)) return next();
  logger.warn({ origin, path: req.path }, 'Requisição bloqueada: origem não permitida');
  res.status(403).json({ error: 'Origem não permitida' });
};
