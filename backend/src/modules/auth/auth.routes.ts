import { Router, type RequestHandler } from 'express';
import { z } from 'zod';
import { AppError } from '../../lib/errors.js';
import { rateLimit } from '../../lib/rate-limit.js';
import { sanitizeText } from '../../lib/text.js';
import { audit } from '../auditoria/auditoria.service.js';
import { clearSessionCookie, readCookie, requireStaff, SESSION_COOKIE, setSessionCookie } from './auth.middleware.js';
import * as auth from './auth.service.js';

const emailSchema = z.string({ error: 'Informe o e-mail' }).trim().toLowerCase().email('E-mail inválido').max(120);

export const newPasswordSchema = z
  .string({ error: 'Informe a senha' })
  .min(8, 'A senha precisa ter pelo menos 8 caracteres')
  .max(128, 'Senha muito longa')
  .refine((p) => /[a-zA-Z]/.test(p) && /\d/.test(p), 'Use letras e números na senha');

const setupSchema = z.object({
  name: z
    .string({ error: 'Informe seu nome' })
    .transform((v) => sanitizeText(v, 80) ?? '')
    .refine((v) => v.length >= 2, 'Informe seu nome'),
  email: emailSchema,
  password: newPasswordSchema,
});

const loginSchema = z.object({
  email: emailSchema,
  password: z.string({ error: 'Informe a senha' }).min(1, 'Informe a senha').max(128),
});

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Informe a senha atual').max(128),
  newPassword: newPasswordSchema,
});

// Freio contra tentativas de adivinhar a senha: 10 por IP e 10 por e-mail a cada 15 minutos
// (o limite por e-mail segura quem tenta a mesma conta de vários IPs).
const LOGIN_WINDOW_MS = 15 * 60 * 1000;
const tooMany = 'Muitas tentativas de login. Aguarde alguns minutos e tente de novo.';
const loginByIp = rateLimit({ windowMs: LOGIN_WINDOW_MS, max: 10, message: tooMany });
const loginByEmail = rateLimit({
  windowMs: LOGIN_WINDOW_MS,
  max: 10,
  message: tooMany,
  key: (req) => (typeof req.body?.email === 'string' ? `email:${req.body.email.trim().toLowerCase()}` : undefined),
});
const loginRateLimit: RequestHandler[] = [loginByIp, loginByEmail];

export const authRouter = Router();

/** Diz ao painel se precisa criar o primeiro administrador e quem está logado. */
authRouter.get('/auth/status', async (req, res) => {
  const [setup, user] = await Promise.all([auth.needsSetup(), auth.getSessionUser(readCookie(req, SESSION_COOKIE))]);
  res.json({ needsSetup: setup, user });
});

authRouter.post('/auth/setup', ...loginRateLimit, async (req, res) => {
  const { user, token } = await auth.setupFirstAdmin(setupSchema.parse(req.body));
  setSessionCookie(res, token);
  await audit(req, { action: 'conta.primeiro-admin', target: user.email, actor: user });
  res.status(201).json({ user });
});

authRouter.post('/auth/login', ...loginRateLimit, async (req, res) => {
  const { email, password } = loginSchema.parse(req.body);
  try {
    const { user, token } = await auth.login(email, password);
    setSessionCookie(res, token);
    await audit(req, { action: 'login.sucesso', target: email, actor: user });
    res.json({ user });
  } catch (err) {
    if (err instanceof AppError && err.statusCode === 401) {
      await audit(req, { action: 'login.falha', target: email });
    }
    throw err;
  }
});

authRouter.post('/auth/logout', async (req, res) => {
  const token = readCookie(req, SESSION_COOKIE);
  const user = await auth.getSessionUser(token);
  await auth.logout(token);
  clearSessionCookie(res);
  if (user) await audit(req, { action: 'logout', target: user.email, actor: user });
  res.json({ ok: true });
});

authRouter.post('/auth/senha', requireStaff, async (req, res) => {
  const { currentPassword, newPassword } = changePasswordSchema.parse(req.body);
  const token = await auth.changePassword(req.admin!.id, currentPassword, newPassword);
  setSessionCookie(res, token);
  await audit(req, { action: 'senha.alterada', target: req.admin!.email });
  res.json({ ok: true });
});
