'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, Camera, Loader2, RotateCcw, Save, Undo2 } from 'lucide-react';
import { chatbotApi, MAX_MESSAGE_LENGTH, renderText, validateText, type BotMessage, type BotMessagesConfig } from '@/lib/chatbot-api';
import { cn } from '@/lib/cn';
import { pedidosApi } from '@/lib/pedidos-api';
import { alertError, button, chip, field } from '@/lib/ui';

const GROUPS: { id: BotMessage['group']; title: string; text: string }[] = [
  { id: 'inicio', title: 'Início da conversa', text: 'O primeiro contato e a escolha do tipo de serviço.' },
  { id: 'coleta', title: 'Defeito e local', text: 'O que o robô pergunta para entender o problema.' },
  { id: 'foto', title: 'Foto', text: 'O pedido da foto do problema.' },
  { id: 'resumo', title: 'Resumo e confirmação', text: 'A conferência dos dados e o protocolo.' },
  { id: 'avisos', title: 'Avisos', text: 'Situações fora do roteiro.' },
];

/** Mensagens que mostram a lista de tipos logo depois do texto. */
const WITH_MENU = new Set(['saudacao', 'opcao_invalida', 'corrigir']);

/** Editor das mensagens do robô: cada texto com pré-visualização como no WhatsApp. */
export function MessagesEditor() {
  const [config, setConfig] = useState<BotMessagesConfig | null>(null);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [askPhoto, setAskPhoto] = useState(true);
  const [typeNames, setTypeNames] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const load = () =>
    chatbotApi
      .messages()
      .then((c) => {
        setConfig(c);
        setDrafts(Object.fromEntries(c.messages.map((m) => [m.key, m.text])));
        setAskPhoto(c.askPhoto);
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Erro ao carregar as mensagens'));

  useEffect(() => {
    void load();
    pedidosApi
      .types()
      .then((types) => setTypeNames(types.filter((t) => t.active).map((t) => t.name)))
      .catch(() => undefined);
  }, []);

  const changed = useMemo(() => (config ? config.messages.filter((m) => drafts[m.key] !== m.text).map((m) => m.key) : []), [config, drafts]);
  const photoChanged = config !== null && askPhoto !== config.askPhoto;
  const dirty = changed.length > 0 || photoChanged;
  const problems = useMemo(
    () => (config ? Object.fromEntries(config.messages.map((m) => [m.key, validateText(m, drafts[m.key] ?? '')]).filter(([, p]) => p)) : {}),
    [config, drafts],
  ) as Record<string, string>;
  const hasProblems = Object.keys(problems).length > 0;

  // Avisa antes de sair da página com alterações não salvas.
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  async function save() {
    if (!config) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await chatbotApi.save({ texts: Object.fromEntries(changed.map((k) => [k, drafts[k]!])), askPhoto: photoChanged ? askPhoto : undefined });
      await load();
      setNotice('Mensagens salvas. Valem a partir da próxima mensagem que o robô enviar.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível salvar');
    } finally {
      setBusy(false);
    }
  }

  function discard() {
    if (!config) return;
    setDrafts(Object.fromEntries(config.messages.map((m) => [m.key, m.text])));
    setAskPhoto(config.askPhoto);
    setError(null);
  }

  if (!config) {
    return error ? (
      <p role="alert" className={alertError}>
        {error}
      </p>
    ) : (
      <div className="grid h-60 place-items-center" role="status" aria-label="Carregando">
        <Loader2 className="size-6 animate-spin text-cobalt-400" aria-hidden />
      </div>
    );
  }

  const sample: Record<string, string> = {
    nome: 'Maria',
    empresa: config.companyName,
    tipo: typeNames[0] ?? 'Hidráulica',
    defeito: 'Torneira da copa vazando sem parar',
    local: 'Bloco B, copa do 1º andar',
    foto: 'enviada',
    protocolo: 'PD-0042',
  };
  const menu = (typeNames.length ? typeNames : ['Civil', 'Elétrica', 'Hidráulica']).map((t, i) => `*${i + 1}* - ${t}`).join('\n');
  const preview = (m: BotMessage) => {
    const body = renderText(drafts[m.key] ?? '', sample);
    return WITH_MENU.has(m.key) ? [body, menu, renderText(drafts.menu_rodape ?? '', sample)].filter(Boolean).join('\n\n') : body;
  };

  return (
    <div className="space-y-4 pb-24">
      <section className="card flex flex-wrap items-center justify-between gap-4 p-5 sm:p-6">
        <div className="flex min-w-0 items-start gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-cobalt-500/15 text-cobalt-300">
            <Camera className="size-5" aria-hidden />
          </span>
          <div className="min-w-0">
            <p className="font-semibold text-ink">Pedir foto ao cliente</p>
            <p className="text-sm text-ink-2">{askPhoto ? 'Depois do local, o robô pede uma foto (o cliente pode pular).' : 'O robô não pede foto, mas guarda se o cliente mandar.'}</p>
          </div>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={askPhoto}
          aria-label="Pedir foto ao cliente"
          onClick={() => setAskPhoto((v) => !v)}
          className={cn('relative h-7 w-12 shrink-0 rounded-full transition', askPhoto ? 'bg-good' : 'bg-raised ring-1 ring-line')}
        >
          <span className={cn('absolute top-1 size-5 rounded-full bg-white transition-all', askPhoto ? 'left-6' : 'left-1')} aria-hidden />
        </button>
      </section>

      <nav aria-label="Grupos de mensagens" className="flex flex-wrap gap-2">
        {GROUPS.map((g) => (
          <a key={g.id} href={`#grupo-${g.id}`} className={cn(button.outline, 'px-3 py-2 text-xs')}>
            {g.title}
          </a>
        ))}
      </nav>

      {notice && (
        <p role="status" className="rounded-xl bg-good/10 px-4 py-3 text-sm font-medium text-good ring-1 ring-good/25">
          {notice}
        </p>
      )}

      {GROUPS.map((group) => (
        <section key={group.id} id={`grupo-${group.id}`} aria-labelledby={`titulo-${group.id}`} className="scroll-mt-4 space-y-3">
          <div className="px-1 pt-3">
            <h2 id={`titulo-${group.id}`} className="text-lg font-bold tracking-tight text-ink">
              {group.title}
            </h2>
            <p className="text-sm text-ink-3">{group.text}</p>
          </div>
          {config.messages
            .filter((m) => m.group === group.id)
            .map((m) => (
              <MessageCard
                key={m.key}
                message={m}
                value={drafts[m.key] ?? ''}
                problem={problems[m.key] ?? null}
                edited={drafts[m.key] !== m.text}
                dimmed={!askPhoto && m.key === 'pedir_foto'}
                variables={config.variables}
                preview={preview(m)}
                onChange={(text) => setDrafts((d) => ({ ...d, [m.key]: text }))}
              />
            ))}
        </section>
      ))}

      {/* Barra de salvar: aparece só com alterações. */}
      {dirty && (
        <div className="fixed inset-x-0 bottom-0 z-20 p-3 sm:p-4">
          <div className="mx-auto flex max-w-3xl flex-wrap items-center justify-between gap-3 rounded-2xl bg-raised/95 px-4 py-3 shadow-[0_20px_50px_-20px_rgb(0_0_0/0.9)] ring-1 ring-line backdrop-blur">
            <p className="text-sm text-ink" role="status">
              {hasProblems ? (
                <span className="flex items-center gap-2 text-bad">
                  <AlertTriangle className="size-4" aria-hidden />
                  Corrija as mensagens marcadas antes de salvar.
                </span>
              ) : (
                `${changed.length + (photoChanged ? 1 : 0) === 1 ? '1 alteração' : `${changed.length + (photoChanged ? 1 : 0)} alterações`} não salva${changed.length + (photoChanged ? 1 : 0) === 1 ? '' : 's'}`
              )}
            </p>
            {error && <p className="w-full text-sm text-bad">{error}</p>}
            <div className="flex gap-2">
              <button type="button" onClick={discard} disabled={busy} className={button.ghost}>
                <Undo2 className="size-4" aria-hidden />
                Descartar
              </button>
              <button type="button" onClick={save} disabled={busy || hasProblems} className={button.primary}>
                {busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Save className="size-4" aria-hidden />}
                Salvar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function MessageCard({
  message,
  value,
  problem,
  edited,
  dimmed,
  variables,
  preview,
  onChange,
}: {
  message: BotMessage;
  value: string;
  problem: string | null;
  edited: boolean;
  dimmed: boolean;
  variables: Record<string, string>;
  preview: string;
  onChange: (text: string) => void;
}) {
  const ref = useRef<HTMLTextAreaElement>(null);
  const id = `mensagem-${message.key}`;
  const isDefault = value === message.default;

  /** Coloca a variável onde está o cursor. */
  function insert(variable: string) {
    const el = ref.current;
    const token = `{${variable}}`;
    if (!el) return onChange(value + token);
    const start = el.selectionStart ?? value.length;
    const end = el.selectionEnd ?? value.length;
    onChange(value.slice(0, start) + token + value.slice(end));
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(start + token.length, start + token.length);
    });
  }

  return (
    <article className={cn('card grid gap-5 p-5 transition sm:p-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,22rem)]', dimmed && 'opacity-50')}>
      <div className="min-w-0 space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <label htmlFor={id} className="font-semibold text-ink">
            {message.label}
          </label>
          {!isDefault && <span className={cn(chip, 'bg-cobalt-500/15 text-cobalt-300')}>Personalizada</span>}
          {edited && <span className={cn(chip, 'bg-warn/12 text-warn')}>Não salva</span>}
          {dimmed && <span className={cn(chip, 'bg-raised text-ink-2')}>Pedir foto está desligado</span>}
        </div>
        <p className="text-sm text-ink-3">{message.when}</p>
        <textarea
          id={id}
          ref={ref}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          rows={Math.min(10, Math.max(3, value.split('\n').length + 1))}
          maxLength={MAX_MESSAGE_LENGTH + 50}
          aria-invalid={problem ? true : undefined}
          aria-describedby={problem ? `${id}-erro` : undefined}
          className={cn(field, 'resize-y leading-relaxed', problem && 'border-bad focus:border-bad focus:ring-bad/20')}
        />
        {problem && (
          <p id={`${id}-erro`} className="flex items-center gap-1.5 text-sm font-medium text-bad">
            <AlertTriangle className="size-4 shrink-0" aria-hidden />
            {problem}
          </p>
        )}
        <div className="flex flex-wrap items-center gap-2">
          {message.vars.length > 0 && <span className="text-xs text-ink-3">Inserir:</span>}
          {message.vars.map((v) => (
            <button
              key={v}
              type="button"
              onClick={() => insert(v)}
              title={variables[v]}
              className="rounded-lg bg-raised px-2 py-1 font-mono text-xs text-cobalt-200 ring-1 ring-line transition hover:ring-cobalt-400/60"
            >
              {`{${v}}`}
            </button>
          ))}
          {!isDefault && (
            <button type="button" onClick={() => onChange(message.default)} className={cn(button.ghost, 'ml-auto px-2 py-1 text-xs')}>
              <RotateCcw className="size-3.5" aria-hidden />
              Voltar ao padrão
            </button>
          )}
        </div>
      </div>

      <div className="min-w-0 rounded-2xl bg-canvas/70 p-4 ring-1 ring-line">
        <p className="mb-2 text-xs font-medium text-ink-3">Como o cliente vê</p>
        <div className="max-w-[95%] rounded-2xl rounded-bl-md bg-raised px-3.5 py-2.5 text-sm text-ink shadow-sm">
          <p className="whitespace-pre-wrap break-words leading-relaxed">
            <Rich text={preview || ' '} />
          </p>
        </div>
      </div>
    </article>
  );
}

/** *negrito* como no WhatsApp. */
function Rich({ text }: { text: string }) {
  return (
    <>
      {text.split(/(\*[^*\n]+\*)/g).map((part, i) =>
        part.length > 2 && part.startsWith('*') && part.endsWith('*') ? <strong key={i}>{part.slice(1, -1)}</strong> : <span key={i}>{part}</span>,
      )}
    </>
  );
}
