'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { MessagesSquare } from 'lucide-react';
import { useAuth } from '@/components/auth/AuthGate';
import { atendimentoApi, type ConversationDetail, type ConversationSummary, type QuickReply, type View } from '@/lib/atendimento-api';
import { cn } from '@/lib/cn';
import { pedidosApi, type ServiceType } from '@/lib/pedidos-api';
import { alertError } from '@/lib/ui';
import { ConversationList, type ListState } from './ConversationList';
import { ConversationPanel } from './ConversationPanel';

const LIST_REFRESH_MS = 5_000;
const OPEN_REFRESH_MS = 3_000;

/** Tela de atendimento: lista à esquerda, conversa aberta à direita (no celular, uma de cada vez). */
export function ConversasView() {
  const { user } = useAuth();
  const router = useRouter();
  const params = useSearchParams();
  const selectedId = params.get('id');

  const [state, setState] = useState<ListState>({ view: 'aguardando', typeId: '', search: '', tests: false });
  const [query, setQuery] = useState('');
  const [types, setTypes] = useState<ServiceType[]>([]);
  const [quickReplies, setQuickReplies] = useState<QuickReply[]>([]);
  const [list, setList] = useState<ConversationSummary[] | null>(null);
  const [counts, setCounts] = useState<Partial<Record<View, number>>>({});
  const [open, setOpen] = useState<ConversationDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [tick, setTick] = useState(0);
  const refresh = useCallback(() => setTick((t) => t + 1), []);

  useEffect(() => {
    pedidosApi.types().then(setTypes).catch(() => undefined);
    atendimentoApi.quickReplies().then(setQuickReplies).catch(() => undefined);
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => setQuery(state.search.trim()), 300);
    return () => clearTimeout(timer);
  }, [state.search]);

  // Lista: carrega e atualiza sozinha.
  useEffect(() => {
    const controller = new AbortController();
    const load = () =>
      atendimentoApi
        .list({ view: state.view, typeId: state.typeId || undefined, q: query || undefined, tests: state.tests }, controller.signal)
        .then((r) => {
          setList(r.conversations);
          setCounts(r.counts);
          setNow(Date.now());
          setError(null);
        })
        .catch((err) => {
          if (!controller.signal.aborted) setError(err instanceof Error ? err.message : 'Erro ao carregar as conversas');
        });
    void load();
    const timer = setInterval(load, LIST_REFRESH_MS);
    return () => {
      controller.abort();
      clearInterval(timer);
    };
  }, [state.view, state.typeId, state.tests, query, tick]);

  // Conversa aberta: atualiza mais rápido, para as mensagens do cliente aparecerem logo.
  useEffect(() => {
    if (!selectedId) return setOpen(null);
    const controller = new AbortController();
    const load = () =>
      atendimentoApi
        .get(selectedId, controller.signal)
        .then(setOpen)
        .catch((err) => {
          if (!controller.signal.aborted) setError(err instanceof Error ? err.message : 'Erro ao abrir a conversa');
        });
    void load();
    const timer = setInterval(load, OPEN_REFRESH_MS);
    return () => {
      controller.abort();
      clearInterval(timer);
    };
  }, [selectedId]);

  const select = (id: string | null) => router.replace(id ? `/conversas?id=${id}` : '/conversas', { scroll: false });

  return (
    <div className="space-y-3">
      <h1 className="sr-only">Conversas</h1>
      {error && (
        <p role="alert" className={alertError}>
          {error}
        </p>
      )}
      <div className="grid h-[calc(100dvh-7.5rem)] min-h-[32rem] gap-4 lg:grid-cols-[minmax(19rem,24rem)_minmax(0,1fr)]">
        <div className={cn('min-h-0', selectedId ? 'hidden lg:grid' : 'grid')}>
          <ConversationList
            state={state}
            onState={(s) => setState((prev) => ({ ...prev, ...s }))}
            types={types}
            conversations={list}
            counts={counts}
            selectedId={selectedId}
            onSelect={select}
            meId={user.id}
            now={now}
          />
        </div>

        <div className={cn('min-h-0', selectedId ? 'grid' : 'hidden lg:grid')}>
          {open && open.id === selectedId ? (
            <ConversationPanel
              conversation={open}
              meId={user.id}
              quickReplies={quickReplies}
              onChange={(c) => {
                setOpen(c);
                refresh();
              }}
              onBack={() => select(null)}
            />
          ) : (
            <section className="card grid place-items-center p-8 text-center">
              <div className="max-w-sm">
                <span className="mx-auto grid size-14 place-items-center rounded-2xl bg-cobalt-500/15 text-cobalt-300 ring-1 ring-cobalt-400/25">
                  <MessagesSquare className="size-6" aria-hidden />
                </span>
                <p className="mt-4 font-semibold text-ink">{selectedId ? 'Abrindo a conversa...' : 'Escolha uma conversa'}</p>
                <p className="mt-1 text-sm text-ink-2">Em &quot;Aguardando&quot; ficam os clientes que pediram para falar com uma pessoa. Quem espera há mais tempo aparece primeiro.</p>
              </div>
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
