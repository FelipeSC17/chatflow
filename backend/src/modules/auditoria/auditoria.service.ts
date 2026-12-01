import type { Request } from 'express';
import { logger } from '../../lib/logger.js';
import { prisma } from '../../lib/prisma.js';

const log = logger.child({ module: 'auditoria' });

interface Entry {
  action: string;
  target?: string;
  /** Só informação curta e não sensível (nunca senha, token ou chave). */
  details?: Record<string, unknown>;
  /** Para quando ainda não há ninguém logado (ex.: tentativa de login). */
  actor?: { id?: string; name?: string; role?: string };
}

/**
 * Grava uma linha no registro de auditoria. Uma falha aqui nunca derruba a ação
 * principal: é anotada no log e a operação segue.
 */
export async function audit(req: Request | null, { action, target, details, actor }: Entry) {
  const who = actor ?? req?.admin;
  try {
    await prisma.auditLog.create({
      data: {
        action,
        target: target?.slice(0, 120),
        details: details ? JSON.stringify(details).slice(0, 1000) : undefined,
        userId: who?.id,
        userName: who?.name,
        role: who?.role,
        ip: req?.ip,
      },
    });
  } catch (err) {
    log.error({ err, action }, 'Falha ao gravar o registro de auditoria');
  }
}

export async function listAudit(limit: number, action?: string) {
  const rows = await prisma.auditLog.findMany({
    where: action ? { action: { startsWith: action } } : {},
    orderBy: { createdAt: 'desc' },
    take: limit,
  });
  return rows.map((r) => ({
    id: r.id,
    createdAt: r.createdAt.toISOString(),
    userName: r.userName,
    role: r.role,
    action: r.action,
    target: r.target,
    details: r.details,
    ip: r.ip,
  }));
}
