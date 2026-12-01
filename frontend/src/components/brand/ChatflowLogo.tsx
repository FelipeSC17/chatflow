'use client';

import { useId } from 'react';
import { cn } from '@/lib/cn';

/** Símbolo: balão de conversa com uma seta de fluxo dentro. */
export function ChatflowMark({ className }: { className?: string }) {
  // Cada logo com o próprio id de degradê: com dois logos na página (um escondido), o navegador não perde a cor.
  const gradient = `cf-mark-${useId().replace(/:/g, '')}`;
  return (
    <svg viewBox="0 0 40 40" className={className} aria-hidden>
      <defs>
        <linearGradient id={gradient} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#5f8bff" />
          <stop offset="1" stopColor="#1f55e0" />
        </linearGradient>
      </defs>
      <path d="M20 4c9.4 0 17 6.5 17 14.5S29.400 33 20 33c-1.700 0-3.300-.2-4.900-.6L8 36.500l1.400-6.700C5.500 27.100 3 23 3 18.500 3 10.500 10.600 4 20 4Z" fill={`url(#${gradient})`} />
      <path d="M12.500 18.500h13m0 0-4.500-4.500m4.500 4.500L21 23" fill="none" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function ChatflowLogo({ className, tagline = false }: { className?: string; tagline?: boolean }) {
  return (
    <div className={cn('flex items-center gap-3', className)}>
      <ChatflowMark className="size-10 shrink-0" />
      <div className="min-w-0">
        <p className="text-xl font-extrabold leading-tight tracking-tight text-white">Chatflow</p>
        {tagline && <p className="text-xs font-medium text-ink-3">Atendimento e pedidos em um só lugar</p>}
      </div>
    </div>
  );
}
