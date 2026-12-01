'use client';

import { useState } from 'react';
import { History, Package, Receipt } from 'lucide-react';
import { useAuth } from '@/components/auth/AuthGate';
import { BillingTab } from '@/components/estoque/BillingTab';
import { MaterialsTab } from '@/components/estoque/MaterialsTab';
import { MovementsTab } from '@/components/estoque/MovementsTab';
import { cn } from '@/lib/cn';

const TABS = [
  { id: 'materiais', label: 'Materiais', icon: Package, adminOnly: false },
  { id: 'movimentos', label: 'Movimentações', icon: History, adminOnly: false },
  { id: 'faturamento', label: 'Faturamento', icon: Receipt, adminOnly: true },
] as const;

export default function EstoquePage() {
  const { user } = useAuth();
  const tabs = TABS.filter((t) => !t.adminOnly || user.role === 'administrador');
  const [tab, setTab] = useState<(typeof TABS)[number]['id']>('materiais');

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-3xl font-bold tracking-tight text-ink">Estoque e faturamento</h1>
        <div role="tablist" aria-label="Seções" className="flex gap-1 rounded-2xl bg-frame p-1">
          {tabs.map(({ id, label, icon: Icon }) => (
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
        {tab === 'materiais' ? <MaterialsTab /> : tab === 'movimentos' ? <MovementsTab /> : <BillingTab />}
      </div>
    </div>
  );
}
