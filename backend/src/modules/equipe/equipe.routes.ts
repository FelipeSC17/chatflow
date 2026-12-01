import { Router } from 'express';
import { z } from 'zod';
import { hashPassword } from '../../lib/crypto.js';
import { AppError } from '../../lib/errors.js';
import { prisma } from '../../lib/prisma.js';
import { sanitizeText } from '../../lib/text.js';
import { audit } from '../auditoria/auditoria.service.js';
import { requireAdmin } from '../auth/auth.middleware.js';
import { newPasswordSchema } from '../auth/auth.routes.js';
import { ROLES } from '../auth/auth.service.js';

const id = z.string().min(1).max(40);

const createSchema = z.object({
  name: z
    .string({ error: 'Informe o nome' })
    .transform((v) => sanitizeText(v, 80) ?? '')
    .refine((v) => v.length >= 2, 'Informe o nome'),
  email: z.string({ error: 'Informe o e-mail' }).trim().toLowerCase().email('E-mail inválido').max(120),
  role: z.enum(ROLES, { error: 'Escolha o perfil' }),
  password: newPasswordSchema,
});

const toMember = (u: { id: string; name: string; email: string; role: string; createdAt: Date }) => ({
  id: u.id,
  name: u.name,
  email: u.email,
  role: u.role,
  createdAt: u.createdAt.toISOString(),
});

/** O sistema nunca pode ficar sem administrador (ninguém mais conseguiria configurar nada). */
async function assertKeepsAnAdmin(userId: string) {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (user?.role === 'administrador' && (await prisma.user.count({ where: { role: 'administrador' } })) <= 1) {
    throw new AppError('É preciso ter pelo menos um administrador', 422);
  }
}

export const equipeRouter = Router();
equipeRouter.use('/equipe', requireAdmin);

equipeRouter.get('/equipe', async (_req, res) => {
  const users = await prisma.user.findMany({ orderBy: [{ role: 'asc' }, { name: 'asc' }] });
  res.json({ members: users.map(toMember) });
});

equipeRouter.post('/equipe', async (req, res) => {
  const input = createSchema.parse(req.body);
  if (await prisma.user.findUnique({ where: { email: input.email } })) throw new AppError('Já existe uma conta com este e-mail', 409);
  const user = await prisma.user.create({ data: { name: input.name, email: input.email, role: input.role, passwordHash: await hashPassword(input.password) } });
  await audit(req, { action: 'equipe.criada', target: user.email, details: { perfil: user.role } });
  res.status(201).json({ member: toMember(user) });
});

equipeRouter.patch('/equipe/:id', async (req, res) => {
  const userId = id.parse(req.params.id);
  const { role } = z.object({ role: z.enum(ROLES) }).parse(req.body);
  if (role !== 'administrador') await assertKeepsAnAdmin(userId);
  const { count } = await prisma.user.updateMany({ where: { id: userId }, data: { role } });
  if (count === 0) throw new AppError('Conta não encontrada', 404);
  // Perfil novo vale no próximo login: os logins abertos dessa pessoa caem.
  await prisma.session.deleteMany({ where: { userId } });
  await audit(req, { action: 'equipe.perfil-alterado', target: userId, details: { perfil: role } });
  res.json({ ok: true });
});

equipeRouter.post('/equipe/:id/senha', async (req, res) => {
  const userId = id.parse(req.params.id);
  const { password } = z.object({ password: newPasswordSchema }).parse(req.body);
  const { count } = await prisma.user.updateMany({ where: { id: userId }, data: { passwordHash: await hashPassword(password) } });
  if (count === 0) throw new AppError('Conta não encontrada', 404);
  await prisma.session.deleteMany({ where: { userId } });
  await audit(req, { action: 'equipe.senha-redefinida', target: userId });
  res.json({ ok: true });
});

equipeRouter.delete('/equipe/:id', async (req, res) => {
  const userId = id.parse(req.params.id);
  if (userId === req.admin!.id) throw new AppError('Você não pode remover a própria conta', 422);
  await assertKeepsAnAdmin(userId);
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) throw new AppError('Conta não encontrada', 404);
  // As conversas que ela tinha assumido voltam para a fila "Aguardando".
  await prisma.user.delete({ where: { id: userId } });
  await audit(req, { action: 'equipe.removida', target: user.email });
  res.json({ ok: true });
});
