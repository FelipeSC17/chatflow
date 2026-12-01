import type { Request, RequestHandler } from 'express';
import { AppError } from './errors.js';

interface Options {
  windowMs: number;
  max: number;
  message: string;
  /** Quem está sendo contado. Padrão: o IP. */
  key?: (req: Request) => string | undefined;
}

/**
 * Freio contra abuso (robôs, tentativas de senha, gasto da IA): no máximo `max`
 * pedidos por janela. Em memória; com várias cópias do servidor, trocar por Redis.
 */
export function rateLimit({ windowMs, max, message, key = (req) => req.ip }: Options): RequestHandler {
  const hits = new Map<string, number[]>();

  // Limpa quem não aparece há uma janela inteira, para a memória não crescer sem fim.
  setInterval(() => {
    const cutoff = Date.now() - windowMs;
    for (const [k, times] of hits) {
      if ((times.at(-1) ?? 0) < cutoff) hits.delete(k);
    }
  }, windowMs).unref();

  return (req, _res, next) => {
    const k = key(req);
    if (!k) return next();
    const now = Date.now();
    const recent = (hits.get(k) ?? []).filter((t) => now - t < windowMs);
    if (recent.length >= max) throw new AppError(message, 429);
    recent.push(now);
    hits.set(k, recent);
    next();
  };
}
