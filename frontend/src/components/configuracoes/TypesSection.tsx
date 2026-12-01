'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Check, Loader2, Pencil, Plus, Trash2, X } from 'lucide-react';
import { cn } from '@/lib/cn';
import { pedidosApi, type ServiceType } from '@/lib/pedidos-api';
import { alertError, button, field } from '@/lib/ui';

/** Tipos de serviço (nichos) que o cliente escolhe ao abrir um pedido. */
export function TypesSection() {
  const [types, setTypes] = useState<ServiceType[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [newName, setNewName] = useState('');
  const [editing, setEditing] = useState<{ id: string; name: string } | null>(null);

  const load = useCallback(
    () =>
      pedidosApi
        .types()
        .then(setTypes)
        .catch((err) => setError(err instanceof Error ? err.message : 'Erro ao carregar')),
    [],
  );
  useEffect(() => void load(), [load]);

  async function run(action: () => Promise<unknown>) {
    setBusy(true);
    setError(null);
    try {
      await action();
      await load();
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
    if (await run(() => pedidosApi.createType(newName))) setNewName('');
  }

  async function rename(e: FormEvent) {
    e.preventDefault();
    if (editing && (await run(() => pedidosApi.updateType(editing.id, { name: editing.name })))) setEditing(null);
  }

  return (
    <section className="card p-5 sm:p-6" aria-labelledby="tipos-servico-titulo">
      <h2 id="tipos-servico-titulo" className="text-lg font-bold tracking-tight text-ink">
        Tipos de serviço
      </h2>
      <p className="mt-1 max-w-2xl text-sm text-ink-2">
        São as opções que o cliente escolhe ao abrir um pedido. Tipo desativado some das opções novas, mas os pedidos antigos continuam com ele.
      </p>

      {error && (
        <p role="alert" className={`${alertError} mt-4`}>
          {error}
        </p>
      )}

      {types === null ? (
        <div className="grid h-32 place-items-center" role="status" aria-label="Carregando">
          <Loader2 className="size-6 animate-spin text-cobalt-400" aria-hidden />
        </div>
      ) : (
        <ul className="mt-4 divide-y divide-line/70">
          {types.map((t) => (
            <li key={t.id} className="flex flex-wrap items-center gap-3 py-3">
              {editing?.id === t.id ? (
                <form onSubmit={rename} className="flex min-w-0 flex-1 gap-2">
                  <label htmlFor={`tipo-${t.id}`} className="sr-only">
                    Nome do tipo
                  </label>
                  <input id={`tipo-${t.id}`} className={cn(field, 'py-2')} value={editing.name} onChange={(e) => setEditing({ id: t.id, name: e.target.value })} maxLength={40} autoFocus />
                  <button type="submit" disabled={busy || editing.name.trim().length < 2} aria-label="Salvar nome" className={button.icon}>
                    <Check className="size-4" aria-hidden />
                  </button>
                  <button type="button" onClick={() => setEditing(null)} aria-label="Cancelar edição" className={button.icon}>
                    <X className="size-4" aria-hidden />
                  </button>
                </form>
              ) : (
                <>
                  <div className="min-w-0 flex-1">
                    <p className={cn('truncate font-semibold', t.active ? 'text-ink' : 'text-ink-3 line-through')}>{t.name}</p>
                    <p className="text-xs text-ink-3">
                      {t.requests === 0 ? 'Nenhum pedido' : t.requests === 1 ? '1 pedido' : `${t.requests} pedidos`}
                      {!t.active && ' · desativado'}
                    </p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={t.active}
                    aria-label={`${t.name} ativo`}
                    disabled={busy}
                    onClick={() => run(() => pedidosApi.updateType(t.id, { active: !t.active }))}
                    className={cn('relative h-6 w-11 shrink-0 rounded-full transition', t.active ? 'bg-good' : 'bg-raised ring-1 ring-line')}
                  >
                    <span className={cn('absolute top-0.5 size-5 rounded-full bg-white transition-all', t.active ? 'left-[1.375rem]' : 'left-0.5')} aria-hidden />
                  </button>
                  <button type="button" disabled={busy} onClick={() => setEditing({ id: t.id, name: t.name })} aria-label={`Renomear ${t.name}`} className={button.icon}>
                    <Pencil className="size-4" aria-hidden />
                  </button>
                  <button
                    type="button"
                    disabled={busy || t.requests > 0}
                    title={t.requests > 0 ? 'Tipo com pedidos não pode ser apagado: desative' : undefined}
                    onClick={() => {
                      if (window.confirm(`Apagar o tipo "${t.name}"?`)) void run(() => pedidosApi.deleteType(t.id));
                    }}
                    aria-label={`Apagar ${t.name}`}
                    className={cn(button.icon, 'hover:bg-bad/10 hover:text-bad')}
                  >
                    <Trash2 className="size-4" aria-hidden />
                  </button>
                </>
              )}
            </li>
          ))}
        </ul>
      )}

      <form onSubmit={add} className="mt-4 flex max-w-md gap-2">
        <label htmlFor="novo-tipo" className="sr-only">
          Nome do novo tipo
        </label>
        <input id="novo-tipo" className={field} value={newName} onChange={(e) => setNewName(e.target.value)} maxLength={40} placeholder="Novo tipo (ex.: Pintura)" />
        <button type="submit" disabled={busy || newName.trim().length < 2} className={button.primary}>
          <Plus className="size-4" aria-hidden />
          Adicionar
        </button>
      </form>
    </section>
  );
}
