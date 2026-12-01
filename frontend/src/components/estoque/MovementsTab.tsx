'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { History, Loader2 } from 'lucide-react';
import { cn } from '@/lib/cn';
import { estoqueApi, formatQty, type Movement } from '@/lib/estoque-api';
import { alertError } from '@/lib/ui';

const KIND: Record<Movement['kind'], { label: string; tone: string }> = {
  entrada: { label: 'Entrada', tone: 'bg-good/12 text-good ring-good/25' },
  saida: { label: 'Usado em pedido', tone: 'bg-info/12 text-info ring-info/25' },
  estorno: { label: 'Devolvido', tone: 'bg-cobalt-500/12 text-cobalt-300 ring-cobalt-400/25' },
  ajuste: { label: 'Ajuste', tone: 'bg-warn/12 text-warn ring-warn/25' },
};

/** Tudo o que entrou e saiu do estoque, do mais recente para o mais antigo. */
export function MovementsTab() {
  const [items, setItems] = useState<Movement[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    estoqueApi.movements().then(setItems).catch((err) => setError(err instanceof Error ? err.message : 'Erro ao carregar'));
  }, []);

  return (
    <section className="card p-4 sm:p-5">
      {error && (
        <p role="alert" className={alertError}>
          {error}
        </p>
      )}
      {items === null ? (
        <div className="grid h-40 place-items-center" role="status" aria-label="Carregando">
          <Loader2 className="size-6 animate-spin text-cobalt-400" aria-hidden />
        </div>
      ) : items.length === 0 ? (
        <div className="grid place-items-center px-4 py-14 text-center">
          <History className="size-7 text-ink-3" aria-hidden />
          <p className="mt-3 text-sm text-ink-2">Nenhuma movimentação ainda.</p>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-left text-sm">
            <thead>
              <tr className="text-xs text-ink-3">
                <th scope="col" className="px-3 py-2 font-medium">Quando</th>
                <th scope="col" className="px-3 py-2 font-medium">Material</th>
                <th scope="col" className="px-3 py-2 font-medium">Movimento</th>
                <th scope="col" className="px-3 py-2 text-right font-medium">Quantidade</th>
                <th scope="col" className="px-3 py-2 text-right font-medium">Saldo</th>
                <th scope="col" className="px-3 py-2 font-medium">Detalhe</th>
              </tr>
            </thead>
            <tbody>
              {items.map((m) => (
                <tr key={m.id} className="border-t border-line/70">
                  <td className="whitespace-nowrap px-3 py-3 text-ink-2">{new Date(m.createdAt).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}</td>
                  <td className="px-3 py-3 font-medium text-ink">{m.material}</td>
                  <td className="px-3 py-3">
                    <span className={cn('inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ring-1', KIND[m.kind].tone)}>{KIND[m.kind].label}</span>
                  </td>
                  <td className={cn('tabular whitespace-nowrap px-3 py-3 text-right font-semibold', m.quantity >= 0 ? 'text-good' : 'text-ink')}>
                    {m.quantity > 0 ? '+' : ''}
                    {formatQty(m.quantity)} {m.unit}
                  </td>
                  <td className="tabular whitespace-nowrap px-3 py-3 text-right text-ink-2">
                    {formatQty(m.balance)} {m.unit}
                  </td>
                  <td className="px-3 py-3 text-xs text-ink-3">
                    {m.protocol && (
                      <Link href={`/pedidos?q=${m.protocol}`} className="font-semibold text-cobalt-300 hover:underline">
                        {m.protocol}
                      </Link>
                    )}
                    {m.protocol && (m.note || m.userName) && ' · '}
                    {[m.note, m.userName].filter(Boolean).join(' · ')}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
