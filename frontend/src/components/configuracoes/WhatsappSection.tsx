'use client';

import { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, Loader2, PlugZap, QrCode, ServerOff, Unplug } from 'lucide-react';
import { cn } from '@/lib/cn';
import { settingsApi, type WhatsappStatus } from '@/lib/settings-api';
import { alertError, button } from '@/lib/ui';

const STEPS = ['Abra o WhatsApp no celular da empresa.', 'Toque em Mais opções (ou Configurações) e em Dispositivos conectados.', 'Toque em Conectar dispositivo e aponte a câmera para o código.'];

/** Liga o número de WhatsApp da empresa ao Chatflow pelo QR Code. */
export function WhatsappSection() {
  const [status, setStatus] = useState<WhatsappStatus | null>(null);
  const [qrcode, setQrcode] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(
    (signal?: AbortSignal) =>
      settingsApi
        .whatsapp(signal)
        .then(setStatus)
        .catch((err) => {
          if (!signal?.aborted) setError(err instanceof Error ? err.message : 'Erro ao consultar o WhatsApp');
        }),
    [],
  );

  const connected = status?.state === 'open';

  // Com o QR Code na tela, confere a cada 3 s se o celular já leu; sem ele, a cada 20 s.
  useEffect(() => {
    const controller = new AbortController();
    void refresh(controller.signal);
    const timer = setInterval(() => void refresh(controller.signal), qrcode ? 3_000 : 20_000);
    return () => {
      controller.abort();
      clearInterval(timer);
    };
  }, [refresh, qrcode]);

  useEffect(() => {
    if (connected) setQrcode(null);
  }, [connected]);

  // O código do WhatsApp vence em cerca de um minuto: some da tela para ninguém ler um código velho.
  useEffect(() => {
    if (!qrcode) return;
    const timer = setTimeout(() => setQrcode(null), 55_000);
    return () => clearTimeout(timer);
  }, [qrcode]);

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError(null);
    try {
      await action();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível concluir');
    } finally {
      setBusy(false);
    }
  }

  const generate = () =>
    run(async () => {
      const r = await settingsApi.qrcode();
      if (r.qrcode) setQrcode(r.qrcode.startsWith('data:') ? r.qrcode : `data:image/png;base64,${r.qrcode}`);
      else await refresh();
    });

  const disconnect = () => {
    if (!window.confirm('Desconectar o número? O robô para de responder no WhatsApp até você ler um novo QR Code.')) return;
    void run(async () => {
      await settingsApi.disconnect();
      setQrcode(null);
      await refresh();
    });
  };

  return (
    <section className="card p-5 sm:p-6" aria-labelledby="whatsapp-titulo">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="whatsapp-titulo" className="text-lg font-bold tracking-tight text-ink">
          WhatsApp
        </h2>
        {status && <StateBadge status={status} />}
      </div>

      {error && (
        <p role="alert" className={`${alertError} mt-4`}>
          {error}
        </p>
      )}

      {status === null ? (
        <div className="grid h-24 place-items-center" role="status" aria-label="Carregando">
          <Loader2 className="size-6 animate-spin text-cobalt-400" aria-hidden />
        </div>
      ) : !status.configured ? (
        <p className="mt-3 max-w-2xl text-sm text-ink-2">
          O servidor do WhatsApp (Evolution) ainda não foi ligado a este sistema. Enquanto isso, o chatbot funciona só no simulador.
        </p>
      ) : status.state === 'indisponivel' ? (
        <p className="mt-3 max-w-2xl text-sm text-ink-2">
          O servidor do WhatsApp não respondeu. Neste computador, abra o Docker Desktop e espere um minuto; esta tela se atualiza sozinha.
        </p>
      ) : connected ? (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
          <p className="max-w-xl text-sm text-ink-2">O número está ligado. As mensagens que chegarem nele são atendidas pelo chatbot e viram pedidos.</p>
          <button type="button" disabled={busy} onClick={disconnect} className={cn(button.outline, 'hover:border-bad/50 hover:text-bad')}>
            <Unplug className="size-4" aria-hidden />
            Desconectar número
          </button>
        </div>
      ) : (
        <div className="mt-4 grid gap-6 md:grid-cols-[auto_minmax(0,1fr)] md:items-center">
          <div className="grid size-64 place-items-center rounded-2xl bg-white p-3">
            {qrcode ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={qrcode} alt="QR Code para conectar o WhatsApp" className="size-full" />
            ) : (
              <QrCode className="size-20 text-slate-300" aria-hidden />
            )}
          </div>
          <div>
            <ol className="space-y-2.5">
              {STEPS.map((step, i) => (
                <li key={step} className="flex gap-3 text-sm text-ink-2">
                  <span className="tabular grid size-6 shrink-0 place-items-center rounded-full bg-raised text-xs font-bold text-ink">{i + 1}</span>
                  {step}
                </li>
              ))}
            </ol>
            <button type="button" disabled={busy} onClick={generate} className={`${button.primary} mt-5`}>
              {busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <QrCode className="size-4" aria-hidden />}
              {qrcode ? 'Gerar outro código' : 'Gerar QR Code'}
            </button>
            {qrcode && <p className="mt-3 text-xs text-ink-3">O código vale por cerca de um minuto. Assim que o celular ler, esta tela muda sozinha.</p>}
            <p className="mt-4 max-w-md border-t border-line pt-4 text-xs leading-relaxed text-ink-3">
              Use um número só da empresa: o robô responde toda conversa individual que chegar nele (grupos ficam de fora). Esta conexão não é a oficial do WhatsApp e o número pode ser
              bloqueado por ele; evite disparos em massa.
            </p>
          </div>
        </div>
      )}
    </section>
  );
}

function StateBadge({ status }: { status: WhatsappStatus }) {
  const view = !status.configured
    ? { icon: ServerOff, text: 'Não configurado', tone: 'bg-ink-3/12 text-ink-2 ring-ink-3/25' }
    : status.state === 'open'
      ? { icon: CheckCircle2, text: 'Conectado', tone: 'bg-good/12 text-good ring-good/25' }
      : status.state === 'connecting'
        ? { icon: PlugZap, text: 'Aguardando leitura', tone: 'bg-warn/12 text-warn ring-warn/25' }
        : status.state === 'indisponivel'
          ? { icon: ServerOff, text: 'Servidor fora do ar', tone: 'bg-bad/12 text-bad ring-bad/25' }
          : { icon: Unplug, text: 'Desconectado', tone: 'bg-bad/12 text-bad ring-bad/25' };
  const Icon = view.icon;
  return (
    <span role="status" className={cn('inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ring-1', view.tone)}>
      <Icon className="size-3.5" aria-hidden />
      {view.text}
    </span>
  );
}
