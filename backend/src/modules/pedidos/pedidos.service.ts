import type { Prisma } from '@prisma/client';
import { AppError } from '../../lib/errors.js';
import { logger } from '../../lib/logger.js';
import { prisma } from '../../lib/prisma.js';
import { env } from '../../config/env.js';
import { BILLING_LABEL, formatBRL, totalsOf } from '../estoque/valores.js';
import { pedidosEvents } from './pedidos.events.js';

type BillingStatus = 'pendente' | 'faturado' | 'pago';

/** "10/11/2026 14:30" no fuso da empresa. */
const formatWhen = (d: Date) =>
  d.toLocaleString('pt-BR', { timeZone: env.TIMEZONE, day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });

const log = logger.child({ module: 'pedidos' });

export const STATUSES = ['aberto', 'andamento', 'concluido', 'cancelado'] as const;
export type Status = (typeof STATUSES)[number];
export const PRIORITIES = ['normal', 'urgente'] as const;
export type Priority = (typeof PRIORITIES)[number];
export const SOURCES = ['manual', 'whatsapp'] as const;
export type Source = (typeof SOURCES)[number];

const STATUS_LABEL: Record<Status, string> = {
  aberto: 'Aberto',
  andamento: 'Em andamento',
  concluido: 'Concluído',
  cancelado: 'Cancelado',
};

/** Número do pedido como aparece para as pessoas: 7 → PD-0007. */
export const protocol = (n: number) => `PD-${String(n).padStart(4, '0')}`;

// ─── Tipos de serviço ────────────────────────────────────────

const DEFAULT_TYPES = ['Civil', 'Elétrica', 'Hidráulica'];

/** Na primeira vez que o sistema liga, cria os tipos pedidos pelo cliente. */
export async function ensureDefaultTypes() {
  if ((await prisma.serviceType.count()) > 0) return;
  await prisma.serviceType.createMany({ data: DEFAULT_TYPES.map((name, position) => ({ name, position })) });
  log.info('Tipos de serviço padrão criados');
}

export async function listTypes() {
  const types = await prisma.serviceType.findMany({
    orderBy: [{ position: 'asc' }, { name: 'asc' }],
    include: { _count: { select: { requests: true } } },
  });
  return types.map((t) => ({ id: t.id, name: t.name, active: t.active, requests: t._count.requests }));
}

async function assertNameFree(name: string, exceptId?: string) {
  const clash = await prisma.serviceType.findFirst({ where: { name: { equals: name, mode: 'insensitive' }, NOT: exceptId ? { id: exceptId } : undefined } });
  if (clash) throw new AppError('Já existe um tipo com este nome', 409);
}

export async function createType(name: string) {
  await assertNameFree(name);
  const last = await prisma.serviceType.aggregate({ _max: { position: true } });
  const t = await prisma.serviceType.create({ data: { name, position: (last._max.position ?? -1) + 1 } });
  return { id: t.id, name: t.name, active: t.active, requests: 0 };
}

export async function updateType(id: string, input: { name?: string; active?: boolean }) {
  const current = await prisma.serviceType.findUnique({ where: { id } });
  if (!current) throw new AppError('Tipo não encontrado', 404);
  if (input.name !== undefined) await assertNameFree(input.name, id);
  await prisma.serviceType.update({ where: { id }, data: input });
}

/** Só apaga tipo sem pedidos; com pedidos, o caminho é desativar. */
export async function deleteType(id: string) {
  const t = await prisma.serviceType.findUnique({ where: { id }, include: { _count: { select: { requests: true } } } });
  if (!t) throw new AppError('Tipo não encontrado', 404);
  if (t._count.requests > 0) throw new AppError('Este tipo já tem pedidos. Desative-o em vez de apagar.', 409);
  await prisma.serviceType.delete({ where: { id } });
}

// ─── Pedidos ─────────────────────────────────────────────────

const requestInclude = {
  type: true,
  technician: true,
  materials: { include: { material: { select: { name: true, unit: true } } }, orderBy: { createdAt: 'asc' } },
} satisfies Prisma.RequestInclude;
type RequestRow = Prisma.RequestGetPayload<{ include: typeof requestInclude }>;

