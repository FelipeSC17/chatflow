'use client';

import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { Loader2, Printer, X } from 'lucide-react';
import { osApi, type CompanyInfo } from '@/lib/os-api';
import type { MaintenanceRequest } from '@/lib/pedidos-api';
import { button } from '@/lib/ui';
import { ServiceOrderSheet } from './ServiceOrderSheet';

/** Página de impressão: uma folha por pedido, com a barra de "Imprimir / Salvar PDF" só na tela. */
export function ServiceOrdersView() {
  const params = useSearchParams();
  const ids = useMemo(() => (params.get('ids') ?? '').split(',').filter(Boolean), [params]);
  const [data, setData] = useState<{ company: CompanyInfo; orders: MaintenanceRequest[] } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [issuedAt] = useState(() => new Date());

  useEffect(() => {
    if (ids.length === 0) return setError('Nenhum pedido escolhido.');
    osApi
      .orders(ids)
      .then((r) => {
        setData(r);
        document.title = r.orders.length === 1 ? `OS ${r.orders[0]!.protocol}` : `${r.orders.length} ordens de serviço`;
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Não foi possível carregar'));
  }, [ids]);

  function print() {
    if (!data) return;
    // O registro no histórico não pode atrasar nem impedir a impressão.
    void osApi.markPrinted(data.orders.map((o) => o.id)).catch(() => undefined);
    window.print();
  }

  return (
    <div className="min-h-screen pb-10 print:p-0">
      <div className="no-print sticky top-0 z-10 mb-6 border-b border-line bg-frame/95 backdrop-blur">
        <div className="mx-auto flex max-w-[210mm] flex-wrap items-center justify-between gap-3 px-4 py-3">
          <div className="min-w-0">
            <p className="font-semibold text-ink">{data ? (data.orders.length === 1 ? `Ordem de serviço ${data.orders[0]!.protocol}` : `${data.orders.length} ordens de serviço`) : 'Ordem de serviço'}</p>
            <p className="text-xs text-ink-3">Para PDF, escolha &quot;Salvar como PDF&quot; no lugar da impressora.</p>
          </div>
          <div className="flex gap-2">
            <button type="button" onClick={() => window.close()} className={button.ghost}>
              <X className="size-4" aria-hidden />
              Fechar
            </button>
            <button type="button" onClick={print} disabled={!data} className={button.primary}>
              <Printer className="size-4" aria-hidden />
              Imprimir ou salvar PDF
            </button>
          </div>
        </div>
      </div>

      {error ? (
        <p role="alert" className="mx-auto max-w-md rounded-xl bg-bad/10 px-4 py-3 text-center text-sm font-medium text-bad ring-1 ring-bad/25">
          {error}
        </p>
      ) : !data ? (
        <div className="grid h-80 place-items-center" role="status" aria-label="Carregando">
          <Loader2 className="size-7 animate-spin text-cobalt-400" aria-hidden />
        </div>
      ) : (
        <main id="conteudo" className="space-y-8 px-2 print:space-y-0 print:px-0">
          {data.orders.map((order) => (
            <ServiceOrderSheet key={order.id} order={order} company={data.company} issuedAt={issuedAt} />
          ))}
        </main>
      )}
    </div>
  );
}
