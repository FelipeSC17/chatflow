import type { Prisma } from '@prisma/client';
import { prisma } from '../../lib/prisma.js';
import { protocol } from '../pedidos/pedidos.service.js';
import { startOfLocalDay } from '../planilha/planilha.service.js';
import { totalsOf } from './valores.js';

export const BILLING_STATUSES = ['pendente', 'faturado', 'pago'] as const;
export type BillingStatus = (typeof BILLING_STATUSES)[number];


/**
 * Faturamento do período: pedidos concluídos (pela data em que foram concluídos),
 * sem os pedidos de teste do simulador.
 */
export async function billingReport(f: { from?: string; to?: string; status?: BillingStatus }) {
  const closedAt: Prisma.DateTimeFilter = {};
  if (f.from) closedAt.gte = startOfLocalDay(f.from);
  if (f.to) closedAt.lt = new Date(startOfLocalDay(f.to).getTime() + 24 * 60 * 60 * 1000);

  const rows = await prisma.request.findMany({
    where: { isTest: false, status: 'concluido', closedAt, billingStatus: f.status },
    include: { type: true, materials: true },
    orderBy: { closedAt: 'desc' },
    take: 1000,
  });

  const items = rows.map((r) => ({
    id: r.id,
    protocol: protocol(r.number),
    type: r.type.name,
    requesterName: r.requesterName,
    location: r.location,
    closedAt: r.closedAt?.toISOString() ?? null,
    billingStatus: r.billingStatus as BillingStatus,
    ...totalsOf(r),
  }));

  const sum = (list: typeof items, key: 'totalCents' | 'materialsCents' | 'laborCents' | 'costCents') => list.reduce((s, i) => s + i[key], 0);
  const by = (status: BillingStatus) => items.filter((i) => i.billingStatus === status);
  return {
    items,
    summary: {
      count: items.length,
      totalCents: sum(items, 'totalCents'),
      materialsCents: sum(items, 'materialsCents'),
      laborCents: sum(items, 'laborCents'),
      costCents: sum(items, 'costCents'),
      pendenteCents: sum(by('pendente'), 'totalCents'),
      faturadoCents: sum(by('faturado'), 'totalCents'),
      pagoCents: sum(by('pago'), 'totalCents'),
    },
  };
}
