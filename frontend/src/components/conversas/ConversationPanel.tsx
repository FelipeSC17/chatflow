'use client';

import Link from 'next/link';
import { useEffect, useMemo, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import { ArrowLeft, Bot, CheckCheck, Hand, Loader2, Lock, Send, Undo2, Zap } from 'lucide-react';
import { ChatBubble } from '@/components/chatbot/ChatBubble';
import { Modal } from '@/components/ui/Modal';
import { atendimentoApi, type ConversationDetail, type QuickReply } from '@/lib/atendimento-api';
import { cn } from '@/lib/cn';
import { formatPhone, STATUS_LABEL, type Status } from '@/lib/pedidos-api';
import { alertError, button, field, label } from '@/lib/ui';

/** Painel da conversa aberta: mensagens, ações (assumir, devolver, encerrar) e a caixa de resposta. */
export function ConversationPanel({
  conversation,
  meId,
  quickReplies,
  onChange,
  onBack,
}: {
  conversation: ConversationDetail;
  meId: string;
  quickReplies: QuickReply[];
  onChange: (c: ConversationDetail) => void;
  onBack: () => void;
}) {
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [closing, setClosing] = useState(false);
  const listRef = useRef<HTMLOListElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  const c = conversation;
  const name = c.contact.name || formatPhone(c.contact.phone) || 'Cliente';
  const firstName = c.contact.name?.trim().split(/\s+/)[0] ?? '';
  const mine = c.assignedUser?.id === meId;
  const otherAgent = c.assignedUser && !mine ? c.assignedUser : null;
  const closed = c.status === 'encerrada';
  const canWrite = !closed && !otherAgent;

  // Mensagem nova: rola para o fim.
  const count = c.messages.length;
  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: 'smooth' });
  }, [count, c.id]);

  // Trocou de conversa: limpa o rascunho e o erro.
  useEffect(() => {
    setText('');
    setError(null);
  }, [c.id]);

  async function run(action: () => Promise<ConversationDetail>) {
    setBusy(true);
    setError(null);
    try {
      onChange(await action());
      return true;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível concluir');
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function send(e?: FormEvent) {
    e?.preventDefault();
    const message = text.trim();
    if (!message || busy) return;
    if (await run(() => atendimentoApi.reply(c.id, message))) {
      setText('');
      inputRef.current?.focus();
    }
  }

  // Mensagens rápidas: digite "/" no começo da caixa.
  const slash = text.startsWith('/') ? text.slice(1).toLowerCase() : null;
  const matches = useMemo(
    () => (slash === null ? [] : quickReplies.filter((q) => q.title.toLowerCase().includes(slash) || q.text.toLowerCase().includes(slash)).slice(0, 6)),
    [slash, quickReplies],
  );
  const pickQuick = (q: QuickReply) => {
    setText(q.text.replace(/(,\s*|\s+)?\{nome\}/g, (_m, before: string | undefined) => (firstName ? `${before ?? ''}${firstName}` : '')));
    requestAnimationFrame(() => inputRef.current?.focus());
  };

  function onKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key !== 'Enter' || e.shiftKey) return;
    e.preventDefault();
    if (matches.length > 0) pickQuick(matches[0]!);
    else void send();
  }

  const assume = () => {
    if (otherAgent && !window.confirm(`${otherAgent.name} está atendendo. Assumir a conversa no lugar dele(a)?`)) return;
    void run(() => atendimentoApi.assume(c.id, Boolean(otherAgent)));
  };

  return (
    <section aria-label={`Conversa com ${name}`} className="card flex min-h-0 flex-col overflow-hidden">
      <header className="flex flex-wrap items-center gap-3 border-b border-line px-4 py-3">
        <button type="button" onClick={onBack} aria-label="Voltar para a lista" className={cn(button.icon, 'lg:hidden')}>
          <ArrowLeft className="size-5" aria-hidden />
        </button>
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold text-ink">{name}</p>
          <p className="truncate text-xs text-ink-3">
            {c.channel === 'simulador' ? 'Conversa de teste (simulador)' : formatPhone(c.contact.phone)}
            {' · '}
            {closed ? 'Encerrada' : c.status === 'bot' ? 'O robô está conduzindo' : mine ? 'Você está atendendo' : otherAgent ? `${otherAgent.name} está atendendo` : 'Aguardando um atendente'}
          </p>
        </div>
        {!closed && (
          <div className="flex flex-wrap gap-2">
            {!mine && (
              <button type="button" disabled={busy} onClick={assume} className={button.primary}>
                <Hand className="size-4" aria-hidden />
                {otherAgent ? 'Assumir mesmo assim' : 'Assumir'}
              </button>
            )}
            {(mine || (!c.assignedUser && c.status === 'humano')) && (
              <button type="button" disabled={busy} onClick={() => run(() => atendimentoApi.giveBack(c.id))} className={button.outline} title="O robô volta a responder este cliente">
                <Undo2 className="size-4" aria-hidden />
                Devolver ao robô
              </button>
            )}
            {(mine || !c.assignedUser) && c.status === 'humano' && (
              <button type="button" disabled={busy} onClick={() => setClosing(true)} className={button.outline}>
                <CheckCheck className="size-4" aria-hidden />
                Encerrar
              </button>
            )}
          </div>
        )}
      </header>

      {c.requests.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 border-b border-line px-4 py-2 text-xs">
          <span className="text-ink-3">Pedidos:</span>
          {c.requests.map((r) => (
            <Link key={r.id} href={`/pedidos?q=${r.protocol}`} className="rounded-lg bg-raised px-2 py-1 font-semibold text-cobalt-300 ring-1 ring-line hover:ring-cobalt-400/60">
              {r.protocol} · {r.type} · {STATUS_LABEL[r.status as Status] ?? r.status}
            </Link>
          ))}
        </div>
      )}

      <ol ref={listRef} className="min-h-0 flex-1 space-y-2.5 overflow-y-auto bg-canvas/40 p-4">
        {c.messages.map((m) => (
          <ChatBubble key={m.id} message={m} side="empresa" />
        ))}
      </ol>

      {error && (
        <p role="alert" className={cn(alertError, 'mx-3 mt-3')}>
          {error}
        </p>
      )}

      {closed ? (
        <p className="flex items-center gap-2 border-t border-line px-4 py-4 text-sm text-ink-3">
          <Lock className="size-4" aria-hidden />
          Conversa encerrada. Se o cliente escrever de novo, ele começa uma conversa nova com o robô.
        </p>
      ) : otherAgent ? (
        <p className="flex items-center gap-2 border-t border-line px-4 py-4 text-sm text-ink-3">
          <Lock className="size-4" aria-hidden />
          {otherAgent.name} está atendendo. Para responder, assuma a conversa.
        </p>
      ) : (
        <form onSubmit={send} className="relative border-t border-line p-3">
          {matches.length > 0 && (
            <ul role="listbox" aria-label="Mensagens rápidas" className="absolute inset-x-3 bottom-full mb-2 overflow-hidden rounded-2xl bg-raised shadow-[0_20px_50px_-20px_rgb(0_0_0/0.9)] ring-1 ring-line">
              {matches.map((q, i) => (
                <li key={q.id} role="option" aria-selected={i === 0}>
                  <button type="button" onClick={() => pickQuick(q)} className={cn('block w-full px-4 py-2.5 text-left transition hover:bg-cobalt-500/15', i === 0 && 'bg-cobalt-500/10')}>
                    <span className="flex items-center gap-1.5 text-sm font-semibold text-ink">
                      <Zap className="size-3.5 text-warn" aria-hidden />
                      {q.title}
                    </span>
                    <span className="block truncate text-xs text-ink-3">{q.text}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          {c.status === 'bot' && <p className="mb-2 flex items-center gap-1.5 text-xs text-ink-3"><Bot className="size-3.5" aria-hidden />Ao responder, você assume a conversa e o robô para de responder.</p>}
          <div className="flex items-end gap-2">
            <label htmlFor="resposta" className="sr-only">
              Resposta para o cliente
            </label>
            <textarea
              id="resposta"
              ref={inputRef}
              value={text}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={onKeyDown}
              disabled={!canWrite || busy}
              rows={Math.min(6, Math.max(1, text.split('\n').length))}
              maxLength={4000}
              placeholder={quickReplies.length ? 'Escreva a resposta ou "/" para mensagens rápidas' : 'Escreva a resposta'}
              className={cn(field, 'max-h-40 resize-none py-2.5')}
            />
            <button type="submit" disabled={!canWrite || busy || !text.trim()} aria-label="Enviar resposta" className={cn(button.primary, 'size-11 shrink-0 p-0')}>
              {busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Send className="size-4" aria-hidden />}
            </button>
          </div>
          <p className="mt-1.5 text-[11px] text-ink-3">Enter envia · Shift + Enter pula linha{c.channel === 'whatsapp' ? ' · o cliente vê o seu primeiro nome no começo da mensagem' : ''}</p>
        </form>
      )}

      {closing && (
        <CloseDialog
          suggestion={c.farewell}
          busy={busy}
          error={error}
          onCancel={() => setClosing(false)}
          onConfirm={async (farewell) => {
            if (await run(() => atendimentoApi.close(c.id, farewell || undefined))) setClosing(false);
          }}
        />
      )}
    </section>
  );
}

function CloseDialog({
  suggestion,
  busy,
  error,
  onCancel,
  onConfirm,
}: {
  suggestion: string;
  busy: boolean;
  error: string | null;
  onCancel: () => void;
  onConfirm: (farewell: string) => void;
}) {
  const [farewell, setFarewell] = useState(suggestion);
  const [send, setSend] = useState(true);
  return (
    <Modal title="Encerrar conversa" onClose={onCancel}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          onConfirm(send ? farewell.trim() : '');
        }}
        className="space-y-4"
      >
        <label className="flex cursor-pointer items-center gap-2 text-sm font-semibold text-ink">
          <input type="checkbox" checked={send} onChange={(e) => setSend(e.target.checked)} className="size-4 accent-cobalt-500" />
          Enviar uma despedida ao cliente
        </label>
        {send && (
          <div className="space-y-1.5">
            <label htmlFor="despedida" className={label}>
              Mensagem
            </label>
            <textarea id="despedida" value={farewell} onChange={(e) => setFarewell(e.target.value)} rows={3} maxLength={1000} className={cn(field, 'resize-y')} />
            <p className="text-xs text-ink-3">O texto padrão muda em Chatbot → Mensagens → Despedida do atendente.</p>
          </div>
        )}
        <p className="text-sm text-ink-2">Se o cliente escrever de novo, começa uma conversa nova com o robô.</p>
        {error && (
          <p role="alert" className={alertError}>
            {error}
          </p>
        )}
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onCancel} className={button.ghost}>
            Voltar
          </button>
          <button type="submit" disabled={busy || (send && !farewell.trim())} className={button.primary}>
            {busy && <Loader2 className="size-4 animate-spin" aria-hidden />}
            Encerrar conversa
          </button>
        </div>
      </form>
    </Modal>
  );
}
