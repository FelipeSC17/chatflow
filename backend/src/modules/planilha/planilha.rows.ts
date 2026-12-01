import type { Prisma } from '@prisma/client';
import { env } from '../../config/env.js';
import { protocol } from '../pedidos/pedidos.service.js';

/**
 * As colunas da planilha, na ordem. O Excel para baixar e a Planilha Google usam as mesmas,
 * para a planejadora ver sempre o mesmo formato.
 */
export const COLUMNS = [
  { key: 'protocolo', header: 'Protocolo', width: 12 },
  { key: 'recebido', header: 'Recebido em', width: 17 },
  { key: 'tipo', header: 'Tipo', width: 14 },
  { key: 'defeito', header: 'Defeito', width: 50 },
  { key: 'local', header: 'Local', width: 32 },
  { key: 'solicitante', header: 'Solicitante', width: 24 },
  { key: 'telefone', header: 'Telefone', width: 17 },
  { key: 'prioridade', header: 'Prioridade', width: 11 },
  { key: 'situacao', header: 'Situação', width: 15 },
  { key: 'origem', header: 'Origem', width: 11 },
  { key: 'foto', header: 'Foto', width: 7 },
  { key: 'concluido', header: 'Fechado em', width: 17 },
  { key: 'prisma', header: 'Lançado no Prisma', width: 18 },
] as const;

export type ColumnKey = (typeof COLUMNS)[number]['key'];
export const DATE_COLUMNS: ColumnKey[] = ['recebido', 'concluido', 'prisma'];

export const STATUS_LABEL: Record<string, string> = { aberto: 'Aberto', andamento: 'Em andamento', concluido: 'Concluído', cancelado: 'Cancelado' };

export type RequestWithType = Prisma.RequestGetPayload<{ include: { type: true } }>;

/** 5511988887777 → (11) 98888-7777 */
export function formatPhone(phone: string | null): string {
  if (!phone) return '';
  const d = phone.startsWith('55') ? phone.slice(2) : phone;
  if (d.length < 10) return phone;
  return `(${d.slice(0, 2)}) ${d.slice(2, d.length - 4)}-${d.slice(-4)}`;
}

/** Hora local da empresa (fuso do .env), escrita como "10/11/2026 14:05". */
export function formatLocal(date: Date | null): string {
  if (!date) return '';
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('pt-BR', { timeZone: env.TIMEZONE, day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
      .formatToParts(date)
      .map((p) => [p.type, p.value]),
  );
  return `${parts.day}/${parts.month}/${parts.year} ${parts.hour}:${parts.minute}`;
}

/**
 * O Excel guarda datas sem fuso. Para a célula mostrar a hora da empresa (e não a de Londres),
 * a data vai "deslocada" para o fuso local.
 */
export function toLocalWallClock(date: Date | null): Date | null {
  if (!date) return null;
  const [d, t] = formatLocal(date).split(' ');
  const [day, month, year] = d!.split('/').map(Number);
  const [hour, minute] = t!.split(':').map(Number);
  return new Date(Date.UTC(year!, month! - 1, day!, hour!, minute!));
}

export function toRow(r: RequestWithType) {
  return {
    protocolo: protocol(r.number),
    recebido: r.createdAt,
    tipo: r.type.name,
    defeito: r.description,
    local: r.location,
    solicitante: r.requesterName,
    telefone: formatPhone(r.requesterPhone),
    prioridade: r.priority === 'urgente' ? 'Urgente' : 'Normal',
    situacao: STATUS_LABEL[r.status] ?? r.status,
    origem: r.source === 'whatsapp' ? 'WhatsApp' : 'Painel',
    foto: r.photoFile ? 'Sim' : 'Não',
    concluido: r.closedAt,
    prisma: r.prismaLaunchedAt,
  } satisfies Record<ColumnKey, string | Date | null>;
}

/** Texto que começa com = + - @ vira fórmula numa planilha; o apóstrofo no começo força a ser só texto. */
export function neutralizeFormula(value: string): string {
  return /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
}
