'use client';

import { useEffect, useId, useRef, type ReactNode } from 'react';
import { X } from 'lucide-react';
import { cn } from '@/lib/cn';
import { button } from '@/lib/ui';

/**
 * Janela sobre a tela. `side` abre como painel à direita (detalhes);
 * sem ele, abre no centro (formulários). Fecha com Esc ou clicando fora.
 */
export function Modal({ title, onClose, children, side = false }: { title: string; onClose: () => void; children: ReactNode; side?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) dialog.showModal();
  }, []);

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onMouseDown={(e) => {
        if (e.target === ref.current) onClose();
      }}
      className={cn(
        'm-0 max-h-none max-w-none bg-transparent p-0 text-ink backdrop:bg-black/60 backdrop:backdrop-blur-sm',
        side ? 'ml-auto h-dvh w-full sm:w-[34rem]' : 'm-auto w-[calc(100%-1.5rem)] sm:w-[36rem]',
      )}
    >
      <div
        className={cn(
          'flex flex-col bg-surface shadow-[0_40px_90px_-30px_rgb(0_0_0/0.9)] ring-1 ring-white/8',
          side ? 'h-full sm:rounded-l-[1.6rem]' : 'max-h-[calc(100dvh-1.5rem)] rounded-[1.6rem]',
        )}
      >
        <header className="flex items-center justify-between gap-3 border-b border-line px-6 py-4">
          <h2 id={titleId} className="min-w-0 truncate text-lg font-bold tracking-tight">
            {title}
          </h2>
          <button type="button" onClick={onClose} aria-label="Fechar" className={button.icon}>
            <X className="size-5" aria-hidden />
          </button>
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto px-6 py-5">{children}</div>
      </div>
    </dialog>
  );
}
