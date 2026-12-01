import { sampleByType } from '@/lib/sample-data';

/** Pedidos por tipo de serviço: barras em cápsula, a maior em destaque. */
export function TypeBars() {
  const max = Math.max(...sampleByType.map((t) => t.total));

  return (
    <section className="card flex flex-col p-5 sm:p-6" aria-labelledby="tipos-titulo">
      <h2 id="tipos-titulo" className="font-semibold text-ink">
        Pedidos por tipo
      </h2>
      <ul className="mt-5 flex flex-1 items-stretch justify-between gap-2">
        {sampleByType.map(({ tipo, total }) => {
          const top = total === max;
          return (
            <li key={tipo} className="flex h-full min-w-0 flex-1 flex-col items-center gap-2">
              <span className="tabular text-xs font-bold text-ink">{total}</span>
              <span className="relative min-h-36 w-3.5 flex-1 overflow-hidden rounded-full bg-raised" aria-hidden>
                <span
                  className={`absolute inset-x-0 bottom-0 rounded-full ${top ? 'bg-cobalt-400' : 'bg-cobalt-700'}`}
                  style={{ height: `${Math.max(8, (total / max) * 100)}%` }}
                />
              </span>
              <span className="w-full truncate text-center text-[11px] font-medium text-ink-2">{tipo}</span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