const toSummary = (r: RequestRow) => ({
  id: r.id,
  protocol: protocol(r.number),
  type: { id: r.type.id, name: r.type.name },
  description: r.description,
  location: r.location,
  requesterName: r.requesterName,
  requesterPhone: r.requesterPhone,
  priority: r.priority as Priority,
  status: r.status as Status,
  source: r.source as Source,
  createdAt: r.createdAt.toISOString(),
  updatedAt: r.updatedAt.toISOString(),
  closedAt: r.closedAt?.toISOString() ?? null,
  photoFile: r.photoFile,
  isTest: r.isTest,
  conversationId: r.conversationId,
  prismaLaunchedAt: r.prismaLaunchedAt?.toISOString() ?? null,
  technician: r.technician ? { id: r.technician.id, name: r.technician.name, phone: r.technician.phone, role: r.technician.role } : null,
  materials: r.materials.map((m) => ({
    id: m.id,
    materialId: m.materialId,
    name: m.material.name,
    unit: m.material.unit,
    quantity: Math.round(m.quantity * 1000) / 1000,
    unitPriceCents: m.unitPriceCents,
    subtotalCents: Math.round(m.quantity * m.unitPriceCents),
  })),
  billingStatus: r.billingStatus as BillingStatus,
  billedAt: r.billedAt?.toISOString() ?? null,
  paidAt: r.paidAt?.toISOString() ?? null,
  ...totalsOf(r),
  scheduledAt: r.scheduledAt?.toISOString() ?? null,
  instructions: r.instructions,
});

export interface ListFilters {
  status?: Status;
  typeId?: string;
  q?: string;
}

export async function listRequests({ status, typeId, q }: ListFilters) {
  const where: Prisma.RequestWhereInput = { status, typeId };
  if (q) {
    const number = /^(?:pd-?)?0*(\d{1,9})$/i.exec(q)?.[1];
    where.OR = [
      { requesterName: { contains: q, mode: 'insensitive' } },
      { description: { contains: q, mode: 'insensitive' } },
      { location: { contains: q, mode: 'insensitive' } },
      ...(number ? [{ number: Number(number) }] : []),
    ];
  }
  const [rows, grouped] = await Promise.all([
    // Urgentes primeiro, depois os mais novos.
    prisma.request.findMany({ where, include: requestInclude, orderBy: [{ priority: 'desc' }, { createdAt: 'desc' }], take: 200 }),
    prisma.request.groupBy({ by: ['status'], _count: true }),
  ]);
  const counts = Object.fromEntries(STATUSES.map((s) => [s, 0])) as Record<Status, number>;
  for (const g of grouped) counts[g.status as Status] = g._count;
  return { requests: rows.map(toSummary), counts };
}

export async function getRequest(id: string) {
  const r = await prisma.request.findUnique({ where: { id }, include: { ...requestInclude, events: { orderBy: { createdAt: 'asc' } } } });
  if (!r) throw new AppError('Pedido não encontrado', 404);
  return {
    ...toSummary(r),
    events: r.events.map((e) => ({ id: e.id, kind: e.kind, text: e.text, userName: e.userName, createdAt: e.createdAt.toISOString() })),
  };
}

export interface CreateInput {
  typeId: string;
  description: string;
  location: string;
  requesterName: string;
  requesterPhone?: string | null;
  priority: Priority;
  source?: Source;
  /** Preenchidos quando o pedido nasce no chatbot. */
  photoFile?: string;
  conversationId?: string;
  isTest?: boolean;
}

/** Usado pelo painel e pelo chatbot. */
export async function createRequest(input: CreateInput, userName: string | null) {
  const type = await prisma.serviceType.findUnique({ where: { id: input.typeId } });
  if (!type || !type.active) throw new AppError('Escolha um tipo de serviço válido', 400);
  const source = input.source ?? 'manual';
  const r = await prisma.request.create({
    data: {
      ...input,
      source,
      events: { create: { kind: 'criado', text: input.isTest ? 'Pedido de teste aberto pelo simulador do chatbot' : source === 'whatsapp' ? 'Pedido aberto pelo chatbot no WhatsApp' : 'Pedido aberto pelo painel', userName } },
    },
    include: requestInclude,
  });
  log.info({ protocol: protocol(r.number), type: type.name, source }, 'Pedido criado');
  pedidosEvents.emit('changed');
  return toSummary(r);
}

export interface UpdateInput {
  typeId?: string;
  description?: string;
  location?: string;
  requesterName?: string;
  requesterPhone?: string | null;
  priority?: Priority;
  status?: Status;
  /** Motivo ou observação da mudança de situação (obrigatório ao cancelar). */
  note?: string;
  /** A planejadora marcou (ou desmarcou) que já lançou o pedido no Prisma. */
  prismaLaunched?: boolean;
  technicianId?: string | null;
  scheduledAt?: Date | null;
  instructions?: string | null;
  laborCents?: number;
  billingStatus?: BillingStatus;
}

