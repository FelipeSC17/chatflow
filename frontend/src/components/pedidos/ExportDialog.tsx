'use client';

import { useId, useState, type FormEvent, type ReactNode } from 'react';
import { CheckCircle2, Download, Loader2, Stamp } from 'lucide-react';
import { Modal } from '@/components/ui/Modal';
import { STATUS_LABEL, STATUSES, type ServiceType, type Status } from '@/lib/pedidos-api';
import { planilhaApi, type ExportFilters } from '@/lib/planilha-api';
import { alertError, button, field, label } from '@/lib/ui';

/** AAAA-MM-DD na data do computador de quem está usando. */
const localDay = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

function Field({ title, children }: { title: string; children: (id: string) => ReactNode }) {
  const id = useId();
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className={label}>
        {title}
      </label>
      {children(id)}
    </div>
  );
}

/**
 * Planilha para a planejadora: escolhe o período e o que entra, baixa o Excel e,
 * depois de lançar no Prisma, marca de uma vez os pedidos que estavam nele.
 */
export function ExportDialog({ types, onClose, onMarked }: { types: ServiceType[]; onClose: () => void; onMarked: () => void }) {
  const today = new Date();
  const [filters, setFilters] = useState<ExportFilters>({
    de: localDay(new Date(today.getFullYear(), today.getMonth(), 1)),
    ate: localDay(today),
    pendentes: true,
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [download, setDownload] = useState<{ total: number; limite: string; filters: ExportFilters } | null>(null);
  const [marked, setMarked] = useState<number | null>(null);
  const set = <K extends keyof ExportFilters>(key: K, value: ExportFilters[K]) => {
    setFilters((f) => ({ ...f, [key]: value }));
    setDownload(null);
    setMarked(null);
  };

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setMarked(null);
    try {
      const result = await planilhaApi.downloadExcel(filters);
      setDownload({ ...result, filters });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível gerar a planilha');
    } finally {
      setBusy(false);
    }
  }

  async function mark() {
    if (!download) return;
    setBusy(true);
    setError(null);
    try {
      const r = await planilhaApi.markLaunched(download.filters, download.limite);
      setMarked(r.marked);
      onMarked();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível marcar os pedidos');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal title="Planilha de pedidos" onClose={onClose}>
      <form onSubmit={submit} className="space-y-4" noValidate>
        <p className="text-sm text-ink-2">O Excel vem com uma aba com todos os pedidos e uma aba para cada tipo de serviço. Pedidos de teste do simulador ficam de fora.</p>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field title="De">{(id) => <input id={id} type="date" className={field} value={filters.de ?? ''} onChange={(e) => set('de', e.target.value || undefined)} />}</Field>
          <Field title="Até">{(id) => <input id={id} type="date" className={field} value={filters.ate ?? ''} onChange={(e) => set('ate', e.target.value || undefined)} />}</Field>
          <Field title="Tipo de serviço">
            {(id) => (
              <select id={id} className={field} value={filters.tipo ?? ''} onChange={(e) => set('tipo', e.target.value || undefined)}>
                <option value="">Todos os tipos</option>
                {types.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
            )}
          </Field>
          <Field title="Situação">
            {(id) => (
              <select id={id} className={field} value={filters.situacao ?? ''} onChange={(e) => set('situacao', (e.target.value || undefined) as Status | undefined)}>
                <option value="">Todas</option>
                {STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {STATUS_LABEL[s]}
                  </option>
                ))}
              </select>
            )}
          </Field>
        </div>

        <label className="flex cursor-pointer items-start gap-3 rounded-xl bg-raised/60 p-3 ring-1 ring-line">
          <input type="checkbox" checked={filters.pendentes ?? false} onChange={(e) => set('pendentes', e.target.checked)} className="mt-0.5 size-4 accent-cobalt-500" />
          <span className="text-sm">
            <span className="block font-semibold text-ink">Só os que ainda não foram lançados no Prisma</span>
            <span className="block text-ink-3">Assim a planilha traz só o que falta lançar.</span>
          </span>
        </label>

        {error && (
          <p role="alert" className={alertError}>
            {error}
          </p>
        )}

        {download && (
          <div role="status" className="space-y-3 rounded-2xl bg-cobalt-500/10 p-4 ring-1 ring-cobalt-400/25">
            <p className="flex items-center gap-2 text-sm font-semibold text-ink">
              <CheckCircle2 className="size-4 text-good" aria-hidden />
              {download.total === 0 ? 'Nenhum pedido com esses filtros. A planilha foi baixada vazia.' : download.total === 1 ? 'Planilha baixada com 1 pedido.' : `Planilha baixada com ${download.total} pedidos.`}
            </p>
            {download.total > 0 &&
              (marked === null ? (
                <>
                  <p className="text-sm text-ink-2">Depois de lançar no Prisma, marque os pedidos desta planilha para eles não virem de novo na próxima.</p>
                  <button type="button" onClick={mark} disabled={busy} className={button.outline}>
                    <Stamp className="size-4" aria-hidden />
                    Marcar como lançados no Prisma
                  </button>
                </>
              ) : (
                <p className="text-sm text-good">{marked === 1 ? '1 pedido marcado como lançado no Prisma.' : `${marked} pedidos marcados como lançados no Prisma.`}</p>
              ))}
          </div>
        )}

        <div className="flex justify-end gap-2 pt-1">
          <button type="button" onClick={onClose} className={button.ghost}>
            Fechar
          </button>
          <button type="submit" disabled={busy} className={button.primary}>
            {busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Download className="size-4" aria-hidden />}
            Baixar Excel
          </button>
        </div>
      </form>
    </Modal>
  );
}
