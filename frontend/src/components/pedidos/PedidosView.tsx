'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { ClipboardList, FileSpreadsheet, Loader2, Plus, Printer, Search, SearchX } from 'lucide-react';
import { osUrl } from '@/lib/os-api';
import { cn } from '@/lib/cn';
import { formatWhen, pedidosApi, STATUS_LABEL, STATUSES, type MaintenanceRequest, type RequestDetail, type ServiceType, type Status } from '@/lib/pedidos-api';
import { alertError, button, field } from '@/lib/ui';
import { ExportDialog } from './ExportDialog';
import { RequestDetails } from './RequestDetails';
import { RequestForm } from './RequestForm';
import { PrismaBadge, StatusBadge, TestBadge, UrgentBadge } from './status';

type Counts = Record<Status, number>;

/** Tela de pedidos: filtros, lista, novo pedido e detalhes. */
export function PedidosView() {
  const router = useRouter();
  const params = useSearchParams();
  const urlQuery = params.get('q') ?? '';

  const [types, setTypes] = useState<ServiceType[]>([]);
  const [requests, setRequests] = useState<MaintenanceRequest[] | null>(null);
  const [counts, setCounts] = useState<Counts | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<Status | undefined>();
  const [typeId, setTypeId] = useState('');
  const [search, setSearch] = useState(urlQuery);
  const [query, setQuery] = useState(urlQuery);
  const [openId, setOpenId] = useState<string | null>(null);
  const [form, setForm] = useState<{ editing?: RequestDetail } | null>(null);
  const [exporting, setExporting] = useState(false);
  const [version, setVersion] = useState(0);
  const refresh = useCallback(() => setVersion((v) => v + 1), []);

  // A busca do topo da tela chega pelo endereço (?q=).
  useEffect(() => {
    setSearch(urlQuery);
    setQuery(urlQuery);
  }, [urlQuery]);

  // Espera a pessoa parar de digitar antes de buscar.
  useEffect(() => {
    const timer = setTimeout(() => setQuery(search.trim()), 300);
    return () => clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    pedidosApi.types().then(setTypes).catch(() => undefined);
  }, [version]);

  useEffect(() => {
    const controller = new AbortController();
    pedidosApi
      .list({ status, typeId, q: query }, controller.signal)
      .then((r) => {
        setRequests(r.requests);
        setCounts(r.counts as Counts);
        setError(null);
      })
      .catch((err) => {
        if (!controller.signal.aborted) setError(err instanceof Error ? err.message : 'Erro ao carregar os pedidos');
      });
    return () => controller.abort();
  }, [status, typeId, query, version]);

  const total = counts ? STATUSES.reduce((sum, s) => sum + counts[s], 0) : 0;
  const filtering = Boolean(status || typeId || query);
  const tabs: { key: Status | undefined; label: string; count: number }[] = [
    { key: undefined, label: 'Todos', count: total },
    ...STATUSES.map((s) => ({ key: s, label: STATUS_LABEL[s], count: counts?.[s] ?? 0 })),
  ];

  function clearFilters() {
    setStatus(undefined);
    setTypeId('');
    setSearch('');
    if (urlQuery) router.replace('/pedidos');
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-3xl font-bold tracking-tight text-ink">Pedidos de manutenção</h1>
        <div className="flex flex-wrap gap-2">
          {requests && requests.length > 0 && (
            <a
              href={osUrl(requests.slice(0, 50).map((r) => r.id))}
              target="_blank"
              rel="noreferrer"
              className={button.outline}
              title={requests.length > 50 ? 'Só os 50 primeiros da lista' : 'Uma ordem de serviço por pedido da lista'}
            >
              <Printer className="size-4" aria-hidden />
              OS da lista ({Math.min(requests.length, 50)})
            </a>
          )}
          <button type="button" onClick={() => setExporting(true)} className={button.outline}>
            <FileSpreadsheet className="size-4" aria-hidden />
            Planilha
          </button>
          <button type="button" onClick={() => setForm({})} disabled={!types.some((t) => t.active)} className={button.primary}>
            <Plus className="size-4" aria-hidden />
            Novo pedido
          </button>
        </div>
      </div>

      <section className="card p-4 sm:p-5">
        <div className="flex flex-wrap items-center gap-3">
          <div role="tablist" aria-label="Filtrar por situação" className="flex flex-wrap gap-1 rounded-2xl bg-canvas/60 p-1">
            {tabs.map((tab) => {
              const active = status === tab.key;
              return (
                <button
                  key={tab.label}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setStatus(tab.key)}
                  className={cn(
                    'flex items-center gap-2 rounded-xl px-3 py-2 text-sm font-semibold transition',
                    active ? 'bg-cobalt-500 text-white' : 'text-ink-2 hover:bg-raised hover:text-ink',
                  )}
                >
                  {tab.label}
                  <span className={cn('tabular rounded-md px-1.5 text-xs', active ? 'bg-white/20' : 'bg-raised text-ink-3')}>{tab.count}</span>
                </button>
              );
            })}
          </div>

          <div className="ml-auto flex w-full flex-wrap gap-3 sm:w-auto">
            <label className="min-w-40 flex-1 sm:flex-none">
              <span className="sr-only">Filtrar por tipo de serviço</span>
              <select className={cn(field, 'py-2.5')} value={typeId} onChange={(e) => setTypeId(e.target.value)}>
                <option value="">Todos os tipos</option>
                {types.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="relative min-w-52 flex-1 sm:flex-none">
              <span className="sr-only">Buscar pedido</span>
              <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-ink-3" aria-hidden />
              <input type="search" className={cn(field, 'py-2.5 pl-10')} value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Protocolo, cliente, local..." maxLength={80} />
            </label>
          </div>
        </div>

        {error && (
          <p role="alert" className={`${alertError} mt-4`}>
            {error}
          </p>
        )}

        {requests === null && !error ? (
          <div className="grid h-48 place-items-center" role="status" aria-label="Carregando">
            <Loader2 className="size-6 animate-spin text-cobalt-400" aria-hidden />
          </div>
        ) : requests && requests.length === 0 ? (
          <div className="grid place-items-center px-4 py-16 text-center">
            <span className="grid size-14 place-items-center rounded-2xl bg-raised text-ink-2">
              {filtering ? <SearchX className="size-6" aria-hidden /> : <ClipboardList className="size-6" aria-hidden />}
            </span>
            <p className="mt-4 font-semibold text-ink">{filtering ? 'Nenhum pedido com esses filtros' : 'Nenhum pedido ainda'}</p>
            <p className="mt-1 max-w-sm text-sm text-ink-2">
              {filtering ? 'Tente outra busca ou limpe os filtros.' : 'Abra o primeiro pedido pelo botão "Novo pedido". Depois, eles também chegam pelo WhatsApp.'}
            </p>
            {filtering && (
              <button type="button" onClick={clearFilters} className={`${button.outline} mt-4`}>
                Limpar filtros
              </button>
            )}
          </div>
        ) : (
          requests && (
            <div className="mt-3 overflow-x-auto">
              <table className="w-full min-w-[680px] text-left text-sm">
                <thead>
                  <tr className="text-xs text-ink-3">
                    <th scope="col" className="px-3 py-2 font-medium">Protocolo</th>
                    <th scope="col" className="px-3 py-2 font-medium">Tipo e defeito</th>
                    <th scope="col" className="px-3 py-2 font-medium">Local</th>
                    <th scope="col" className="px-3 py-2 font-medium">Quem pediu</th>
                    <th scope="col" className="px-3 py-2 font-medium">Recebido</th>
                    <th scope="col" className="px-3 py-2 font-medium">Situação</th>
                  </tr>
                </thead>
                <tbody>
                  {requests.map((r) => (
                    <tr key={r.id} onClick={() => setOpenId(r.id)} className="cursor-pointer border-t border-line/70 transition hover:bg-raised/60">
                      <td className="tabular px-3 py-3 font-semibold">
                        <button type="button" onClick={() => setOpenId(r.id)} className="rounded text-cobalt-300 hover:underline" aria-label={`Abrir o pedido ${r.protocol}`}>
                          {r.protocol}
                        </button>
                      </td>
                      <td className="max-w-64 px-3 py-3">
                        <span className="block font-medium text-ink">{r.type.name}</span>
                        <span className="block truncate text-xs text-ink-3">{r.description}</span>
                      </td>
                      <td className="max-w-52 px-3 py-3">
                        <span className="block truncate text-ink-2">{r.location}</span>
                        {r.technician && <span className="block truncate text-xs text-ink-3">Técnico: {r.technician.name}</span>}
                      </td>
                      <td className="px-3 py-3 text-ink">{r.requesterName}</td>
                      <td className="whitespace-nowrap px-3 py-3 text-ink-2">{formatWhen(r.createdAt)}</td>
                      <td className="px-3 py-3">
                        <span className="flex flex-wrap gap-1.5">
                          <StatusBadge status={r.status} />
                          {r.priority === 'urgente' && r.status !== 'concluido' && r.status !== 'cancelado' && <UrgentBadge />}
                          {r.isTest && <TestBadge />}
                          {r.prismaLaunchedAt && <PrismaBadge />}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        )}
      </section>

      {openId && !form && (
        <RequestDetails
          key={openId}
          id={openId}
          onClose={() => setOpenId(null)}
          onChanged={refresh}
          onEdit={(r) => setForm({ editing: r })}
        />
      )}
      {exporting && <ExportDialog types={types} onClose={() => setExporting(false)} onMarked={refresh} />}
      {form && (
        <RequestForm
          types={types}
          editing={form.editing}
          onClose={() => setForm(null)}
          onSaved={(id) => {
            setForm(null);
            setOpenId(id);
            refresh();
          }}
        />
      )}
    </div>
  );
}
