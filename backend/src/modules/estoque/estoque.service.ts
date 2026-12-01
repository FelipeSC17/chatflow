import { AppError } from '../../lib/errors.js';
import { logger } from '../../lib/logger.js';
import { prisma } from '../../lib/prisma.js';
import { pedidosEvents } from '../pedidos/pedidos.events.js';

const log = logger.child({ module: 'estoque' });

/** Quantidades com até 3 casas (2,5 m de fio; 0,25 kg de massa). Evita 0,30000000000000004. */
export const round3 = (n: number) => Math.round(n * 1000) / 1000;

type MaterialRow = {
  id: string;
  name: string;
  code: string | null;
  unit: string;
  costCents: number;
  priceCents: number;
  quantity: number;
  minQuantity: number;
  active: boolean;
};

export const toMaterial = (m: MaterialRow) => ({
  id: m.id,
  name: m.name,
  code: m.code,
  unit: m.unit,
  costCents: m.costCents,
  priceCents: m.priceCents,
  quantity: round3(m.quantity),
  minQuantity: round3(m.minQuantity),
  active: m.active,
  /** Abaixo (ou no) mínimo: hora de comprar. */
  low: m.active && m.minQuantity > 0 && m.quantity <= m.minQuantity,
});

export async function listMaterials() {
  const rows = await prisma.material.findMany({ orderBy: [{ active: 'desc' }, { name: 'asc' }] });
  return rows.map(toMaterial);
}

export interface MaterialInput {
  name: string;
  code: string | null;
  unit: string;
  costCents: number;
  priceCents: number;
  minQuantity: number;
  active?: boolean;
}

export async function createMaterial(input: MaterialInput & { quantity: number }, userName: string) {
  const { quantity, ...data } = input;
  const material = await prisma.material.create({
    data: {
      ...data,
      quantity: round3(quantity),
      movements: quantity > 0 ? { create: { kind: 'entrada', quantity: round3(quantity), balance: round3(quantity), note: 'Estoque inicial', userName } } : undefined,
    },
  });
  return toMaterial(material);
}

export async function updateMaterial(id: string, input: MaterialInput) {
  const { count } = await prisma.material.updateMany({ where: { id }, data: input });
  if (count === 0) throw new AppError('Material não encontrado', 404);
}

/**
 * Entrada (compra que chegou) soma ao estoque; ajuste corrige para a quantidade contada.
 * Tudo vira uma linha no histórico do material.
 */
export async function moveStock(id: string, input: { kind: 'entrada' | 'ajuste'; quantity: number; note: string | null }, userName: string) {
  return prisma.$transaction(async (tx) => {
    const material = await tx.material.findUnique({ where: { id } });
    if (!material) throw new AppError('Material não encontrado', 404);
    const delta = input.kind === 'entrada' ? input.quantity : input.quantity - material.quantity;
    const balance = round3(material.quantity + delta);
    if (input.kind === 'ajuste' && round3(delta) === 0) throw new AppError('A quantidade contada é igual à do sistema', 400);
    const updated = await tx.material.update({ where: { id }, data: { quantity: balance } });
    await tx.stockMovement.create({ data: { materialId: id, kind: input.kind, quantity: round3(delta), balance, note: input.note, userName } });
    return toMaterial(updated);
  });
}

export async function listMovements(materialId?: string) {
  const rows = await prisma.stockMovement.findMany({
    where: { materialId },
    orderBy: { createdAt: 'desc' },
    take: 200,
    include: { material: { select: { name: true, unit: true } } },
  });
  const requests = await prisma.request.findMany({
    where: { id: { in: rows.map((r) => r.requestId).filter((v): v is string => Boolean(v)) } },
    select: { id: true, number: true },
  });
  const protocolOf = new Map(requests.map((r) => [r.id, `PD-${String(r.number).padStart(4, '0')}`]));
  return rows.map((r) => ({
    id: r.id,
    material: r.material.name,
    unit: r.material.unit,
    kind: r.kind,
    quantity: round3(r.quantity),
    balance: round3(r.balance),
    protocol: r.requestId ? (protocolOf.get(r.requestId) ?? null) : null,
    note: r.note,
    userName: r.userName,
    createdAt: r.createdAt.toISOString(),
  }));
}

// ─── Materiais usados num pedido ─────────────────────────────

/** Usa um material no pedido: sai do estoque na hora (não deixa ficar negativo). */
export async function addToRequest(requestId: string, materialId: string, quantity: number, userName: string) {
  await prisma.$transaction(async (tx) => {
    const request = await tx.request.findUnique({ where: { id: requestId }, select: { status: true, number: true } });
    if (!request) throw new AppError('Pedido não encontrado', 404);
    if (request.status === 'cancelado') throw new AppError('Pedido cancelado não recebe materiais', 409);
    const material = await tx.material.findUnique({ where: { id: materialId } });
    if (!material || !material.active) throw new AppError('Escolha um material ativo', 400);

    // Baixa só se houver saldo, numa única operação (dois pedidos ao mesmo tempo não deixam o estoque negativo).
    const { count } = await tx.material.updateMany({ where: { id: materialId, quantity: { gte: quantity - 1e-9 } }, data: { quantity: { decrement: quantity } } });
    if (count === 0) {
      throw new AppError(`Estoque insuficiente de ${material.name}: há ${round3(material.quantity).toLocaleString('pt-BR')} ${material.unit}`, 409);
    }
    const after = await tx.material.findUniqueOrThrow({ where: { id: materialId } });
    await tx.material.update({ where: { id: materialId }, data: { quantity: round3(after.quantity) } });
    await tx.requestMaterial.create({
      data: { requestId, materialId, quantity: round3(quantity), unitPriceCents: material.priceCents, unitCostCents: material.costCents, userName },
    });
    await tx.stockMovement.create({ data: { materialId, kind: 'saida', quantity: -round3(quantity), balance: round3(after.quantity), requestId, userName } });
    await tx.requestEvent.create({ data: { requestId, kind: 'edicao', text: `Material usado: ${round3(quantity).toLocaleString('pt-BR')} ${material.unit} de ${material.name}`, userName } });
  });
  log.info({ requestId, materialId, quantity }, 'Material baixado do estoque');
  pedidosEvents.emit('changed');
}

/** Tira o material do pedido e devolve ao estoque. */
export async function removeFromRequest(requestId: string, itemId: string, userName: string) {
  await prisma.$transaction(async (tx) => {
    const item = await tx.requestMaterial.findFirst({ where: { id: itemId, requestId }, include: { material: true } });
    if (!item) throw new AppError('Item não encontrado', 404);
    const updated = await tx.material.update({ where: { id: item.materialId }, data: { quantity: { increment: item.quantity } } });
    await tx.requestMaterial.delete({ where: { id: itemId } });
    await tx.stockMovement.create({ data: { materialId: item.materialId, kind: 'estorno', quantity: item.quantity, balance: round3(updated.quantity), requestId, userName } });
    await tx.requestEvent.create({
      data: { requestId, kind: 'edicao', text: `Material devolvido ao estoque: ${round3(item.quantity).toLocaleString('pt-BR')} ${item.material.unit} de ${item.material.name}`, userName },
    });
  });
  pedidosEvents.emit('changed');
}
