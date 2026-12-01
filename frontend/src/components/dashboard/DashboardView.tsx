'use client';

import { FlaskConical } from 'lucide-react';
import { useAuth } from '@/components/auth/AuthGate';
import { chip } from '@/lib/ui';
import { MiniCalendar } from './MiniCalendar';
import { RecentRequests } from './RecentRequests';
import { RequestsChart } from './RequestsChart';
import { SidePanel } from './SidePanel';
import { TicketCards } from './TicketCards';
import { TypeBars } from './TypeBars';

export function DashboardView() {
  const { user } = useAuth();
  const firstName = user.name.split(/\s+/)[0];

  return (
    <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_19rem] 2xl:grid-cols-[minmax(0,1fr)_22rem]">
      <div className="min-w-0 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-3xl font-bold tracking-tight text-ink">Olá, {firstName}</h1>
          <span className={`${chip} bg-warn/12 text-warn ring-1 ring-warn/25`}>
            <FlaskConical className="size-3.5" aria-hidden />
            Dados de exemplo
          </span>
        </div>

        <TicketCards />

        <div className="grid gap-4 lg:grid-cols-[minmax(0,1.7fr)_minmax(16rem,1fr)]">
          <RequestsChart />
          <MiniCalendar />
        </div>

        <div className="grid gap-4 lg:grid-cols-[minmax(14rem,0.8fr)_minmax(0,2fr)]">
          <TypeBars />
          <RecentRequests />
        </div>
      </div>

      <SidePanel />
    </div>
  );
}
