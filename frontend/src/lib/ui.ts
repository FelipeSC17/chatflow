/** Classes compartilhadas de botões e campos, para todas as telas ficarem iguais. */

export const button = {
  /** Botão principal: azul-cobalto. */
  primary:
    'inline-flex items-center justify-center gap-2 rounded-xl bg-cobalt-500 px-4 py-2.5 text-sm font-semibold text-white shadow-[0_10px_24px_-12px_rgb(47_107_255/0.9)] transition hover:bg-cobalt-400 active:bg-cobalt-600 disabled:pointer-events-none disabled:opacity-40',
  /** Botão secundário: contorno discreto. */
  outline:
    'inline-flex items-center justify-center gap-2 rounded-xl border border-line bg-raised/60 px-4 py-2.5 text-sm font-semibold text-ink transition hover:border-cobalt-400/60 hover:bg-raised disabled:pointer-events-none disabled:opacity-40',
  /** Botão sem fundo. */
  ghost:
    'inline-flex items-center justify-center gap-2 rounded-xl px-3 py-2 text-sm font-semibold text-ink-2 transition hover:bg-raised hover:text-ink disabled:pointer-events-none disabled:opacity-40',
  /** Botão redondo só com ícone. */
  icon: 'grid size-10 shrink-0 place-items-center rounded-xl text-ink-2 transition hover:bg-raised hover:text-ink disabled:pointer-events-none disabled:opacity-40',
} as const;

export const field =
  'w-full rounded-xl border border-line bg-canvas/60 px-4 py-3 text-sm text-ink placeholder:text-ink-3/70 transition hover:border-cobalt-400/40 focus:border-cobalt-400 focus:outline-none focus:ring-4 focus:ring-cobalt-500/20 disabled:opacity-50';

export const label = 'block text-sm font-semibold text-ink';

export const alertError = 'rounded-xl bg-bad/10 px-4 py-3 text-sm font-medium text-bad ring-1 ring-bad/25';

/** Rótulo pequeno em pílula (ex.: "Dados de exemplo"). */
export const chip = 'inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold';
