import type { Prisma } from '@prisma/client';
import { env } from '../../config/env.js';
import { prisma } from '../../lib/prisma.js';
import { pedidosEvents } from '../pedidos/pedidos.events.js';
import type { Status } from '../pedidos/pedidos.service.js';
import { buildWorkbook } from './planilha.excel.js';

export interface ExportFilters {
  /** Primeiro e último dia, no formato AAAA-MM-DD (dias inteiros, no fuso da empresa). */
  from?: string;
  to?: string;
  typeId?: string;
  status?: Status;
  /** Só os pedidos que ainda não foram marcados como lançados no Prisma. */
  onlyPending?: boolean;
  /** Ignora pedidos criados depois deste instante: o que foi baixado é exatamente o que será marcado. */
  until?: Date;
}

/** Diferença (ms) entre o fuso da empresa e o UTC num dado instante. */
function zoneOffsetMs(instant: number): number {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-US', { timeZone: env.TIMEZONE, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' })
      .formatToParts(new Date(instant))
      .map((p) => [p.type, p.value]),
  );
  const asUtc = Date.UTC(Number(parts.year), Number(parts.month) - 1, Number(parts.day), Number(parts.hour), Number(parts.minute), Number(parts.second));
  return asUtc - instant;
}

/** Meia-noite do dia AAAA-MM-DD no fuso da empresa. */
export function startOfLocalDay(day: string): Date {
  const [y, m, d] = day.split('-').map(Number);
  const guess = Date.UTC(y!, m! - 1, d!);
  return new Date(guess - zoneOffsetMs(guess));
}

function whereOf(f: ExportFilters): Prisma.RequestWhereInput {
  const createdAt: Prisma.DateTimeFilter = {};
  if (f.from) createdAt.gte = startOfLocalDay(f.from);
  if (f.to) createdAt.lt = new Date(startOfLocalDay(f.to).getTime() + 24 * 60 * 60 * 1000);
  if (f.until && (!createdAt.lt || f.until < createdAt.lt)) createdAt.lte = f.until;
  return {
    isTest: false,
    typeId: f.typeId,
    status: f.status,
    prismaLaunchedAt: f.onlyPending ? null : undefined,
    createdAt,
  };
}

export async function exportWorkbook(filters: ExportFilters) {
  const [requests, types] = await Promise.all([
    prisma.request.findMany({ where: whereOf(filters), include: { type: true }, orderBy: { number: 'asc' }, take: 20_000 }),
    prisma.serviceType.findMany({ orderBy: [{ position: 'asc' }, { name: 'asc' }], select: { id: true, name: true } }),
  ]);
  return { total: requests.length, file: await buildWorkbook(requests, types) };
}

/** Marca como lançados no Prisma os mesmos pedidos que entraram na planilha baixada. */
export async function markLaunched(filters: ExportFilters, userName: string): Promise<number> {
  const where = { ...whereOf(filters), prismaLaunchedAt: null };
  const ids = (await prisma.request.findMany({ where, select: { id: true } })).map((r) => r.id);
  if (ids.length === 0) return 0;
  await prisma.$transaction([
    prisma.request.updateMany({ where: { id: { in: ids } }, data: { prismaLaunchedAt: new Date() } }),
    prisma.requestEvent.createMany({ data: ids.map((requestId) => ({ requestId, kind: 'edicao', text: 'Marcado como lançado no Prisma (pela planilha)', userName })) }),
  ]);
  pedidosEvents.emit('changed');
  return ids.length;
}
