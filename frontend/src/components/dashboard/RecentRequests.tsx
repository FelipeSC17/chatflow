import { AlertTriangle, CheckCircle2, CircleDot, Loader, type LucideIcon } from 'lucide-react';
import { cn } from '@/lib/cn';
import { sampleRecent, STATUS_LABEL, type RequestStatus } from '@/lib/sample-data';

/** Cor de sinalização + ícone para cada situação (nunca só a cor). */
export const STATUS_STYLE: Record<RequestStatus, { icon: LucideIcon; className: string }> = {
  aberto: { icon: CircleDot, className: 'bg-info/12 text-info ring-info/25' },
  andamento: { icon: Loader, className: 'bg-warn/12 text-warn ring-warn/25' },
  concluido: { icon: CheckCircle2, className: 'bg-good/12 text-good ring-good/25' },
  urgente: { icon: AlertTriangle, className: 'bg-bad/12 text-bad ring-bad/25' },
};

export function StatusBadge({ status }: { status: RequestStatus }) {
  const { icon: Icon, className } = STATUS_STYLE[status];
  return (
    <span className={cn('inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold ring-1', className)}>
      <Icon className="size-3.5" aria-hidden />
      {STATUS_LABEL[status]}
    </span>
  );
}

/** Últimos pedidos recebidos. */
export function RecentRequests() {
  return (
    <section className="card min-w-0 p-5 sm:p-6" aria-labelledby="recentes-titulo">
      <h2 id="recentes-titulo" className="font-semibold text-ink">
        Últimos pedidos
      </h2>
      <div className="mt-3 overflow-x-auto">
        <table className="w-full min-w-[560px] text-left text-sm">
          <thead>
            <tr className="text-xs text-ink-3">
              <th scope="col" className="py-2 pr-4 font-medium">Protocolo</th>
              <th scope="col" className="py-2 pr-4 font-medium">Cliente</th>
              <th scope="col" className="py-2 pr-4 font-medium">Tipo e local</th>
              <th scope="col" className="py-2 pr-4 font-medium">Recebido</th>
              <th scope="col" className="py-2 font-medium">Situação</th>
            </tr>
          </thead>
          <tbody>
            {sampleRecent.map((r) => (
              <tr key={r.protocolo} className="border-t border-line/70">
                <td className="tabular py-3 pr-4 font-semibold text-ink-2">{r.protocolo}</td>
                <td className="py-3 pr-4 font-medium text-ink">{r.cliente}</td>
                <td className="py-3 pr-4">
                  <span className="block font-medium text-ink">{r.tipo}</span>
                  <span className="block text-xs text-ink-3">{r.local}</span>
                </td>
                <td className="whitespace-nowrap py-3 pr-4 text-ink-2">{r.data}</td>
                <td className="py-3">
                  <StatusBadge status={r.status} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
