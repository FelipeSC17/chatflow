import { pino } from 'pino';
import { env } from '../config/env.js';

/**
 * Logger estruturado (JSON em produção, legível em desenvolvimento).
 * Campos sensíveis são mascarados para não vazar credenciais nos logs.
 */
export const logger = pino({
  level: env.LOG_LEVEL,
  redact: {
    paths: [
      'req.headers.apikey',
      'req.headers.authorization',
      'req.headers["x-webhook-secret"]',
      'req.query.token',
      'apikey',
      '*.apikey',
    ],
    censor: '[REDACTED]',
  },
  ...(env.NODE_ENV === 'development' && {
    transport: {
      target: 'pino-pretty',
      // Em desenvolvimento, cada acesso vira uma linha só (detalhes de req/res ficam de fora).
      options: { colorize: true, translateTime: 'SYS:HH:MM:ss', ignore: 'pid,hostname,req,res,responseTime' },
    },
  }),
});
