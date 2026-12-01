'use client';

import { useEffect, useRef, useState } from 'react';
import { atendimentoApi } from '@/lib/atendimento-api';

const REFRESH_MS = 15_000;

/** "Plim" curto quando chega um cliente novo esperando atendente (o navegador só toca depois do primeiro clique na página). */
function chime() {
  try {
    const ctx = new AudioContext();
    const gain = ctx.createGain();
    gain.connect(ctx.destination);
    gain.gain.setValueAtTime(0.0001, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.2, ctx.currentTime + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.6);
    for (const [freq, start] of [
      [880, 0],
      [1320, 0.12],
    ] as const) {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = freq;
      osc.connect(gain);
      osc.start(ctx.currentTime + start);
      osc.stop(ctx.currentTime + 0.6);
    }
    setTimeout(() => void ctx.close(), 1000);
  } catch {
    // Sem som disponível: o número na barra lateral já avisa.
  }
}

/**
 * Quantas conversas pedem atenção: clientes esperando alguém assumir + as minhas com o cliente esperando resposta.
 * O número também aparece no título da aba do navegador.
 */
export function useAttention(): number {
  const [total, setTotal] = useState(0);
  const lastWaiting = useRef<number | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    const load = () =>
      atendimentoApi
        .summary(controller.signal)
        .then((s) => {
          if (lastWaiting.current !== null && s.aguardando > lastWaiting.current) chime();
          lastWaiting.current = s.aguardando;
          setTotal(s.aguardando + s.minhasSemResposta);
        })
        .catch(() => undefined);
    void load();
    const timer = setInterval(load, REFRESH_MS);
    return () => {
      controller.abort();
      clearInterval(timer);
    };
  }, []);

  useEffect(() => {
    const base = document.title.replace(/^\(\d+\) /, '');
    document.title = total > 0 ? `(${total}) ${base}` : base;
  }, [total]);

  return total;
}
