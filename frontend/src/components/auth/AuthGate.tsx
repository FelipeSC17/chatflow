'use client';

import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { usePathname } from 'next/navigation';
import { Loader2 } from 'lucide-react';
import { Sidebar } from '@/components/layout/Sidebar';
import { Topbar } from '@/components/layout/Topbar';
import { SESSION_EXPIRED_EVENT } from '@/lib/api';
import { authApi, type User } from '@/lib/auth-api';
import { button } from '@/lib/ui';
import { LoginScreen } from './LoginScreen';

interface AuthValue {
  user: User;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthValue | null>(null);

export function useAuth(): AuthValue {
  const value = useContext(AuthContext);
  if (!value) throw new Error('useAuth precisa estar dentro de AuthGate');
  return value;
}

type State = { kind: 'loading' } | { kind: 'error'; message: string } | { kind: 'out'; needsSetup: boolean } | { kind: 'in'; user: User };

/** Nada do painel aparece (nem carrega dados) antes do login. */
export function AuthGate({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const [state, setState] = useState<State>({ kind: 'loading' });

  const check = useCallback(() => {
    setState({ kind: 'loading' });
    authApi
      .status()
      .then((s) => setState(s.user ? { kind: 'in', user: s.user } : { kind: 'out', needsSetup: s.needsSetup }))
      .catch((err) => setState({ kind: 'error', message: err instanceof Error ? err.message : 'Erro' }));
  }, []);

  useEffect(check, [check]);

  const reload = useCallback(() => window.location.reload(), []);

  useEffect(() => {
    window.addEventListener(SESSION_EXPIRED_EVENT, reload);
    return () => window.removeEventListener(SESSION_EXPIRED_EVENT, reload);
  }, [reload]);

  const logout = useCallback(async () => {
    await authApi.logout().catch(() => undefined);
    reload();
  }, [reload]);

  if (state.kind === 'loading') {
    return (
      <div className="grid min-h-screen place-items-center" role="status" aria-label="Carregando">
        <Loader2 className="size-7 animate-spin text-cobalt-400" aria-hidden />
      </div>
    );
  }
  if (state.kind === 'error') {
    return (
      <div role="alert" className="grid min-h-screen place-items-center p-4">
        <div className="card max-w-md p-8 text-center">
          <p className="font-bold text-ink">Não foi possível falar com o servidor</p>
          <p className="mt-1 text-sm text-ink-2">{state.message}</p>
          <button type="button" onClick={check} className={`${button.primary} mt-5`}>
            Tentar novamente
          </button>
        </div>
      </div>
    );
  }
  if (state.kind === 'out') return <LoginScreen needsSetup={state.needsSetup} onDone={reload} />;

  // Páginas de impressão (ordem de serviço): só o papel, sem barra lateral nem topo.
  if (pathname.startsWith('/imprimir')) {
    return <AuthContext.Provider value={{ user: state.user, logout }}>{children}</AuthContext.Provider>;
  }

  return (
    <AuthContext.Provider value={{ user: state.user, logout }}>
      <div className="flex min-h-screen gap-3 p-2 sm:gap-4 sm:p-4">
        <Sidebar />
        <main id="conteudo" className="min-w-0 flex-1">
          <div className="mx-auto max-w-[1500px]">
            <Topbar />
            {children}
          </div>
        </main>
      </div>
    </AuthContext.Provider>
  );
}
