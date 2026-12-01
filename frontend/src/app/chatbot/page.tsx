'use client';

import { useState } from 'react';
import { FlaskConical, MessageSquareText, ShieldAlert } from 'lucide-react';
import { useAuth } from '@/components/auth/AuthGate';
import { MessagesEditor } from '@/components/chatbot/MessagesEditor';
import { SimulatorView } from '@/components/chatbot/SimulatorView';
import { cn } from '@/lib/cn';

const TABS = [
  { id: 'mensagens', label: 'Mensagens', icon: MessageSquareText },
  { id: 'testar', label: 'Testar', icon: FlaskConical },
] as const;

export default function ChatbotPage() {
  const { user } = useAuth();
  const [tab, setTab] = useState<(typeof TABS)[number]['id']>('mensagens');

  if (user.role !== 'administrador') {
    return (
      <section className="card grid min-h-[50vh] place-items-center p-8 text-center">
        <div>
          <ShieldAlert className="mx-auto size-8 text-warn" aria-hidden />
          <h1 className="mt-3 text-xl font-bold text-ink">Área do administrador</h1>
          <p className="mt-1 text-sm text-ink-2">As mensagens e o teste do chatbot ficam com o administrador.</p>
        </div>
      </section>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-3xl font-bold tracking-tight text-ink">Chatbot</h1>
        <div role="tablist" aria-label="Seções do chatbot" className="flex gap-1 rounded-2xl bg-frame p-1">
          {TABS.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              role="tab"
              id={`aba-${id}`}
              aria-selected={tab === id}
              aria-controls={`painel-${id}`}
              onClick={() => setTab(id)}
              className={cn('flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition', tab === id ? 'bg-cobalt-500 text-white' : 'text-ink-2 hover:bg-raised hover:text-ink')}
            >
              <Icon className="size-4" aria-hidden />
              {label}
            </button>
          ))}
        </div>
      </div>

      <div role="tabpanel" id={`painel-${tab}`} aria-labelledby={`aba-${tab}`}>
        {tab === 'mensagens' ? <MessagesEditor /> : <SimulatorView />}
      </div>
    </div>
  );
}
