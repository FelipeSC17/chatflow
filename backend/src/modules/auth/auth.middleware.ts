import type { CookieOptions, Request, RequestHandler, Response } from 'express';
import { env } from '../../config/env.js';
import { audit } from '../auditoria/auditoria.service.js';
import { getSessionUser, SESSION_TTL_MS, type Identity } from './auth.service.js';

export const SESSION_COOKIE = 'cf_sessao';

declare module 'express-serve-static-core' {
  interface Request {
    admin?: Identity;
  }
}

/** Cookie só acessível pelo servidor (JavaScript da página não lê), e só em HTTPS em produção. */
const cookieOptions: CookieOptions = {
  httpOnly: true,
  sameSite: 'lax',
  secure: env.NODE_ENV === 'production',
  path: '/',
};

export function setSessionCookie(res: Response, token: string) {
  res.cookie(SESSION_COOKIE, token, { ...cookieOptions, maxAge: SESSION_TTL_MS });
}

export function clearSessionCookie(res: Response) {
  res.clearCookie(SESSION_COOKIE, cookieOptions);
}

/** Lê um cookie do cabeçalho, sem depender de bibliotecas extras. */
export function readCookie(req: Pick<Request, 'headers'>, name: string): string | undefined {
  const header = req.headers.cookie;
  if (!header) return undefined;
  for (const part of header.split(';')) {
    const [key, ...rest] = part.trim().split('=');
    if (key === name) return decodeURIComponent(rest.join('='));
  }
  return undefined;
}

/** Bloqueia a rota para quem não estiver logado (atendente ou administrador). */
export const requireStaff: RequestHandler = async (req, res, next) => {
  const user = await getSessionUser(readCookie(req, SESSION_COOKIE));
  if (!user) {
    clearSessionCookie(res);
    res.status(401).json({ error: 'Faça login para continuar' });
    return;
  }
  req.admin = user;
  next();
};

/** Só o administrador: equipe, configurações e conexões. */
export const requireAdmin: RequestHandler = (req, res, next) => {
  requireStaff(req, res, () => {
    if (req.admin?.role !== 'administrador') {
      void audit(req, { action: 'acesso.negado', target: `${req.method} ${req.originalUrl.split('?')[0]}` });
      res.status(403).json({ error: 'Área restrita ao administrador' });
      return;
    }
    next();
  });
};
