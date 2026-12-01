'use client';

import Link from 'next/link';
import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { Bot, ImagePlus, Loader2, RotateCcw, Send, Trash2, UserRound } from 'lucide-react';
import { ChatflowMark } from '@/components/brand/ChatflowLogo';
import { simulatorApi, type ChatMessage, type Conversation } from '@/lib/chat-api';
import { cn } from '@/lib/cn';
import { alertError, button, field } from '@/lib/ui';
import { ChatBubble } from './ChatBubble';

const MAX_PHOTO_BYTES = 5 * 1024 * 1024;

const STEPS = [
  'O cliente manda qualquer mensagem e recebe o menu dos tipos de serviço.',
  'Escolhe o tipo pelo número ou pelo nome.',
  'Descreve o defeito.',
  'Informa o local.',
  'Envia uma foto ou responde "pular".',
  'Confere o resumo e confirma. O pedido nasce com um protocolo.',
];

function readAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Não foi possível ler a foto'));
    reader.readAsDataURL(file);
  });
}

/** Testa o chatbot dentro do painel, como se fosse o cliente no WhatsApp. */
export function SimulatorView() {
  const [conversation, setConversation] = useState<Conversation | null>(null);
  const [name, setName] = useState('');
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const listRef = useRef<HTMLOListElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  // A resposta de um atendente (tela Conversas) aparece aqui sozinha, como chegaria no celular do cliente.
  const conversationId = conversation?.id;
  useEffect(() => {
    if (!conversationId) return;
    const timer = setInterval(() => {
      simulatorApi
        .get(conversationId)
        .then((fresh) => setConversation((current) => (current?.id === fresh.id && fresh.messages.length !== current.messages.length ? fresh : current)))
        .catch(() => undefined);
    }, 3_000);
    return () => clearInterval(timer);
  }, [conversationId]);

  const messageCount = conversation?.messages.length ?? 0;
  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: 'smooth' });
  }, [messageCount]);

  async function guard(action: () => Promise<void>) {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await action();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Algo deu errado');
    } finally {
      setBusy(false);
    }
  }

  const start = (e: FormEvent) => {
    e.preventDefault();
    void guard(async () => setConversation(await simulatorApi.start(name)));
  };

  const send = (input: { text?: string; image?: string }) =>
    guard(async () => {
      if (!conversation) return;
      const result = await simulatorApi.send(conversation.id, input);
      // Recarrega para trazer também o protocolo do pedido, quando ele acabou de nascer.
      const fresh = await simulatorApi.get(conversation.id).catch(() => null);
      setConversation(fresh ?? { ...conversation, status: result.status, messages: [...conversation.messages, ...result.messages] });
      setText('');
      inputRef.current?.focus();
    });

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (text.trim()) void send({ text });
  };

  async function pickPhoto(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > MAX_PHOTO_BYTES) return setError('A foto é grande demais (máximo de 5 MB).');
    void send({ text: text.trim() || undefined, image: await readAsDataUrl(file) });
  }

  const clear = () => {
    if (!window.confirm('Apagar todas as conversas do simulador e os pedidos marcados como "Teste"?')) return;
    void guard(async () => {
      const r = await simulatorApi.clear();
      setConversation(null);
      setNotice(r.requests === 0 ? 'Testes apagados.' : r.requests === 1 ? 'Testes apagados (1 pedido de teste).' : `Testes apagados (${r.requests} pedidos de teste).`);
    });
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-bold tracking-tight text-ink">Converse como se fosse o cliente</h2>
        <div className="flex flex-wrap gap-2">
          {conversation && (
            <button type="button" disabled={busy} onClick={() => setConversation(null)} className={button.outline}>
              <RotateCcw className="size-4" aria-hidden />
              Nova conversa
            </button>
          )}
          <button type="button" disabled={busy} onClick={clear} className={cn(button.ghost, 'hover:bg-bad/10 hover:text-bad')}>
            <Trash2 className="size-4" aria-hidden />
            Apagar testes
          </button>
        </div>
      </div>

      {notice && (
        <p role="status" className="rounded-xl bg-good/10 px-4 py-3 text-sm font-medium text-good ring-1 ring-good/25">
          {notice}
        </p>
      )}

      <div className="grid gap-4 lg:grid-cols-[minmax(0,26rem)_minmax(0,1fr)]">
        {/* Telefone */}
        <section className="card flex h-[min(42rem,calc(100dvh-11rem))] min-h-[28rem] flex-col overflow-hidden" aria-label="Conversa de teste">
          <header className="flex items-center gap-3 border-b border-line bg-raised/50 px-4 py-3">
            <ChatflowMark className="size-9 shrink-0" />
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-ink">Chatbot de pedidos</p>
              <p className="truncate text-xs text-ink-3">
                {conversation ? (conversation.status === 'bot' ? `Conversando com ${conversation.contact.name}` : conversation.status === 'humano' ? 'Com a equipe (o robô parou de responder)' : 'Conversa encerrada') : 'Simulador: nada é enviado pelo WhatsApp'}
              </p>
            </div>
          </header>

          {!conversation ? (
            <form onSubmit={start} className="m-auto w-full max-w-xs space-y-4 p-6 text-center">
              <span className="mx-auto grid size-14 place-items-center rounded-2xl bg-cobalt-500/15 text-cobalt-300 ring-1 ring-cobalt-400/25">
                <UserRound className="size-6" aria-hidden />
              </span>
              <div>
                <label htmlFor="nome-teste" className="block font-semibold text-ink">
                  Nome do cliente de teste
                </label>
                <p className="mt-1 text-xs text-ink-3">No WhatsApp, o nome vem do próprio contato.</p>
              </div>
              <input id="nome-teste" className={field} value={name} onChange={(e) => setName(e.target.value)} maxLength={80} placeholder="Ex.: Maria Souza" autoComplete="off" />
              <button type="submit" disabled={busy || name.trim().length < 2} className={`${button.primary} w-full`}>
                {busy && <Loader2 className="size-4 animate-spin" aria-hidden />}
                Começar conversa
              </button>
            </form>
          ) : (
            <>
              <ol ref={listRef} aria-live="polite" className="flex-1 space-y-2.5 overflow-y-auto bg-canvas/40 p-4">
                {conversation.messages.length === 0 && <li className="pt-10 text-center text-sm text-ink-3">Mande um &quot;oi&quot; para começar.</li>}
                {conversation.messages.map((m: ChatMessage) => (
                  <ChatBubble key={m.id} message={m} />
                ))}
              </ol>
              <form onSubmit={submit} className="flex items-center gap-2 border-t border-line p-3">
                <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" onChange={pickPhoto} className="sr-only" tabIndex={-1} aria-hidden />
                <button type="button" disabled={busy} onClick={() => fileRef.current?.click()} aria-label="Enviar foto" title="Enviar foto" className={button.icon}>
                  <ImagePlus className="size-5" aria-hidden />
                </button>
                <label htmlFor="mensagem-teste" className="sr-only">
                  Mensagem como cliente
                </label>
                <input
                  id="mensagem-teste"
                  ref={inputRef}
                  className={cn(field, 'py-2.5')}
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  maxLength={4000}
                  placeholder="Escreva como se fosse o cliente"
                  autoComplete="off"
                  autoFocus
                />
                <button type="submit" disabled={busy || !text.trim()} aria-label="Enviar mensagem" className={cn(button.primary, 'size-11 shrink-0 p-0')}>
                  {busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Send className="size-4" aria-hidden />}
                </button>
              </form>
            </>
          )}
        </section>

        {/* Explicação e resultado */}
        <div className="space-y-4">
          {error && (
            <p role="alert" className={alertError}>
              {error}
            </p>
          )}

          {conversation && conversation.requests.length > 0 && (
            <section className="card p-5 sm:p-6" aria-labelledby="pedidos-criados">
              <h2 id="pedidos-criados" className="font-semibold text-ink">
                Pedidos criados nesta conversa
              </h2>
              <ul className="mt-3 flex flex-wrap gap-2">
                {conversation.requests.map((r) => (
                  <li key={r.id}>
                    <Link href={`/pedidos?q=${r.protocol}`} className={button.outline}>
                      {r.protocol}
                    </Link>
                  </li>
                ))}
              </ul>
              <p className="mt-3 text-sm text-ink-2">Eles aparecem na tela de Pedidos com o selo &quot;Teste&quot;.</p>
            </section>
          )}

          <section className="card p-5 sm:p-6" aria-labelledby="roteiro-titulo">
            <div className="flex items-center gap-3">
              <span className="grid size-10 place-items-center rounded-xl bg-cobalt-500/15 text-cobalt-300">
                <Bot className="size-5" aria-hidden />
              </span>
              <h2 id="roteiro-titulo" className="font-semibold text-ink">
                Como o robô conduz a conversa
              </h2>
            </div>
            <ol className="mt-4 space-y-3">
              {STEPS.map((step, i) => (
                <li key={step} className="flex gap-3 text-sm text-ink-2">
                  <span className="tabular grid size-6 shrink-0 place-items-center rounded-full bg-raised text-xs font-bold text-ink">{i + 1}</span>
                  {step}
                </li>
              ))}
            </ol>
            <p className="mt-4 border-t border-line pt-4 text-sm text-ink-2">
              A qualquer momento o cliente pode escrever <strong className="text-ink">cancelar</strong> para desistir ou <strong className="text-ink">atendente</strong> para falar com uma
              pessoa. Os tipos do menu são os ativos em Configurações, e os textos são os da aba Mensagens.
            </p>
          </section>
        </div>
      </div>
    </div>
  );
}
