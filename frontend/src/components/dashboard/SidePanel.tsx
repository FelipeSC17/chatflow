import { sampleByType, sampleChannel, sampleSla } from '@/lib/sample-data';

// Do mais forte ao mais suave: a ordem dos tipos (maior → menor) decide o tom.
const SHADES = ['#5f8bff', '#2f6bff', '#1843b5', '#45c6f5', '#8593ad'];

const R = 54;
const CIRC = 2 * Math.PI * R;

/** Coluna da direita: participação de cada tipo, canal de entrada e prazos. */
export function SidePanel() {
  const total = sampleByType.reduce((sum, t) => sum + t.total, 0);
  let offset = 0;
  const arcs = sampleByType.map((t, i) => {
    const length = (t.total / total) * CIRC;
    const arc = { ...t, color: SHADES[i % SHADES.length]!, length, offset };
    offset += length;
    return arc;
  });
  const channelTotal = sampleChannel.whatsapp + sampleChannel.manual;
  const whatsappPct = Math.round((sampleChannel.whatsapp / channelTotal) * 100);

  return (
    <aside className="panel flex flex-col gap-6 p-5 sm:p-6" aria-label="Resumo">
      <section aria-labelledby="participacao-titulo">
        <h2 id="participacao-titulo" className="font-semibold text-ink">
          Participação por tipo
        </h2>
        <div className="mt-4 flex items-center gap-5 xl:flex-col 2xl:flex-row">
          <svg viewBox="0 0 140 140" className="size-36 shrink-0 -rotate-90" role="img" aria-label="Gráfico de rosca com a participação de cada tipo de pedido">
            {arcs.map((a) => (
              <circle
                key={a.tipo}
                cx="70"
                cy="70"
                r={R}
                fill="none"
                stroke={a.color}
                strokeWidth="18"
                strokeDasharray={`${Math.max(0, a.length - 3)} ${CIRC}`}
                strokeDashoffset={-a.offset}
              />
            ))}
            <text x="70" y="70" textAnchor="middle" dominantBaseline="central" transform="rotate(90 70 70)" className="fill-ink text-[26px] font-extrabold">
              {total}
            </text>
          </svg>
          <ul className="w-full min-w-0 space-y-2 text-sm">
            {arcs.map((a) => (
              <li key={a.tipo} className="flex items-center gap-2">
                <span className="size-2.5 shrink-0 rounded-sm" style={{ backgroundColor: a.color }} aria-hidden />
                <span className="min-w-0 flex-1 truncate text-ink-2">{a.tipo}</span>
                <span className="tabular font-semibold text-ink">{Math.round((a.total / total) * 100)}%</span>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="border-t border-line pt-5" aria-labelledby="prazos-titulo">
        <h2 id="prazos-titulo" className="font-semibold text-ink">
          Prazos
        </h2>
        <dl className="mt-3 space-y-2.5 text-sm">
          <div className="flex justify-between gap-3">
            <dt className="text-ink-2">Tempo médio de solução</dt>
            <dd className="tabular font-semibold text-ink">{sampleSla.tempoMedio}</dd>
          </div>
          <div className="flex justify-between gap-3">
            <dt className="text-ink-2">Primeira resposta</dt>
            <dd className="tabular font-semibold text-ink">{sampleSla.primeiraResposta}</dd>
          </div>
        </dl>
      </section>

      <section className="space-y-5 border-t border-line pt-5">
        <Meter label="Resolvidos no prazo" value={sampleSla.noPrazo} tone="bg-good" />
        <Meter label="Vindos pelo WhatsApp" value={whatsappPct} tone="bg-cobalt-400" />
      </section>
    </aside>
  );
}

function Meter({ label, value, tone }: { label: string; value: number; tone: string }) {
  return (
    <div>
      <p className="text-sm text-ink-2">{label}</p>
      <p className="tabular mt-0.5 text-3xl font-extrabold tracking-tight text-ink">{value}%</p>
      <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-raised" role="meter" aria-label={label} aria-valuenow={value} aria-valuemin={0} aria-valuemax={100}>
        <div className={`h-full rounded-full ${tone}`} style={{ width: `${value}%` }} />
      </div>
    </div>
  );
}
