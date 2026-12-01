'use client';

import { useCallback, useEffect, useId, useState, type FormEvent, type ReactNode } from 'react';
import { AlertTriangle, ArrowDownToLine, Loader2, Package, Pencil, Plus, Scale } from 'lucide-react';
import { useAuth } from '@/components/auth/AuthGate';
import { Modal } from '@/components/ui/Modal';
import { cn } from '@/lib/cn';
import { centsToInput, estoqueApi, formatBRL, formatQty, parseBRL, type Material } from '@/lib/estoque-api';
import { alertError, button, field, label } from '@/lib/ui';

function Field({ title, hint, children }: { title: string; hint?: string; children: (id: string) => ReactNode }) {
  const id = useId();
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className={label}>
        {title} {hint && <span className="font-normal text-ink-3">({hint})</span>}
      </label>
      {children(id)}
    </div>
  );
}

type Draft = { id?: string; name: string; code: string; unit: string; cost: string; price: string; minQuantity: string; quantity: string; active: boolean };
const EMPTY: Draft = { name: '', code: '', unit: 'un', cost: '', price: '', minQuantity: '', quantity: '', active: true };

/** Lista de materiais com saldo, preço e aviso de estoque baixo. */
export function MaterialsTab() {
  const { user } = useAuth();
  const admin = user.role === 'administrador';
  const [items, setItems] = useState<Material[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [moving, setMoving] = useState<{ material: Material; kind: 'entrada' | 'ajuste' } | null>(null);
  const [search, setSearch] = useState('');

  const load = useCallback(() => estoqueApi.materials().then(setItems).catch((err) => setError(err instanceof Error ? err.message : 'Erro ao carregar')), []);
  useEffect(() => void load(), [load]);

  const low = items?.filter((m) => m.low) ?? [];
  const term = search.trim().toLowerCase();
  const visible = items?.filter((m) => !term || m.name.toLowerCase().includes(term) || m.code?.toLowerCase().includes(term)) ?? null;
  const stockValue = items?.filter((m) => m.active).reduce((s, m) => s + Math.round(m.quantity * m.costCents), 0) ?? 0;

  return (
    <div className="space-y-4">
      {low.length > 0 && (
        <p role="status" className="flex items-start gap-2 rounded-2xl bg-warn/10 px-4 py-3 text-sm text-warn ring-1 ring-warn/25">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
          <span>
            <strong>{low.length === 1 ? '1 material está' : `${low.length} materiais estão`} no mínimo ou abaixo:</strong> {low.map((m) => m.name).join(', ')}.
          </span>
        </p>
      )}

      <section className="card p-4 sm:p-5">
        <div className="flex flex-wrap items-center gap-3">
          <label className="min-w-52 flex-1">
            <span className="sr-only">Buscar material</span>
            <input type="search" className={cn(field, 'py-2.5')} value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Buscar material ou código" />
          </label>
          {admin && <p className="text-sm text-ink-3">Valor em estoque (custo): <strong className="tabular text-ink">{formatBRL(stockValue)}</strong></p>}
          {admin && (
            <button type="button" onClick={() => setDraft(EMPTY)} className={button.primary}>
              <Plus className="size-4" aria-hidden />
              Novo material
            </button>
          )}
        </div>

        {error && (
          <p role="alert" className={`${alertError} mt-4`}>
            {error}
          </p>
        )}

        {visible === null ? (
          <div className="grid h-40 place-items-center" role="status" aria-label="Carregando">
            <Loader2 className="size-6 animate-spin text-cobalt-400" aria-hidden />
          </div>
        ) : visible.length === 0 ? (
          <div className="grid place-items-center px-4 py-14 text-center">
            <span className="grid size-14 place-items-center rounded-2xl bg-raised text-ink-2">
              <Package className="size-6" aria-hidden />
            </span>
            <p className="mt-4 font-semibold text-ink">{term ? 'Nenhum material com essa busca' : 'Nenhum material cadastrado'}</p>
            <p className="mt-1 max-w-sm text-sm text-ink-2">{term ? 'Tente outro nome.' : 'Cadastre os materiais que a equipe usa (fios, canos, torneiras, tinta...). Depois, eles são baixados direto no pedido.'}</p>
          </div>
        ) : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[720px] text-left text-sm">
              <thead>
                <tr className="text-xs text-ink-3">
                  <th scope="col" className="px-3 py-2 font-medium">Material</th>
                  <th scope="col" className="px-3 py-2 text-right font-medium">Em estoque</th>
                  <th scope="col" className="px-3 py-2 text-right font-medium">Mínimo</th>
                  <th scope="col" className="px-3 py-2 text-right font-medium">Custo</th>
                  <th scope="col" className="px-3 py-2 text-right font-medium">Preço cobrado</th>
                  {admin && <th scope="col" className="px-3 py-2"><span className="sr-only">Ações</span></th>}
                </tr>
              </thead>
              <tbody>
                {visible.map((m) => (
                  <tr key={m.id} className={cn('border-t border-line/70', !m.active && 'opacity-50')}>
                    <td className="px-3 py-3">
                      <span className="block font-medium text-ink">{m.name}</span>
                      <span className="block text-xs text-ink-3">{[m.code, !m.active && 'desativado'].filter(Boolean).join(' · ') || ' '}</span>
                    </td>
                    <td className="tabular whitespace-nowrap px-3 py-3 text-right">
                      <span className={cn('inline-flex items-center gap-1.5 font-semibold', m.low ? 'text-warn' : m.quantity <= 0 ? 'text-bad' : 'text-ink')}>
                        {m.low && <AlertTriangle className="size-3.5" aria-label="Estoque baixo" />}
                        {formatQty(m.quantity)} {m.unit}
                      </span>
                    </td>
                    <td className="tabular whitespace-nowrap px-3 py-3 text-right text-ink-2">{m.minQuantity ? `${formatQty(m.minQuantity)} ${m.unit}` : '—'}</td>
                    <td className="tabular whitespace-nowrap px-3 py-3 text-right text-ink-2">{formatBRL(m.costCents)}</td>
                    <td className="tabular whitespace-nowrap px-3 py-3 text-right text-ink">{formatBRL(m.priceCents)}</td>
                    {admin && (
                      <td className="px-3 py-3">
                        <span className="flex justify-end gap-1">
                          <button type="button" onClick={() => setMoving({ material: m, kind: 'entrada' })} className={cn(button.ghost, 'px-2 py-1.5 text-xs')} title="Registrar compra que chegou">
                            <ArrowDownToLine className="size-4" aria-hidden />
                            Entrada
                          </button>
                          <button type="button" onClick={() => setMoving({ material: m, kind: 'ajuste' })} className={cn(button.ghost, 'px-2 py-1.5 text-xs')} title="Corrigir para a quantidade contada">
                            <Scale className="size-4" aria-hidden />
                            Ajustar
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setDraft({
                                id: m.id,
                                name: m.name,
                                code: m.code ?? '',
                                unit: m.unit,
                                cost: centsToInput(m.costCents),
                                price: centsToInput(m.priceCents),
                                minQuantity: formatQty(m.minQuantity),
                                quantity: '',
                                active: m.active,
                              })
                            }
                            aria-label={`Editar ${m.name}`}
                            className={button.icon}
                          >
                            <Pencil className="size-4" aria-hidden />
                          </button>
                        </span>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {draft && <MaterialForm draft={draft} onClose={() => setDraft(null)} onSaved={() => (setDraft(null), void load())} />}
      {moving && <MoveForm {...moving} onClose={() => setMoving(null)} onSaved={() => (setMoving(null), void load())} />}
    </div>
  );
}

function MaterialForm({ draft, onClose, onSaved }: { draft: Draft; onClose: () => void; onSaved: () => void }) {
  const [form, setForm] = useState(draft);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const set = (key: keyof Draft, value: string | boolean) => setForm((f) => ({ ...f, [key]: value }));

  async function submit(e: FormEvent) {
    e.preventDefault();
    const costCents = parseBRL(form.cost);
    const priceCents = parseBRL(form.price);
    if (costCents === null || priceCents === null) return setError('Confira os valores (ex.: 12,50)');
    setBusy(true);
    setError(null);
    try {
      const input = { name: form.name, code: form.code, unit: form.unit, costCents, priceCents, minQuantity: form.minQuantity || '0', active: form.active };
      if (form.id) await estoqueApi.updateMaterial(form.id, input);
      else await estoqueApi.createMaterial({ ...input, quantity: form.quantity || '0' });
      onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível salvar');
      setBusy(false);
    }
  }

  return (
    <Modal title={form.id ? `Editar ${draft.name}` : 'Novo material'} onClose={onClose}>
      <form onSubmit={submit} className="grid gap-4 sm:grid-cols-2" noValidate>
        <div className="sm:col-span-2">
          <Field title="Nome">{(id) => <input id={id} className={field} value={form.name} onChange={(e) => set('name', e.target.value)} maxLength={80} placeholder="Ex.: Fio flexível 2,5 mm" />}</Field>
        </div>
        <Field title="Código" hint="opcional">
          {(id) => <input id={id} className={field} value={form.code} onChange={(e) => set('code', e.target.value)} maxLength={30} />}
        </Field>
        <Field title="Unidade">
          {(id) => (
            <input id={id} className={field} value={form.unit} onChange={(e) => set('unit', e.target.value)} maxLength={12} list="unidades" placeholder="un, m, kg, rolo..." />
          )}
        </Field>
        <datalist id="unidades">
          {['un', 'm', 'kg', 'l', 'rolo', 'caixa', 'pacote', 'saco', 'galão'].map((u) => (
            <option key={u} value={u} />
          ))}
        </datalist>
        <Field title="Custo de compra" hint="R$ por unidade">
          {(id) => <input id={id} className={field} value={form.cost} onChange={(e) => set('cost', e.target.value)} inputMode="decimal" placeholder="0,00" />}
        </Field>
        <Field title="Preço cobrado do cliente" hint="R$ por unidade">
          {(id) => <input id={id} className={field} value={form.price} onChange={(e) => set('price', e.target.value)} inputMode="decimal" placeholder="0,00" />}
        </Field>
        <Field title="Estoque mínimo" hint="avisa abaixo disso">
          {(id) => <input id={id} className={field} value={form.minQuantity} onChange={(e) => set('minQuantity', e.target.value)} inputMode="decimal" placeholder="0" />}
        </Field>
        {form.id ? (
          <label className="flex items-center gap-2 self-end pb-3 text-sm text-ink">
            <input type="checkbox" checked={form.active} onChange={(e) => set('active', e.target.checked)} className="size-4 accent-cobalt-500" />
            Material ativo
          </label>
        ) : (
          <Field title="Quantidade em estoque agora">
            {(id) => <input id={id} className={field} value={form.quantity} onChange={(e) => set('quantity', e.target.value)} inputMode="decimal" placeholder="0" />}
          </Field>
        )}
        {error && (
          <p role="alert" className={`${alertError} sm:col-span-2`}>
            {error}
          </p>
        )}
        <div className="flex justify-end gap-2 sm:col-span-2">
          <button type="button" onClick={onClose} className={button.ghost}>
            Cancelar
          </button>
          <button type="submit" disabled={busy || form.name.trim().length < 2 || !form.unit.trim()} className={button.primary}>
            {busy && <Loader2 className="size-4 animate-spin" aria-hidden />}
            Salvar
          </button>
        </div>
      </form>
    </Modal>
  );
}

function MoveForm({ material, kind, onClose, onSaved }: { material: Material; kind: 'entrada' | 'ajuste'; onClose: () => void; onSaved: () => void }) {
  const [quantity, setQuantity] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await estoqueApi.move(material.id, { kind, quantity, note });
      onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível salvar');
      setBusy(false);
    }
  }

  return (
    <Modal title={kind === 'entrada' ? `Entrada de ${material.name}` : `Ajustar ${material.name}`} onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <p className="text-sm text-ink-2">
          Hoje o sistema tem <strong className="text-ink">{formatQty(material.quantity)} {material.unit}</strong>.{' '}
          {kind === 'entrada' ? 'Informe quanto chegou: soma ao estoque.' : 'Informe quanto há de verdade depois de contar: o sistema corrige para esse número.'}
        </p>
        <Field title={kind === 'entrada' ? `Quantidade que chegou (${material.unit})` : `Quantidade contada (${material.unit})`}>
          {(id) => <input id={id} className={field} value={quantity} onChange={(e) => setQuantity(e.target.value)} inputMode="decimal" autoFocus />}
        </Field>
        <Field title="Observação" hint="opcional">
          {(id) => <input id={id} className={field} value={note} onChange={(e) => setNote(e.target.value)} maxLength={200} placeholder={kind === 'entrada' ? 'Ex.: nota fiscal 1234' : 'Ex.: contagem do mês'} />}
        </Field>
        {error && (
          <p role="alert" className={alertError}>
            {error}
          </p>
        )}
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className={button.ghost}>
            Cancelar
          </button>
          <button type="submit" disabled={busy || !quantity.trim()} className={button.primary}>
            {busy && <Loader2 className="size-4 animate-spin" aria-hidden />}
            {kind === 'entrada' ? 'Registrar entrada' : 'Ajustar estoque'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
