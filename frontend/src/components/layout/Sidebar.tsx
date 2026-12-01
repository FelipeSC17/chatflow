'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { motion } from 'framer-motion';
import { LogOut } from 'lucide-react';
import { useAuth } from '@/components/auth/AuthGate';
import { ChatflowMark } from '@/components/brand/ChatflowLogo';
import { cn } from '@/lib/cn';
import { NAV_ITEMS } from './nav-items';
import { useAttention } from './useAttention';

/** Barra lateral fina, só com ícones (o nome aparece ao passar o mouse). */
export function Sidebar() {
  const pathname = usePathname();
  const { user, logout } = useAuth();
  const items = NAV_ITEMS.filter((item) => !item.adminOnly || user.role === 'administrador');
  const attention = useAttention();

  return (
    <aside
      aria-label="Barra lateral"
      className="panel sticky top-2 z-30 flex h-[calc(100dvh-1rem)] w-14 shrink-0 flex-col items-center py-4 sm:top-4 sm:h-[calc(100dvh-2rem)] sm:w-[4.5rem] sm:py-5"
    >
      <Link href="/" aria-label="Chatflow, início" className="mb-7">
        <ChatflowMark className="size-9" />
      </Link>

      <nav aria-label="Navegação principal" className="flex-1">
        <ul className="flex flex-col items-center gap-2">
          {items.map(({ href, label, icon: Icon }) => {
            const active = href === '/' ? pathname === '/' : pathname.startsWith(href);
            const badge = href === '/conversas' && attention > 0 ? attention : 0;
            return (
              <li key={href} className="group relative">
                <Link
                  href={href}
                  aria-label={badge ? `${label} (${badge} pedindo atenção)` : label}
                  aria-current={active ? 'page' : undefined}
                  className={cn(
                    'relative grid size-11 place-items-center rounded-2xl transition',
                    active ? 'text-white' : 'text-ink-3 hover:bg-raised hover:text-ink',
                  )}
                >
                  {active && (
                    <motion.span
                      layoutId="sidebar-active"
                      className="absolute inset-0 rounded-2xl bg-cobalt-500 shadow-[0_10px_26px_-8px_rgb(47_107_255/0.9)]"
                      transition={{ type: 'spring', stiffness: 400, damping: 32 }}
                      aria-hidden
                    />
                  )}
                  <Icon className="relative size-5" strokeWidth={2} aria-hidden />
                  {badge > 0 && (
                    <span className="tabular absolute -right-1 -top-1 grid h-5 min-w-5 place-items-center rounded-full bg-bad px-1 text-[10px] font-bold text-white ring-2 ring-frame" aria-hidden>
                      {badge > 99 ? '99+' : badge}
                    </span>
                  )}
                </Link>
                <span
                  role="presentation"
                  className="pointer-events-none absolute left-full top-1/2 z-30 ml-3 -translate-y-1/2 whitespace-nowrap rounded-lg bg-raised px-2.5 py-1.5 text-xs font-semibold text-ink opacity-0 shadow-lg ring-1 ring-line transition group-hover:opacity-100 group-focus-within:opacity-100"
                >
                  {label}
                </span>
              </li>
            );
          })}
        </ul>
      </nav>

      <button
        type="button"
        onClick={logout}
        aria-label="Sair"
        title="Sair"
        className="grid size-11 place-items-center rounded-2xl text-ink-3 transition hover:bg-bad/10 hover:text-bad"
      >
        <LogOut className="size-5" aria-hidden />
      </button>
    </aside>
  );
}
