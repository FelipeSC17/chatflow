'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { AlertTriangle, CheckCircle2, ClipboardCopy, ExternalLink, Loader2, RefreshCw, Send, Sheet, Unplug } from 'lucide-react';
import { cn } from '@/lib/cn';
import { planilhaApi, type GoogleSheetStatus } from '@/lib/planilha-api';
import { alertError, button, field } from '@/lib/ui';

const when = (iso: string) => new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });

/** Liga uma Planilha Google que recebe cada pedido sozinha, já separada por tipo. */
export function GoogleSheetSection() {
  const [status, setStatus] = useState<GoogleSheetStatus | null>(null);
  const [script, setScript] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [url, setUrl] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const refresh = useCallback(
    (signal?: AbortSignal) =>
      planilhaApi
        .googleStatus(signal)
        .then(setStatus)
        .catch((err) => {
          if (!signal?.aborted) setError(err instanceof Error ? err.message : 'Erro ao carregar');
        }),
    [],
  );

  useEffect(() => {
    const controller = new AbortController();
    void refresh(controller.signal);
    const timer = setInterval(() => void refresh(controller.signal), 15_000);
    return () => {
      controller.abort();
      clearInterval(timer);
    };
  }, [refresh]);

  async function run(action: () => Promise<string | void>) {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const message = await action();
      if (message) setNotice(message);
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível concluir');
      await refresh();
    } finally {
      setBusy(false);
    }
  }

  const showScript = () =>
    run(async () => {
      setScript(await planilhaApi.googleScript());
    });

  async function copy() {
    if (!script) return;
    await navigator.clipboard.writeText(script);
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  }

  const connect = (e: FormEvent) => {
    e.preventDefault();
    void run(async () => {
      const r = await planilhaApi.googleConnect(url);
      setUrl('');
      setScript(null);
      return r.spreadsheet ? `Planilha "${r.spreadsheet}" ligada. Os pedidos começam a chegar em alguns segundos.` : 'Planilha ligada.';
    });
  };

  const disconnect = () => {
    if (!window.confirm('Desligar a Planilha Google? O que já está nela continua lá, mas os pedidos novos param de chegar.')) return;
    void run(async () => {
      await planilhaApi.googleDisconnect();
      return 'Planilha desligada.';
    });
  };

  return (
    <section className="card p-5 sm:p-6" aria-labelledby="planilha-google-titulo">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="planilha-google-titulo" className="text-lg font-bold tracking-tight text-ink">
          Planilha Google
        </h2>
        {status &&
          (status.configured ? (
            status.lastError ? (
              <Badge tone="bg-bad/12 text-bad ring-bad/25" icon={AlertTriangle} text="Com erro" />
            ) : (
              <Badge tone="bg-good/12 text-good ring-good/25" icon={CheckCircle2} text="Ligada" />
            )
          ) : (
            <Badge tone="bg-ink-3/12 text-ink-2 ring-ink-3/25" icon={Sheet} text="Não ligada" />
          ))}
      </div>
      <p className="mt-1 max-w-2xl text-sm text-ink-2">
        Cada pedido novo ou alterado entra sozinho numa Planilha Google: uma aba com todos e uma aba por tipo de serviço. A planejadora abre no celular ou no computador, sem precisar baixar nada.
      </p>

      {error && (
        <p role="alert" className={`${alertError} mt-4`}>
          {error}
        </p>
      )}
      {notice && (
        <p role="status" className="mt-4 rounded-xl bg-good/10 px-4 py-3 text-sm font-medium text-good ring-1 ring-good/25">
          {notice}
        </p>
      )}

      {status === null ? (
        <div className="grid h-24 place-items-center" role="status" aria-label="Carregando">
          <Loader2 className="size-6 animate-spin text-cobalt-400" aria-hidden />
        </div>
      ) : status.configured ? (
        <div className="mt-4 space-y-4">
          <dl className="grid gap-3 text-sm sm:grid-cols-3">
            <Info label="Último envio" value={status.lastSyncAt ? when(status.lastSyncAt) : 'Ainda não enviou'} />
            <Info label="Na fila para enviar" value={status.pending === 0 ? 'Nada' : status.pending === 1 ? '1 pedido' : `${status.pending} pedidos`} />
            <Info label="Situação" value={status.lastError ? 'Tentando de novo a cada minuto' : 'Tudo em dia'} />
          </dl>
          {status.lastError && <p className="rounded-xl bg-bad/8 px-4 py-3 text-sm text-bad ring-1 ring-bad/20">{status.lastError}</p>}
          <div className="flex flex-wrap gap-2">
            <button type="button" disabled={busy} onClick={() => run(async () => `Teste enviado: a planilha "${(await planilhaApi.googleTest()).spreadsheet ?? ''}" respondeu.`)} className={button.outline}>
              <Send className="size-4" aria-hidden />
              Enviar teste
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => run(async () => (await planilhaApi.googleResend(), 'Todos os pedidos foram colocados na fila de novo.'))}
              className={button.outline}
            >
              <RefreshCw className="size-4" aria-hidden />
              Enviar todos de novo
            </button>
            <button type="button" disabled={busy} onClick={disconnect} className={cn(button.ghost, 'hover:bg-bad/10 hover:text-bad')}>
              <Unplug className="size-4" aria-hidden />
              Desligar
            </button>
          </div>
        </div>
      ) : (
        <ol className="mt-5 space-y-5">
          <Step n={1} title="Crie a planilha">
            Com a conta Google da empresa, abra{' '}
            <a href="https://sheets.new" target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-semibold text-cobalt-300 hover:underline">
              sheets.new <ExternalLink className="size-3.5" aria-hidden />
            </a>{' '}
            e dê um nome a ela (ex.: Pedidos de manutenção).
          </Step>
          <Step n={2} title="Cole o código do Chatflow">
            Na planilha, clique em <strong className="text-ink">Extensões → Apps Script</strong>. Apague o que estiver escrito, cole o código abaixo e clique no disquete para salvar.
            <div className="mt-3">
              {script ? (
                <div className="space-y-2">
                  <label htmlFor="codigo-planilha" className="sr-only">
                    Código para colar no Apps Script
                  </label>
                  <textarea id="codigo-planilha" readOnly value={script} className={cn(field, 'h-40 resize-y font-mono text-xs')} onFocus={(e) => e.currentTarget.select()} />
                  <button type="button" onClick={copy} className={button.outline}>
                    {copied ? <CheckCircle2 className="size-4 text-good" aria-hidden /> : <ClipboardCopy className="size-4" aria-hidden />}
                    {copied ? 'Copiado' : 'Copiar código'}
                  </button>
                  <p className="text-xs text-ink-3">O código tem a senha da sua planilha. Não envie para ninguém.</p>
                </div>
              ) : (
                <button type="button" disabled={busy} onClick={showScript} className={button.outline}>
                  Mostrar o código
                </button>
              )}
            </div>
          </Step>
          <Step n={3} title="Publique como App da Web">
            Clique em <strong className="text-ink">Implantar → Nova implantação</strong>, escolha o tipo <strong className="text-ink">App da Web</strong>, deixe &quot;Executar como&quot; em{' '}
            <strong className="text-ink">Eu</strong> e &quot;Quem pode acessar&quot; em <strong className="text-ink">Qualquer pessoa</strong>. Clique em Implantar e autorize com a sua conta.
          </Step>
          <Step n={4} title="Cole o endereço aqui">
            Copie o <strong className="text-ink">URL do app da Web</strong> que aparece no final.
            <form onSubmit={connect} className="mt-3 flex max-w-2xl flex-wrap gap-2">
              <label htmlFor="url-planilha" className="sr-only">
                URL do app da Web
              </label>
              <input
                id="url-planilha"
                className={cn(field, 'min-w-64 flex-1')}
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                placeholder="https://script.google.com/macros/s/.../exec"
                autoComplete="off"
                spellCheck={false}
              />
              <button type="submit" disabled={busy || !url.trim()} className={button.primary}>
                {busy && <Loader2 className="size-4 animate-spin" aria-hidden />}
                Ligar e testar
              </button>
            </form>
          </Step>
        </ol>
      )}
    </section>
  );
}

function Step({ n, title, children }: { n: number; title: string; children: React.ReactNode }) {
  return (
    <li className="flex gap-3">
      <span className="tabular grid size-7 shrink-0 place-items-center rounded-full bg-cobalt-500/15 text-sm font-bold text-cobalt-300 ring-1 ring-cobalt-400/25">{n}</span>
      <div className="min-w-0 pt-0.5 text-sm leading-relaxed text-ink-2">
        <p className="font-semibold text-ink">{title}</p>
        {children}
      </div>
    </li>
  );
}

function Info({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl bg-raised/60 px-4 py-3 ring-1 ring-line">
      <dt className="text-xs text-ink-3">{label}</dt>
      <dd className="mt-0.5 font-semibold text-ink">{value}</dd>
    </div>
  );
}

function Badge({ tone, icon: Icon, text }: { tone: string; icon: typeof Sheet; text: string }) {
  return (
    <span role="status" className={cn('inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ring-1', tone)}>
      <Icon className="size-3.5" aria-hidden />
      {text}
    </span>
  );
}
