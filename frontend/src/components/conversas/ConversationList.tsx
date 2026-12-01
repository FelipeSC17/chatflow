'use client';

import { Bot, Hourglass, MessageCircleOff, Search, UserRound } from 'lucide-react';
import { timeAgo, VIEW_LABEL, VIEWS, type ConversationSummary, type View } from '@/lib/atendimento-api';
import { cn } from '@/lib/cn';
import { formatPhone, type ServiceType } from '@/lib/pedidos-api';
import { field } from '@/lib/ui';

export interface ListState {
  view: View;
  typeId: string;
  search: string;
  tests: boolean;
}

const EMPTY: Record<View, string> = {
  aguardando: 'Ninguém esperando. Quando um cliente pedir para falar com uma pessoa, a conversa aparece aqui.',
  minhas: 'Você não está atendendo nenhuma conversa.',
  atendimento: 'Nenhuma conversa com a equipe agora.',
  robo: 'O robô não está conversando com ninguém agora.',
  encerradas: 'Nenhuma conversa encerrada.',
};

/** Coluna da esquerda: abas, filtros e a lista de conversas. */
export function ConversationList({
  state,
  onState,
  types,
  conversations,
  counts,
  selectedId,
  onSelect,
  meId,
  now,
}: {
  state: ListState;
  onState: (s: Partial<ListState>) => void;
  types: ServiceType[];
  conversations: ConversationSummary[] | null;
  counts: Partial<Record<View, number>>;
  selectedId: string | null;
  onSelect: (id: string) => void;
  meId: string;
  now: number;
}) {
  return (
    <section aria-label="Lista de conversas" className="card flex min-h-0 flex-col overflow-hidden">
      <div className="space-y-3 border-b border-line p-3">
        <div role="tablist" aria-label="Filtrar conversas" className="flex gap-1 overflow-x-auto rounded-2xl bg-canvas/60 p-1">
          {VIEWS.map((v) => {
            const active = state.view === v;
            const count = counts[v];
            return (
              <button
                key={v}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => onState({ view: v })}
                className={cn(
                  'flex shrink-0 items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold transition',
                  active ? 'bg-cobalt-500 text-white' : 'text-ink-2 hover:bg-raised hover:text-ink',
                )}
              >
                {VIEW_LABEL[v]}
                {count !== undefined && count > 0 && (
                  <span className={cn('tabular rounded-md px-1.5', active ? 'bg-white/20' : v === 'aguardando' ? 'bg-bad text-white' : 'bg-raised text-ink-3')}>{count}</span>
                )}
              </button>
            );
          })}
        </div>
        <div className="flex gap-2">
          <label className="relative min-w-0 flex-1">
            <span className="sr-only">Buscar conversa</span>
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-3" aria-hidden />
            <input type="search" className={cn(field, 'py-2 pl-9 text-sm')} value={state.search} onChange={(e) => onState({ search: e.target.value })} placeholder="Nome ou telefone" maxLength={80} />
          </label>
          <label className="w-36 shrink-0">
            <span className="sr-only">Filtrar por fila</span>
            <select className={cn(field, 'py-2 text-sm')} value={state.typeId} onChange={(e) => onState({ typeId: e.target.value })}>
              <option value="">Todas as filas</option>
              {types.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
          </label>
        </div>
        <label className="flex cursor-pointer items-center gap-2 text-xs text-ink-3">
          <input type="checkbox" checked={state.tests} onChange={(e) => onState({ tests: e.target.checked })} className="size-3.5 accent-cobalt-500" />
          Mostrar também as conversas do simulador
        </label>
      </div>

      <ul className="min-h-0 flex-1 overflow-y-auto" aria-live="polite">
        {conversations === null ? (
          Array.from({ length: 4 }, (_, i) => (
            <li key={i} className="flex gap-3 border-b border-line/60 p-4" aria-hidden>
              <span className="size-10 shrink-0 animate-pulse rounded-full bg-raised" />
              <span className="flex-1 space-y-2">
                <span className="block h-3 w-1/2 animate-pulse rounded bg-raised" />
                <span className="block h-3 w-3/4 animate-pulse rounded bg-raised" />
              </span>
            </li>
          ))
        ) : conversations.length === 0 ? (
          <li className="grid place-items-center px-6 py-14 text-center">
            <MessageCircleOff className="size-7 text-ink-3" aria-hidden />
            <p className="mt-3 max-w-60 text-sm text-ink-2">{state.search || state.typeId ? 'Nenhuma conversa com esses filtros.' : EMPTY[state.view]}</p>
          </li>
        ) : (
          conversations.map((c) => {
            const name = c.contact.name || formatPhone(c.contact.phone) || 'Cliente';
            const selected = c.id === selectedId;
            const urgent = c.awaitingReply && c.status === 'humano';
            return (
              <li key={c.id}>
                <button
                  type="button"
                  onClick={() => onSelect(c.id)}
                  aria-current={selected ? 'true' : undefined}
                  className={cn('flex w-full gap-3 border-b border-line/60 p-4 text-left transition', selected ? 'bg-cobalt-500/12' : 'hover:bg-raised/60')}
                >
                  <span className={cn('relative grid size-10 shrink-0 place-items-center rounded-full text-sm font-bold', selected ? 'bg-cobalt-500 text-white' : 'bg-raised text-ink-2')}>
                    {c.status === 'bot' ? <Bot className="size-4" aria-hidden /> : (name.trim()[0]?.toUpperCase() ?? <UserRound className="size-4" aria-hidden />)}
                    {urgent && <span className="absolute -right-0.5 -top-0.5 size-3 rounded-full bg-bad ring-2 ring-surface" aria-hidden />}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-baseline justify-between gap-2">
                      <span className="truncate text-sm font-semibold text-ink">{name}</span>
                      <span className="tabular shrink-0 text-[11px] text-ink-3">{timeAgo(c.lastMessageAt, now)}</span>
                    </span>
                    <span className={cn('mt-0.5 block truncate text-xs', urgent ? 'font-semibold text-ink' : 'text-ink-3')}>
                      {c.lastMessage ? `${c.lastMessage.role === 'cliente' ? '' : c.lastMessage.role === 'bot' ? 'Robô: ' : 'Você/equipe: '}${c.lastMessage.content}` : 'Sem mensagens'}
                    </span>
                    <span className="mt-1.5 flex flex-wrap items-center gap-1.5">
                      {c.queue && <span className="rounded-md bg-raised px-1.5 py-0.5 text-[10px] font-semibold text-ink-2">{c.queue.name}</span>}
                      {c.channel === 'simulador' && <span className="rounded-md bg-cobalt-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-cobalt-300">Teste</span>}
                      {urgent && (
                        <span className="inline-flex items-center gap-1 rounded-md bg-bad/12 px-1.5 py-0.5 text-[10px] font-semibold text-bad">
                          <Hourglass className="size-3" aria-hidden />
                          Esperando resposta
                        </span>
                      )}
                      {c.assignedUser && c.assignedUser.id !== meId && <span className="text-[10px] text-ink-3">com {c.assignedUser.name.split(' ')[0]}</span>}
                    </span>
                  </span>
                </button>
              </li>
            );
          })
        )}
      </ul>
    </section>
  );
}
