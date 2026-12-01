'use client';

import { useEffect, useState } from 'react';
import { cn } from '@/lib/cn';

const WEEKDAYS = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'];

/** Calendário do mês atual, com o dia de hoje e a semana corrente em destaque. */
export function MiniCalendar() {
  // A data só é calculada no navegador (evita diferença entre servidor e tela).
  const [today, setToday] = useState<Date | null>(null);
  useEffect(() => setToday(new Date()), []);

  const base = today ?? new Date(2026, 0, 1);
  const year = base.getFullYear();
  const month = base.getMonth();
  const firstWeekday = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const cells: (number | null)[] = [...Array<null>(firstWeekday).fill(null), ...Array.from({ length: daysInMonth }, (_, i) => i + 1)];
  const todayDay = today?.getDate();
  const weekStart = todayDay !== undefined ? todayDay - today!.getDay() : -99;
  const title = base.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' });

  return (
    <section className="card p-5 sm:p-6" aria-labelledby="calendario-titulo">
      <div className="flex items-center justify-between">
        <h2 id="calendario-titulo" className="font-semibold text-ink">
          Calendário
        </h2>
        <span className="rounded-lg bg-raised px-2.5 py-1 text-xs font-semibold text-ink-2 first-letter:uppercase ring-1 ring-line">{today ? title : ' '}</span>
      </div>

      <div className={cn('mt-4 grid grid-cols-7 gap-y-1 text-center text-xs transition-opacity', !today && 'opacity-0')}>
        {WEEKDAYS.map((d, i) => (
          <span key={i} className="pb-2 font-semibold text-ink-3" aria-hidden>
            {d}
          </span>
        ))}
        {cells.map((day, i) => {
          if (day === null) return <span key={`v${i}`} />;
          const isToday = day === todayDay;
          const inWeek = day >= weekStart && day < weekStart + 7;
          const col = i % 7;
          return (
            <span
              key={day}
              aria-current={isToday ? 'date' : undefined}
              className={cn(
                'tabular grid h-8 place-items-center font-medium',
                isToday ? 'rounded-lg bg-cobalt-500 font-bold text-white' : inWeek ? 'bg-cobalt-500/15 text-ink' : 'text-ink-2',
                !isToday && inWeek && (col === 0 || day === 1) && 'rounded-l-lg',
                !isToday && inWeek && (col === 6 || day === daysInMonth) && 'rounded-r-lg',
              )}
            >
              {day}
            </span>
          );
        })}
      </div>
    </section>
  );
}
