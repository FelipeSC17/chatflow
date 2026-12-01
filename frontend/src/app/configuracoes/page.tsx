'use client';

import { ShieldAlert } from 'lucide-react';
import { useAuth } from '@/components/auth/AuthGate';
import { CompanySection } from '@/components/configuracoes/CompanySection';
import { GoogleSheetSection } from '@/components/configuracoes/GoogleSheetSection';
import { QuickRepliesSection } from '@/components/configuracoes/QuickRepliesSection';
import { TeamSection } from '@/components/configuracoes/TeamSection';
import { TechniciansSection } from '@/components/configuracoes/TechniciansSection';
import { TypesSection } from '@/components/configuracoes/TypesSection';
import { WhatsappSection } from '@/components/configuracoes/WhatsappSection';

export default function ConfiguracoesPage() {
  const { user } = useAuth();

  if (user.role !== 'administrador') {
    return (
      <section className="card grid min-h-[50vh] place-items-center p-8 text-center">
        <div>
          <ShieldAlert className="mx-auto size-8 text-warn" aria-hidden />
          <h1 className="mt-3 text-xl font-bold text-ink">Área do administrador</h1>
          <p className="mt-1 text-sm text-ink-2">Peça a um administrador para mudar as configurações.</p>
        </div>
      </section>
    );
  }

  return (
    <div className="space-y-4">
      <h1 className="text-3xl font-bold tracking-tight text-ink">Configurações</h1>
      <WhatsappSection />
      <GoogleSheetSection />
      <CompanySection />
      <TypesSection />
      <TeamSection />
      <TechniciansSection />
      <QuickRepliesSection />
      <p className="px-1 text-sm text-ink-3">As mensagens do robô ficam em Chatbot → Mensagens.</p>
    </div>
  );
}
