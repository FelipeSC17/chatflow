import { CheckCircle2, Inbox, Wrench, type LucideIcon } from 'lucide-react';
import { cn } from '@/lib/cn';
import { sampleTotals } from '@/lib/sample-data';

const CARDS: { label: string; value: number; hint: string; icon: LucideIcon; tone: string }[] = [
  { label: 'Pedidos abertos', value: sampleTotals.abertos, hint: 'Aguardando a equipe', icon: Inbox, tone: 'bg-cobalt-500 text-white' },
  { label: 'Em andamento', value: sampleTotals.andamento, hint: 'Sendo resolvidos agora', icon: Wrench, tone: 'bg-warn text-on-color' },
  { label: 'Concluídos no mês', value: sampleTotals.concluidos, hint: 'Entregues e confirmados', icon: CheckCircle2, tone: 'bg-good text-on-color' },
];

/** Indicadores do topo, em formato de bilhete (cor cheia com recortes nas laterais). */
export function TicketCards() {
  return (
    <ul className="grid gap-3 sm:grid-cols-3">
      {CARDS.map(({ label, value, hint, icon: Icon, tone }) => (
        <li key={label} className={cn('ticket relative flex min-h-32 items-center justify-between gap-3 overflow-hidden px-7 py-5', tone)}>
          <div className="min-w-0">
            <p className="text-sm font-semibold opacity-90">{label}</p>
            <p className="tabular mt-1 text-4xl font-extrabold tracking-tight">{value}</p>
            <p className="mt-1 truncate text-xs font-medium opacity-80">{hint}</p>
          </div>
          <span className="grid size-14 shrink-0 place-items-center rounded-2xl bg-black/15">
            <Icon className="size-7" strokeWidth={2} aria-hidden />
          </span>
        </li>
      ))}
    </ul>
  );
}
