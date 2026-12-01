import type { LucideIcon } from 'lucide-react';

/** Tela ainda não construída: diz o que vai ter e em qual etapa chega. */
export function ComingSoon({ icon: Icon, title, text, step }: { icon: LucideIcon; title: string; text: string; step: number }) {
  return (
    <section className="card grid min-h-[60vh] place-items-center p-8 text-center">
      <div className="max-w-md">
        <span className="mx-auto grid size-16 place-items-center rounded-3xl bg-cobalt-500/15 text-cobalt-300 ring-1 ring-cobalt-400/25">
          <Icon className="size-7" aria-hidden />
        </span>
        <h1 className="mt-5 text-2xl font-bold tracking-tight text-ink">{title}</h1>
        <p className="mt-2 text-sm leading-relaxed text-ink-2">{text}</p>
        <p className="mt-5 inline-flex rounded-full bg-raised px-3 py-1 text-xs font-semibold text-ink-2 ring-1 ring-line">Chega na Etapa {step}</p>
      </div>
    </section>
  );
}
