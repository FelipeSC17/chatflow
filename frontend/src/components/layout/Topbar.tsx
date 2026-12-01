'use client';

import { usePathname, useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { Search } from 'lucide-react';
import { useAuth } from '@/components/auth/AuthGate';
import { ROLE_LABEL } from '@/lib/auth-api';
import { NAV_ITEMS } from './nav-items';

export function initials(name: string) {
  const parts = name.trim().split(/\s+/);
  return ((parts[0]?.[0] ?? '') + (parts.length > 1 ? (parts.at(-1)?.[0] ?? '') : '')).toUpperCase();
}

/** Topo de todas as telas: busca de pedidos, nome da tela e quem está logado. */
export function Topbar() {
  const { user } = useAuth();
  const pathname = usePathname();
  const router = useRouter();
  const [search, setSearch] = useState('');
  const current = NAV_ITEMS.find((i) => (i.href === '/' ? pathname === '/' : pathname.startsWith(i.href)));

  function submit(e: FormEvent) {
    e.preventDefault();
    const q = search.trim();
    router.push(q ? `/pedidos?q=${encodeURIComponent(q)}` : '/pedidos');
    setSearch('');
  }

  return (
    <header className="mb-4 grid grid-cols-[1fr_auto] items-center gap-3 sm:mb-5 md:grid-cols-[1fr_auto_1fr]">
      {/* Na tela de pedidos a busca fica junto dos filtros. */}
      <form onSubmit={submit} role="search" className="relative hidden max-w-xs md:block">
        {pathname !== '/pedidos' && (
          <>
            <label htmlFor="busca-topo" className="sr-only">
              Buscar pedido
            </label>
            <Search className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-ink-3" aria-hidden />
            <input
              id="busca-topo"
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              maxLength={80}
              placeholder="Buscar pedido, cliente..."
              className="w-full rounded-2xl border border-transparent bg-frame py-3 pl-11 pr-4 text-sm text-ink placeholder:text-ink-3 transition hover:border-line focus:border-cobalt-400 focus:outline-none"
            />
          </>
        )}
      </form>

      <p className="text-lg font-semibold tracking-tight text-ink md:text-center">{current?.label ?? 'Chatflow'}</p>

      <div className="flex items-center justify-end gap-3">
        <div className="hidden min-w-0 text-right sm:block">
          <p className="truncate text-sm font-semibold text-ink">{user.name}</p>
          <p className="truncate text-xs text-ink-3">{ROLE_LABEL[user.role]}</p>
        </div>
        <span className="grid size-11 shrink-0 place-items-center rounded-full bg-cobalt-500/20 text-sm font-bold text-cobalt-200 ring-2 ring-cobalt-400/40" aria-hidden>
          {initials(user.name)}
        </span>
      </div>
    </header>
  );
}
