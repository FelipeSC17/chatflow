import { AppError } from '../../lib/errors.js';
import { hashPassword, hashToken, newSessionToken, verifyPassword } from '../../lib/crypto.js';
import { logger } from '../../lib/logger.js';
import { prisma } from '../../lib/prisma.js';

const log = logger.child({ module: 'auth' });

/** Quanto tempo um login dura antes de pedir a senha de novo. */
export const SESSION_TTL_MS = 12 * 60 * 60 * 1000;

export const ROLES = ['administrador', 'atendente'] as const;
export type Role = (typeof ROLES)[number];

export type Identity = { id: string; name: string; email: string; role: Role };

const toIdentity = (u: { id: string; name: string; email: string; role: string }): Identity => ({
  id: u.id,
  name: u.name,
  email: u.email,
  role: u.role as Role,
});

/** Primeira configuração: só é permitida enquanto não existir nenhuma conta. */
export async function needsSetup(): Promise<boolean> {
  return (await prisma.user.count()) === 0;
}

async function createSession(userId: string) {
  const token = newSessionToken();
  await prisma.session.create({
    data: { id: hashToken(token), userId, expiresAt: new Date(Date.now() + SESSION_TTL_MS) },
  });
  return token;
}

export async function setupFirstAdmin(input: { name: string; email: string; password: string }) {
  // Transação: evita que duas pessoas criem o "primeiro" administrador ao mesmo tempo.
  const user = await prisma.$transaction(async (tx) => {
    if ((await tx.user.count()) > 0) throw new AppError('O administrador já foi criado. Faça login.', 409);
    return tx.user.create({
      data: { name: input.name, email: input.email, role: 'administrador', passwordHash: await hashPassword(input.password) },
    });
  });
  log.info({ userId: user.id }, 'Primeiro administrador criado');
  return { user: toIdentity(user), token: await createSession(user.id) };
}

export async function login(email: string, password: string) {
  const user = await prisma.user.findUnique({ where: { email } });
  // Mesma mensagem (e mesmo tempo de resposta) para e-mail inexistente ou senha errada: não revela quem tem conta.
  const ok = user ? await verifyPassword(password, user.passwordHash) : await verifyPassword(password, 'scrypt$AAAA$AAAA');
  if (!user || !ok) throw new AppError('E-mail ou senha incorretos', 401);

  log.info({ userId: user.id, role: user.role }, 'Login no painel');
  return { user: toIdentity(user), token: await createSession(user.id) };
}

export async function getSessionUser(token: string | undefined): Promise<Identity | null> {
  if (!token) return null;
  const session = await prisma.session.findUnique({ where: { id: hashToken(token) }, include: { user: true } });
  if (!session) return null;
  if (session.expiresAt.getTime() <= Date.now()) {
    await prisma.session.delete({ where: { id: session.id } }).catch(() => undefined);
    return null;
  }
  return toIdentity(session.user);
}

/** Apaga logins vencidos de hora em hora. */
export function startSessionCleanup() {
  const sweep = () =>
    prisma.session
      .deleteMany({ where: { expiresAt: { lte: new Date() } } })
      .catch((err) => log.error({ err }, 'Falha ao limpar logins vencidos'));
  void sweep();
  setInterval(sweep, 60 * 60 * 1000).unref();
}

export async function logout(token: string | undefined) {
  if (token) await prisma.session.deleteMany({ where: { id: hashToken(token) } });
}

export async function changePassword(userId: string, currentPassword: string, newPassword: string) {
  const user = await prisma.user.findUniqueOrThrow({ where: { id: userId } });
  if (!(await verifyPassword(currentPassword, user.passwordHash))) throw new AppError('Senha atual incorreta', 400);
  await prisma.$transaction([
    prisma.user.update({ where: { id: userId }, data: { passwordHash: await hashPassword(newPassword) } }),
    // Troca de senha derruba os outros logins abertos.
    prisma.session.deleteMany({ where: { userId } }),
  ]);
  log.info({ userId }, 'Senha alterada');
  return createSession(userId);
}
