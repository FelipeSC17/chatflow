import { Prisma } from '@prisma/client';
import type { ErrorRequestHandler, RequestHandler } from 'express';
import { ZodError } from 'zod';
import { AppError } from '../lib/errors.js';
import { logger } from '../lib/logger.js';

/** Banco inalcançável (P1001), demorou demais (P1002), fechou a conexão (P1017) ou fila de conexões cheia (P2024). */
const DB_DOWN_CODES = new Set(['P1001', 'P1002', 'P1017', 'P2024']);

export const notFoundHandler: RequestHandler = (req, res) => {
  res.status(404).json({ error: 'Rota não encontrada', path: req.path });
};

/** Middleware final: padroniza respostas de erro e nunca expõe stack trace ao cliente. */
export const errorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
  if (err instanceof AppError) {
    res.status(err.statusCode).json({ error: err.message, details: err.details });
    return;
  }

  if (err instanceof ZodError) {
    // A primeira mensagem já é amigável (definida nos schemas) e vai direto para a tela.
    res.status(400).json({ error: err.issues[0]?.message ?? 'Dados inválidos', details: err.flatten() });
    return;
  }

  // Banco fora do ar (Docker desligado, Supabase pausado, rede caiu): mensagem clara em vez de "erro interno".
  if (err instanceof Prisma.PrismaClientInitializationError || (err instanceof Prisma.PrismaClientKnownRequestError && DB_DOWN_CODES.has(err.code))) {
    logger.error({ err: err.message }, 'Banco de dados indisponível');
    res.status(503).json({ error: 'O banco de dados não está respondendo. Aguarde alguns segundos e tente de novo.' });
    return;
  }

  // JSON malformado ou corpo acima do limite (vindos do express.json)
  if (err?.type === 'entity.parse.failed') {
    res.status(400).json({ error: 'JSON inválido' });
    return;
  }
  if (err?.type === 'entity.too.large') {
    res.status(413).json({ error: 'Payload muito grande' });
    return;
  }

  logger.error({ err }, 'Erro não tratado');
  res.status(500).json({ error: 'Erro interno do servidor' });
};
