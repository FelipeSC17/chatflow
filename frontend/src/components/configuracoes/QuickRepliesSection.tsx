'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Loader2, Pencil, Plus, Trash2, Zap } from 'lucide-react';
import { atendimentoApi, type QuickReply } from '@/lib/atendimento-api';
import { cn } from '@/lib/cn';
import { alertError, button, field, label } from '@/lib/ui';

type Draft = { id?: string; title: string; text: string };

/** Respostas prontas que a equipe usa nas conversas digitando "/". */
export function QuickRepliesSection() {
  const [items, setItems] = useState<QuickReply[] | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => atendimentoApi.quickReplies().then(setItems).catch((err) => setError(err instanceof Error ? err.message : 'Erro ao carregar')), []);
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
    const input = { title: draft.title, text: draft.text };
    if (await run(() => (draft.id ? atendimentoApi.updateQuick(draft.id, input) : atendimentoApi.createQuick(input)))) setDraft(null);
  }

  return (
    <section className="card p-5 sm:p-6" aria-labelledby="rapidas-titulo">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 id="rapidas-titulo" className="text-lg font-bold tracking-tight text-ink">
            Mensagens rápidas
          </h2>
          <p className="mt-1 max-w-2xl text-sm text-ink-2">
            Respostas prontas para a equipe. Na conversa, digite <kbd className="rounded bg-raised px-1.5 py-0.5 font-mono text-xs text-ink">/</kbd> para escolher. Use{' '}
            <code className="font-mono text-cobalt-200">{'{nome}'}</code> para o nome do cliente.
          </p>
        </div>
        {!draft && (
          <button type="button" onClick={() => setDraft({ title: '', text: '' })} className={button.primary}>
            <Plus className="size-4" aria-hidden />
            Nova mensagem
          </button>
        )}
      </div>

      {error && (
        <p role="alert" className={`${alertError} mt-4`}>
          {error}
        </p>
      )}

      {draft && (
        <form onSubmit={save} className="mt-4 space-y-4 rounded-2xl bg-raised/50 p-4 ring-1 ring-line">
          <div className="space-y-1.5">
            <label htmlFor="rapida-titulo" className={label}>
              Nome (aparece na lista)
            </label>
            <input id="rapida-titulo" className={field} value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} maxLength={60} placeholder="Ex.: Prazo de atendimento" />
          </div>
          <div className="space-y-1.5">
            <label htmlFor="rapida-texto" className={label}>
              Texto
            </label>
            <textarea
              id="rapida-texto"
              className={cn(field, 'resize-y')}
              rows={4}
              value={draft.text}
              onChange={(e) => setDraft({ ...draft, text: e.target.value })}
              maxLength={1000}
              placeholder="Ex.: Olá, {nome}! A equipe vai até o local em até 48 horas úteis."
            />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setDraft(null)} className={button.ghost}>
              Cancelar
            </button>
            <button type="submit" disabled={busy || draft.title.trim().length < 2 || !draft.text.trim()} className={button.primary}>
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
        !draft && <p className="mt-4 text-sm text-ink-3">Nenhuma mensagem rápida ainda.</p>
      ) : (
        <ul className="mt-4 divide-y divide-line/70">
          {items.map((q) => (
            <li key={q.id} className="flex items-start gap-3 py-3">
              <Zap className="mt-0.5 size-4 shrink-0 text-warn" aria-hidden />
              <div className="min-w-0 flex-1">
                <p className="font-semibold text-ink">{q.title}</p>
                <p className="line-clamp-2 whitespace-pre-wrap text-sm text-ink-2">{q.text}</p>
              </div>
              <button type="button" disabled={busy} onClick={() => setDraft(q)} aria-label={`Editar ${q.title}`} className={button.icon}>
                <Pencil className="size-4" aria-hidden />
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => window.confirm(`Apagar a mensagem "${q.title}"?`) && void run(() => atendimentoApi.deleteQuick(q.id))}
                aria-label={`Apagar ${q.title}`}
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
