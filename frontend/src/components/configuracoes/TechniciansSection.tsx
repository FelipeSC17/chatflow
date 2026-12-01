'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { HardHat, Loader2, Pencil, Plus, Trash2 } from 'lucide-react';
import { cn } from '@/lib/cn';
import { osApi, type Technician } from '@/lib/os-api';
import { formatPhone } from '@/lib/pedidos-api';
import { alertError, button, field, label } from '@/lib/ui';

type Draft = { id?: string; name: string; phone: string; role: string };

/** Quem vai a campo. Aparece como responsável na ordem de serviço; não precisa de login. */
export function TechniciansSection() {
  const [items, setItems] = useState<Technician[] | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => osApi.technicians().then(setItems).catch((err) => setError(err instanceof Error ? err.message : 'Erro ao carregar')), []);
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

  async function save(e: FormEvent) {
    e.preventDefault();
    if (!draft) return;
    const input = { name: draft.name, phone: draft.phone, role: draft.role };
    if (await run(() => (draft.id ? osApi.updateTechnician(draft.id, input) : osApi.createTechnician(input)))) setDraft(null);
  }

  return (
    <section className="card p-5 sm:p-6" aria-labelledby="tecnicos-titulo">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 id="tecnicos-titulo" className="text-lg font-bold tracking-tight text-ink">
            Técnicos
          </h2>
          <p className="mt-1 max-w-2xl text-sm text-ink-2">Quem executa os serviços. Aparece como responsável na ordem de serviço e não precisa de login no sistema.</p>
        </div>
        {!draft && (
          <button type="button" onClick={() => setDraft({ name: '', phone: '', role: '' })} className={button.primary}>
            <Plus className="size-4" aria-hidden />
            Cadastrar técnico
          </button>
        )}
      </div>

      {error && (
        <p role="alert" className={`${alertError} mt-4`}>
          {error}
        </p>
      )}

      {draft && (
        <form onSubmit={save} className="mt-4 grid gap-4 rounded-2xl bg-raised/50 p-4 ring-1 ring-line sm:grid-cols-3" noValidate>
          <div className="space-y-1.5">
            <label htmlFor="tecnico-nome" className={label}>
              Nome
            </label>
            <input id="tecnico-nome" className={field} value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} maxLength={80} autoComplete="off" />
          </div>
          <div className="space-y-1.5">
            <label htmlFor="tecnico-funcao" className={label}>
              Função <span className="font-normal text-ink-3">(opcional)</span>
            </label>
            <input id="tecnico-funcao" className={field} value={draft.role} onChange={(e) => setDraft({ ...draft, role: e.target.value })} maxLength={60} placeholder="Ex.: Eletricista" />
          </div>
          <div className="space-y-1.5">
            <label htmlFor="tecnico-telefone" className={label}>
              Telefone <span className="font-normal text-ink-3">(opcional)</span>
            </label>
            <input id="tecnico-telefone" type="tel" className={field} value={draft.phone} onChange={(e) => setDraft({ ...draft, phone: e.target.value })} maxLength={20} placeholder="(11) 98888-7777" />
          </div>
          <div className="flex justify-end gap-2 sm:col-span-3">
            <button type="button" onClick={() => setDraft(null)} className={button.ghost}>
              Cancelar
            </button>
            <button type="submit" disabled={busy || draft.name.trim().length < 2} className={button.primary}>
              {busy && <Loader2 className="size-4 animate-spin" aria-hidden />}
              Salvar
            </button>
          </div>
        </form>
      )}

      {items === null ? (
        <div className="grid h-20 place-items-center" role="status" aria-label="Carregando">
          <Loader2 className="size-6 animate-spin text-cobalt-400" aria-hidden />
        </div>
      ) : items.length === 0 ? (
        !draft && <p className="mt-4 text-sm text-ink-3">Nenhum técnico cadastrado ainda.</p>
      ) : (
        <ul className="mt-4 divide-y divide-line/70">
          {items.map((t) => (
            <li key={t.id} className="flex flex-wrap items-center gap-3 py-3">
              <span className={cn('grid size-10 shrink-0 place-items-center rounded-full', t.active ? 'bg-cobalt-500/15 text-cobalt-200' : 'bg-raised text-ink-3')}>
                <HardHat className="size-4" aria-hidden />
              </span>
              <div className="min-w-0 flex-1">
                <p className={cn('truncate font-semibold', t.active ? 'text-ink' : 'text-ink-3 line-through')}>{t.name}</p>
                <p className="truncate text-xs text-ink-3">
                  {[t.role, formatPhone(t.phone), t.requests === 1 ? '1 pedido' : `${t.requests} pedidos`, !t.active && 'desativado'].filter(Boolean).join(' · ')}
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={t.active}
                aria-label={`${t.name} ativo`}
                disabled={busy}
                onClick={() => run(() => osApi.updateTechnician(t.id, { name: t.name, phone: t.phone ?? '', role: t.role ?? '', active: !t.active }))}
                className={cn('relative h-6 w-11 shrink-0 rounded-full transition', t.active ? 'bg-good' : 'bg-raised ring-1 ring-line')}
              >
                <span className={cn('absolute top-0.5 size-5 rounded-full bg-white transition-all', t.active ? 'left-[1.375rem]' : 'left-0.5')} aria-hidden />
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => setDraft({ id: t.id, name: t.name, phone: formatPhone(t.phone), role: t.role ?? '' })}
                aria-label={`Editar ${t.name}`}
                className={button.icon}
              >
                <Pencil className="size-4" aria-hidden />
              </button>
              <button
                type="button"
                disabled={busy || t.requests > 0}
                title={t.requests > 0 ? 'Técnico com pedidos não pode ser apagado: desative' : undefined}
                onClick={() => window.confirm(`Apagar ${t.name}?`) && void run(() => osApi.deleteTechnician(t.id))}
                aria-label={`Apagar ${t.name}`}
                className={cn(button.icon, 'hover:bg-bad/10 hover:text-bad')}
              >
                <Trash2 className="size-4" aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
