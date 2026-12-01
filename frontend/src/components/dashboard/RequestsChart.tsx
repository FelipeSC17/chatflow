import { sampleDaily } from '@/lib/sample-data';

const W = 640;
const H = 220;
const PAD = { top: 12, right: 8, bottom: 26, left: 30 };

/** Curva suave passando pelos pontos (Catmull-Rom convertido em Bézier). */
function smoothPath(points: [number, number][]) {
  return points
    .map(([x, y], i) => {
      if (i === 0) return `M${x},${y}`;
      const [px, py] = points[i - 1]!;
      const [ppx, ppy] = points[i - 2] ?? points[i - 1]!;
      const [nx, ny] = points[i + 1] ?? points[i]!;
      const c1x = px + (x - ppx) / 6;
      const c1y = py + (y - ppy) / 6;
      const c2x = x - (nx - px) / 6;
      const c2y = y - (ny - py) / 6;
      return `C${c1x.toFixed(1)},${c1y.toFixed(1)} ${c2x.toFixed(1)},${c2y.toFixed(1)} ${x},${y}`;
    })
    .join(' ');
}

/** Pedidos recebidos e concluídos por dia (últimos 14 dias). */
export function RequestsChart() {
  const { recebidos, concluidos } = sampleDaily;
  const max = Math.ceil(Math.max(...recebidos, ...concluidos) / 2) * 2;
  const innerW = W - PAD.left - PAD.right;
  const innerH = H - PAD.top - PAD.bottom;
  const toPoints = (values: number[]): [number, number][] =>
    values.map((v, i) => [Math.round(PAD.left + (i * innerW) / (values.length - 1)), Math.round(PAD.top + innerH - (v / max) * innerH)]);

  const recebidosPts = toPoints(recebidos);
  const concluidosPts = toPoints(concluidos);
  const linePath = smoothPath(recebidosPts);
  const areaPath = `${linePath} L${recebidosPts.at(-1)![0]},${PAD.top + innerH} L${recebidosPts[0]![0]},${PAD.top + innerH} Z`;
  const gridValues = [0, max / 2, max];

  return (
    <section className="card p-5 sm:p-6" aria-labelledby="grafico-pedidos">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="grafico-pedidos" className="font-semibold text-ink">
          Pedidos por dia
        </h2>
        <ul className="flex items-center gap-4 text-xs font-medium text-ink-2">
          <li className="flex items-center gap-2">
            <span className="h-1 w-6 rounded-full bg-cobalt-400" aria-hidden />
            Recebidos
          </li>
          <li className="flex items-center gap-2">
            <span className="h-0 w-6 border-t-2 border-dashed border-good" aria-hidden />
            Concluídos
          </li>
        </ul>
      </div>

      <svg viewBox={`0 0 ${W} ${H}`} className="mt-4 w-full" role="img" aria-label="Gráfico de pedidos recebidos e concluídos nos últimos 14 dias">
        <defs>
          <linearGradient id="area-cobalto" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#2f6bff" stopOpacity="0.35" />
            <stop offset="1" stopColor="#2f6bff" stopOpacity="0" />
          </linearGradient>
        </defs>
        {gridValues.map((v) => {
          const y = PAD.top + innerH - (v / max) * innerH;
          return (
            <g key={v}>
              <line x1={PAD.left} x2={W - PAD.right} y1={y} y2={y} stroke="#24324f" strokeDasharray="3 5" />
              <text x={PAD.left - 10} y={y + 4} textAnchor="end" className="fill-ink-3 text-[11px]">
                {v}
              </text>
            </g>
          );
        })}
        {recebidosPts.map(([x], i) =>
          i % 2 === 0 ? (
            <text key={x} x={x} y={H - 6} textAnchor="middle" className="fill-ink-3 text-[11px]">
              {i + 1}
            </text>
          ) : null,
        )}
        <path d={areaPath} fill="url(#area-cobalto)" />
        <path d={smoothPath(concluidosPts)} fill="none" stroke="#2bd197" strokeWidth="2" strokeDasharray="5 6" strokeLinecap="round" />
        <path d={linePath} fill="none" stroke="#5f8bff" strokeWidth="3" strokeLinecap="round" />
        <circle cx={recebidosPts.at(-1)![0]} cy={recebidosPts.at(-1)![1]} r="5" fill="#5f8bff" stroke="#131d33" strokeWidth="3" />
      </svg>
    </section>
  );
}