export async function updateRequest(id: string, { note, status, prismaLaunched, billingStatus, ...fields }: UpdateInput, userName: string) {
  const current = await prisma.request.findUnique({ where: { id } });
  if (!current) throw new AppError('Pedido não encontrado', 404);

  if (fields.typeId && fields.typeId !== current.typeId) {
    const type = await prisma.serviceType.findUnique({ where: { id: fields.typeId } });
    if (!type || !type.active) throw new AppError('Escolha um tipo de serviço válido', 400);
  }

  const events: Prisma.RequestEventCreateWithoutRequestInput[] = [];
  const data: Prisma.RequestUncheckedUpdateInput = { ...fields };

  if (status && status !== current.status) {
    if (status === 'cancelado' && !note) throw new AppError('Informe o motivo do cancelamento', 400);
    data.status = status;
    data.closedAt = status === 'concluido' || status === 'cancelado' ? new Date() : null;
    events.push({
      kind: 'situacao',
      text: `${STATUS_LABEL[current.status as Status]} → ${STATUS_LABEL[status]}${note ? `: ${note}` : ''}`,
      userName,
    });
  }
  if (fields.technicianId !== undefined && fields.technicianId !== current.technicianId) {
    const tech = fields.technicianId ? await prisma.technician.findUnique({ where: { id: fields.technicianId } }) : null;
    if (fields.technicianId && (!tech || !tech.active)) throw new AppError('Escolha um técnico ativo', 400);
    events.push({ kind: 'edicao', text: tech ? `Técnico responsável: ${tech.name}` : 'Técnico responsável removido', userName });
  }
  if (fields.scheduledAt !== undefined && fields.scheduledAt?.getTime() !== current.scheduledAt?.getTime()) {
    events.push({ kind: 'edicao', text: fields.scheduledAt ? `Data prevista: ${formatWhen(fields.scheduledAt)}` : 'Data prevista removida', userName });
  }
  if (fields.instructions !== undefined && fields.instructions !== current.instructions) {
    events.push({ kind: 'edicao', text: fields.instructions ? 'Instruções para o técnico alteradas' : 'Instruções para o técnico removidas', userName });
  }
  if (fields.laborCents !== undefined && fields.laborCents !== current.laborCents) {
    events.push({ kind: 'edicao', text: `Mão de obra: ${formatBRL(fields.laborCents)}`, userName });
  }
  if (billingStatus && billingStatus !== current.billingStatus) {
    data.billingStatus = billingStatus;
    if (billingStatus === 'faturado') data.billedAt = current.billedAt ?? new Date();
    if (billingStatus === 'pago') {
      data.paidAt = new Date();
      data.billedAt = current.billedAt ?? new Date();
    }
    if (billingStatus === 'pendente') {
      data.billedAt = null;
      data.paidAt = null;
    }
    if (billingStatus !== 'pago' && current.paidAt) data.paidAt = null;
    events.push({ kind: 'edicao', text: `Faturamento: ${BILLING_LABEL[billingStatus]}`, userName });
  }
  if (prismaLaunched !== undefined && prismaLaunched !== Boolean(current.prismaLaunchedAt)) {
    data.prismaLaunchedAt = prismaLaunched ? new Date() : null;
    events.push({ kind: 'edicao', text: prismaLaunched ? 'Marcado como lançado no Prisma' : 'Desmarcado como lançado no Prisma', userName });
  }
  if (fields.priority && fields.priority !== current.priority) {
    events.push({ kind: 'edicao', text: fields.priority === 'urgente' ? 'Marcado como urgente' : 'Urgência removida', userName });
  }
  const edited = (['typeId', 'description', 'location', 'requesterName', 'requesterPhone'] as const).some(
    (k) => fields[k] !== undefined && fields[k] !== current[k],
  );
  if (edited) events.push({ kind: 'edicao', text: 'Dados do pedido alterados', userName });

  await prisma.request.update({ where: { id }, data: { ...data, events: { create: events } } });
  pedidosEvents.emit('changed');
  return getRequest(id);
}

export async function addNote(id: string, text: string, userName: string) {
  const exists = await prisma.request.count({ where: { id } });
  if (!exists) throw new AppError('Pedido não encontrado', 404);
  await prisma.requestEvent.create({ data: { requestId: id, kind: 'nota', text, userName } });
  return getRequest(id);
}
