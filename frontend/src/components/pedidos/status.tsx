import { AlertTriangle, Ban, CheckCircle2, CircleDot, FlaskConical, Loader, Stamp, type LucideIcon } from 'lucide-react';
import { cn } from '@/lib/cn';
import { STATUS_LABEL, type Status } from '@/lib/pedidos-api';

/** Cor de sinalização + ícone para cada situação (nunca só a cor). */
export const STATUS_STYLE: Record<Status, { icon: LucideIcon; className: string }> = {
  aberto: { icon: CircleDot, className: 'bg-info/12 text-info ring-info/25' },
  andamento: { icon: Loader, className: 'bg-warn/12 text-warn ring-warn/25' },
  concluido: { icon: CheckCircle2, className: 'bg-good/12 text-good ring-good/25' },
  cancelado: { icon: Ban, className: 'bg-ink-3/12 text-ink-2 ring-ink-3/25' },
};

const pill = 'inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold ring-1';

export function StatusBadge({ status }: { status: Status }) {
  const { icon: Icon, className } = STATUS_STYLE[status];
  return (
    <span className={cn(pill, className)}>
      <Icon className="size-3.5" aria-hidden />
      {STATUS_LABEL[status]}
    </span>
  );
}

export function TestBadge() {
  return (
    <span className={cn(pill, 'bg-cobalt-500/12 text-cobalt-300 ring-cobalt-400/25')}>
      <FlaskConical className="size-3.5" aria-hidden />
      Teste
    </span>
  );
}

export function PrismaBadge() {
  return (
    <span className={cn(pill, 'bg-good/10 text-good ring-good/20')} title="Já lançado no Prisma">
      <Stamp className="size-3.5" aria-hidden />
      No Prisma
    </span>
  );
}

export function UrgentBadge() {
  return (
    <span className={cn(pill, 'bg-bad/12 text-bad ring-bad/25')}>
      <AlertTriangle className="size-3.5" aria-hidden />
      Urgente
    </span>
  );
}
