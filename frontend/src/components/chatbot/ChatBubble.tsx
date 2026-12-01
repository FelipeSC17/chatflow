import { Fragment } from 'react';
import { API_URL } from '@/lib/api';
import type { ChatMessage } from '@/lib/chat-api';
import { cn } from '@/lib/cn';

/** Texto no estilo do WhatsApp: trechos entre *asteriscos* ficam em negrito. */
function Rich({ text }: { text: string }) {
  return (
    <>
      {text.split(/(\*[^*\n]+\*)/g).map((part, i) =>
        part.length > 2 && part.startsWith('*') && part.endsWith('*') ? <strong key={i}>{part.slice(1, -1)}</strong> : <Fragment key={i}>{part}</Fragment>,
      )}
    </>
  );
}

const time = (iso: string) => new Date(iso).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });

const WHO: Record<ChatMessage['role'], string> = { cliente: 'Cliente', bot: 'Chatbot', atendente: 'Atendente', sistema: 'Sistema' };

/**
 * Um balão da conversa. `side="cliente"` (simulador): as falas do cliente ficam à direita.
 * `side="empresa"` (tela de atendimento): as falas do robô e da equipe ficam à direita.
 */
export function ChatBubble({ message, side = 'cliente' }: { message: ChatMessage; side?: 'cliente' | 'empresa' }) {
  if (message.role === 'sistema') {
    return (
      <li className="mx-auto max-w-[85%] rounded-xl bg-warn/10 px-3 py-2 text-center text-xs font-medium text-warn ring-1 ring-warn/20">
        <span className="sr-only">Aviso do sistema: </span>
        {message.content}
      </li>
    );
  }

  const mine = side === 'cliente' ? message.role === 'cliente' : message.role !== 'cliente';
  const isAgent = message.role === 'atendente';
  return (
    <li className={cn('flex', mine ? 'justify-end' : 'justify-start')}>
      <div className={cn('max-w-[85%] rounded-2xl px-3.5 py-2.5 text-sm shadow-sm', mine ? cn('rounded-br-md text-white', side === 'empresa' && message.role === 'bot' ? 'bg-cobalt-700' : 'bg-cobalt-500') : 'rounded-bl-md bg-raised text-ink')}>
        <span className="sr-only">{WHO[message.role]}: </span>
        {side === 'empresa' && message.role !== 'cliente' && (
          <p className={cn('mb-1 text-[11px] font-semibold', mine ? 'text-white/80' : 'text-ink-3')} aria-hidden>
            {isAgent ? (message.userName ?? 'Atendente') : 'Robô'}
          </p>
        )}
        {message.mediaFile && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={`${API_URL}/api/arquivos/${message.mediaFile}`} alt="Foto enviada" className="mb-1.5 max-h-56 rounded-xl object-contain" />
        )}
        {message.content && (
          <p className="whitespace-pre-wrap break-words leading-relaxed">
            <Rich text={message.content} />
          </p>
        )}
        <p className={cn('tabular mt-1 text-right text-[10px]', mine ? 'text-white/70' : 'text-ink-3')}>{time(message.createdAt)}</p>
      </div>
    </li>
  );
}
