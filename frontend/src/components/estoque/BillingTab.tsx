'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Banknote, CheckCircle2, Clock3, Loader2, Receipt } from 'lucide-react';
import { cn } from '@/lib/cn';
import { BILLING_LABEL, BILLING_STATUSES, estoqueApi, formatBRL, type BillingReport, type BillingStatus } from '@/lib/estoque-api';
import { alertError, field } from '@/lib/ui';

const localDay = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

const STATUS_TONE: Record<BillingStatus, string> = {
  pendente: 'bg-warn/12 text-warn ring-warn/25',
  faturado: 'bg-info/12 text-info ring-info/25',
  pago: 'bg-good/12 text-good ring-good/25',
};

/** Quanto os serviços concluídos renderam no período, e o que falta faturar ou receber. */
export function BillingTab() {
  const today = new Date();
  const [from, setFrom] = useState(localDay(new Date(today.getFullYear(), today.getMonth(), 1)));
  const [to, setTo] = useState(localDay(today));
  const [status, setStatus] = useState<BillingStatus | ''>('');
  const [data, setData] = useState<BillingReport | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setData(null);
    estoqueApi
      .billing({ de: from || undefined, ate: to || undefined, situacao: status || undefined })
      .then((r) => {
        setData(r);
        setError(null);
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Erro ao carregar'));
  }, [from, to, status]);

  const s = data?.summary;
  const cards = s
    ? [
        { label: 'Total dos serviços', value: s.totalCents, hint: `${s.count} ${s.count === 1 ? 'serviço concluído' : 'serviços concluídos'}`, icon: Receipt, tone: 'bg-cobalt-500 text-white' },
        { label: 'Falta faturar', value: s.pendenteCents, hint: 'Situação "Pendente"', icon: Clock3, tone: 'bg-warn text-on-color' },
        { label: 'Faturado, a receber', value: s.faturadoCents, hint: 'Situação "Faturado"', icon: Banknote, tone: 'bg-info text-on-color' },
        { label: 'Recebido', value: s.pagoCents, hint: 'Situação "Pago"', icon: CheckCircle2, tone: 'bg-good text-on-color' },
      ]
    : [];

  return (
    <div className="space-y-4">
      <section className="card flex flex-wrap items-end gap-3 p-4 sm:p-5">
        <label className="space-y-1.5">
          <span className="block text-xs font-semibold text-ink-2">Concluídos de</span>
          <input type="date" className={cn(field, 'py-2.5')} value={from} onChange={(e) => setFrom(e.target.value)} />
        </label>
        <label className="space-y-1.5">
          <span className="block text-xs font-semibold text-ink-2">até</span>
          <input type="date" className={cn(field, 'py-2.5')} value={to} onChange={(e) => setTo(e.target.value)} />
        </label>
        <label className="space-y-1.5">
          <span className="block text-xs font-semibold text-ink-2">Faturamento</span>
          <select className={cn(field, 'py-2.5')} value={status} onChange={(e) => setStatus(e.target.value as BillingStatus | '')}>
            <option value="">Todos</option>
            {BILLING_STATUSES.map((st) => (
              <option key={st} value={st}>
                {BILLING_LABEL[st]}
              </option>
            ))}
          </select>
        </label>
        {s && (
          <p className="ml-auto text-sm text-ink-3">
            Materiais {formatBRL(s.materialsCents)} · Mão de obra {formatBRL(s.laborCents)} · Custo dos materiais {formatBRL(s.costCents)}
          </p>
        )}
      </section>

      {error && (
        <p role="alert" className={alertError}>
          {error}
        </p>
      )}

      {!data ? (
        <div className="grid h-40 place-items-center" role="status" aria-label="Carregando">
          <Loader2 className="size-6 animate-spin text-cobalt-400" aria-hidden />
        </div>
      ) : (
        <>
          <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {cards.map(({ label, value, hint, icon: Icon, tone }) => (
              <li key={label} className={cn('ticket flex min-h-28 items-center justify-between gap-3 px-6 py-4', tone)}>
                <div className="min-w-0">
                  <p className="text-sm font-semibold opacity-90">{label}</p>
                  <p className="tabular mt-1 truncate text-2xl font-extrabold tracking-tight">{formatBRL(value)}</p>
                  <p className="text-xs opacity-80">{hint}</p>
                </div>
                <Icon className="size-7 shrink-0 opacity-80" aria-hidden />
              </li>
            ))}
          </ul>

          <section className="card p-4 sm:p-5">
            {data.items.length === 0 ? (
              <p className="py-10 text-center text-sm text-ink-2">Nenhum serviço concluído nesse período.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[760px] text-left text-sm">
                  <thead>
                    <tr className="text-xs text-ink-3">
                      <th scope="col" className="px-3 py-2 font-medium">Pedido</th>
                      <th scope="col" className="px-3 py-2 font-medium">Cliente e local</th>
                      <th scope="col" className="px-3 py-2 font-medium">Concluído</th>
                      <th scope="col" className="px-3 py-2 text-right font-medium">Materiais</th>
                      <th scope="col" className="px-3 py-2 text-right font-medium">Mão de obra</th>
                      <th scope="col" className="px-3 py-2 text-right font-medium">Total</th>
                      <th scope="col" className="px-3 py-2 font-medium">Faturamento</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.items.map((i) => (
                      <tr key={i.id} className="border-t border-line/70">
                        <td className="px-3 py-3">
                          <Link href={`/pedidos?q=${i.protocol}`} className="font-semibold text-cobalt-300 hover:underline">
                            {i.protocol}
                          </Link>
                          <span className="block text-xs text-ink-3">{i.type}</span>
                        </td>
                        <td className="max-w-64 px-3 py-3">
                          <span className="block truncate text-ink">{i.requesterName}</span>
                          <span className="block truncate text-xs text-ink-3">{i.location}</span>
                        </td>
                        <td className="whitespace-nowrap px-3 py-3 text-ink-2">{i.closedAt ? new Date(i.closedAt).toLocaleDateString('pt-BR') : '—'}</td>
                        <td className="tabular whitespace-nowrap px-3 py-3 text-right text-ink-2">{formatBRL(i.materialsCents)}</td>
                        <td className="tabular whitespace-nowrap px-3 py-3 text-right text-ink-2">{formatBRL(i.laborCents)}</td>
                        <td className="tabular whitespace-nowrap px-3 py-3 text-right font-semibold text-ink">{formatBRL(i.totalCents)}</td>
                        <td className="px-3 py-3">
                          <span className={cn('inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ring-1', STATUS_TONE[i.billingStatus])}>{BILLING_LABEL[i.billingStatus]}</span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <p className="mt-3 px-3 text-xs text-ink-3">A situação do faturamento muda no próprio pedido (Pedidos → abrir o pedido → Materiais e valores).</p>
          </section>
        </>
      )}
    </div>
  );
}
