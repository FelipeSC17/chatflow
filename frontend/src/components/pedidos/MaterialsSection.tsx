'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { Loader2, Package, Plus, X } from 'lucide-react';
import { useAuth } from '@/components/auth/AuthGate';
import { cn } from '@/lib/cn';
import { BILLING_LABEL, BILLING_STATUSES, centsToInput, estoqueApi, formatBRL, formatQty, parseBRL, type BillingStatus, type Material } from '@/lib/estoque-api';
import { pedidosApi, type RequestDetail } from '@/lib/pedidos-api';
import { alertError, button, field } from '@/lib/ui';

/** Materiais usados no pedido (saem do estoque), mão de obra, total e faturamento. */
export function MaterialsSection({ request, onChanged }: { request: RequestDetail; onChanged: (r: RequestDetail) => void }) {
  const { user } = useAuth();
  const admin = user.role === 'administrador';
  const [materials, setMaterials] = useState<Material[]>([]);
  const [materialId, setMaterialId] = useState('');
  const [quantity, setQuantity] = useState('1');
  const [labor, setLabor] = useState(centsToInput(request.laborCents));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    estoqueApi.materials().then((items) => setMaterials(items.filter((m) => m.active))).catch(() => undefined);
  }, []);
  useEffect(() => setLabor(centsToInput(request.laborCents)), [request.laborCents]);

  async function run(action: () => Promise<unknown>) {
    setBusy(true);
    setError(null);
    try {
      await action();
      onChanged(await pedidosApi.get(request.id));
      // O saldo do estoque mudou: atualiza a lista para o próximo item.
      setMaterials((await estoqueApi.materials()).filter((m) => m.active));
      return true;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível salvar');
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function add(e: FormEvent) {
    e.preventDefault();
    if (await run(() => estoqueApi.useInRequest(request.id, materialId, quantity))) {
      setMaterialId('');
      setQuantity('1');
    }
  }

  function saveLabor() {
    const cents = parseBRL(labor);
    if (cents === null) return setError('Valor da mão de obra inválido');
    if (cents !== request.laborCents) void run(() => pedidosApi.update(request.id, { laborCents: cents }));
  }

  const selected = materials.find((m) => m.id === materialId);
  const cancelled = request.status === 'cancelado';

  return (
    <section aria-labelledby="materiais-titulo" className="space-y-3 border-t border-line pt-5">
      <h3 id="materiais-titulo" className="flex items-center gap-2 font-semibold text-ink">
        <Package className="size-4 text-ink-3" aria-hidden />
        Materiais e valores
      </h3>

      {request.materials.length > 0 ? (
        <ul className="divide-y divide-line/70 rounded-2xl bg-raised/40 ring-1 ring-line">
          {request.materials.map((m) => (
            <li key={m.id} className="flex items-center gap-3 px-3 py-2.5 text-sm">
              <span className="tabular w-16 shrink-0 text-right font-semibold text-ink">
                {formatQty(m.quantity)} {m.unit}
              </span>
              <span className="min-w-0 flex-1 truncate text-ink-2">{m.name}</span>
              <span className="tabular text-ink">{formatBRL(m.subtotalCents)}</span>
              {!cancelled && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => window.confirm(`Tirar ${m.name} do pedido? A quantidade volta para o estoque.`) && void run(() => estoqueApi.removeFromRequest(request.id, m.id))}
                  aria-label={`Tirar ${m.name} do pedido`}
                  className="grid size-7 place-items-center rounded-lg text-ink-3 transition hover:bg-bad/10 hover:text-bad"
                >
                  <X className="size-4" aria-hidden />
                </button>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-ink-3">Nenhum material usado ainda.</p>
      )}

      {!cancelled && (
        <form onSubmit={add} className="flex flex-wrap gap-2">
          <label className="min-w-0 flex-1 basis-48">
            <span className="sr-only">Material</span>
            <select className={cn(field, 'py-2.5')} value={materialId} onChange={(e) => setMaterialId(e.target.value)}>
              <option value="">{materials.length ? 'Escolha o material' : 'Cadastre materiais na tela Estoque'}</option>
              {materials.map((m) => (
                <option key={m.id} value={m.id} disabled={m.quantity <= 0}>
                  {m.name} · {formatQty(m.quantity)} {m.unit} em estoque
                </option>
              ))}
            </select>
          </label>
          <label className="w-24">
            <span className="sr-only">Quantidade{selected ? ` em ${selected.unit}` : ''}</span>
            <input className={cn(field, 'py-2.5')} value={quantity} onChange={(e) => setQuantity(e.target.value)} inputMode="decimal" placeholder={selected?.unit ?? 'qtd'} />
          </label>
          <button type="submit" disabled={busy || !materialId || !quantity.trim()} className={button.outline}>
            {busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Plus className="size-4" aria-hidden />}
            Usar
          </button>
        </form>
      )}

      {error && (
        <p role="alert" className={alertError}>
          {error}
        </p>
      )}

      <dl className="space-y-1.5 rounded-2xl bg-canvas/50 p-4 text-sm ring-1 ring-line">
        <div className="flex justify-between gap-3">
          <dt className="text-ink-2">Materiais</dt>
          <dd className="tabular text-ink">{formatBRL(request.materialsCents)}</dd>
        </div>
        <div className="flex items-center justify-between gap-3">
          <dt className="text-ink-2">
            <label htmlFor="mao-de-obra">Mão de obra</label>
          </dt>
          <dd>
            {admin ? (
              <input
                id="mao-de-obra"
                className={cn(field, 'w-32 py-1.5 text-right')}
                value={labor}
                onChange={(e) => setLabor(e.target.value)}
                onBlur={saveLabor}
                onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), saveLabor())}
                inputMode="decimal"
                disabled={busy}
              />
            ) : (
              <span className="tabular text-ink">{formatBRL(request.laborCents)}</span>
            )}
          </dd>
        </div>
        <div className="flex justify-between gap-3 border-t border-line pt-2 text-base">
          <dt className="font-semibold text-ink">Total do serviço</dt>
          <dd className="tabular font-bold text-ink">{formatBRL(request.totalCents)}</dd>
        </div>
        <div className="flex items-center justify-between gap-3 pt-1">
          <dt className="text-ink-2">
            <label htmlFor="faturamento">Faturamento</label>
          </dt>
          <dd>
            {admin ? (
              <select
                id="faturamento"
                className={cn(field, 'w-36 py-1.5')}
                value={request.billingStatus}
                disabled={busy}
                onChange={(e) => void run(() => pedidosApi.update(request.id, { billingStatus: e.target.value as BillingStatus }))}
              >
                {BILLING_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {BILLING_LABEL[s]}
                  </option>
                ))}
              </select>
            ) : (
              <span className="font-semibold text-ink">{BILLING_LABEL[request.billingStatus]}</span>
            )}
          </dd>
        </div>
      </dl>
    </section>
  );
}
