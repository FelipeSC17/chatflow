'use client';

import { useId, useState, type FormEvent } from 'react';
import { motion } from 'framer-motion';
import { ClipboardList, Eye, EyeOff, Loader2, MessagesSquare, Table2, type LucideIcon } from 'lucide-react';
import { ChatflowLogo } from '@/components/brand/ChatflowLogo';
import { authApi } from '@/lib/auth-api';
import { alertError, button, field } from '@/lib/ui';

const HIGHLIGHTS: { icon: LucideIcon; title: string; text: string }[] = [
  { icon: MessagesSquare, title: 'Pedidos pelo WhatsApp', text: 'O cliente informa o defeito, o local e manda a foto na própria conversa.' },
  { icon: ClipboardList, title: 'Tudo separado por tipo', text: 'Civil, elétrica, hidráulica: cada pedido chega já classificado.' },
  { icon: Table2, title: 'Planilha preenchida sozinha', text: 'Os dados ficam prontos para o planejamento lançar.' },
];

function Field({ label, children }: { label: string; children: (id: string) => React.ReactNode }) {
  const id = useId();
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="block text-sm font-semibold text-ink">
        {label}
      </label>
      {children(id)}
    </div>
  );
}

/** Entrada do sistema. No primeiro acesso, cria a conta do administrador. */
export function LoginScreen({ needsSetup, onDone }: { needsSetup: boolean; onDone: () => void }) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      if (needsSetup) await authApi.setup({ name, email, password });
      else await authApi.login({ email, password });
      onDone();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível entrar');
      setBusy(false);
    }
  }

  return (
    <div className="login-night relative grid min-h-screen overflow-hidden lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
      <div className="login-orb -left-24 -top-40 size-[34rem] bg-cobalt-500/40" aria-hidden />
      <div className="login-orb -bottom-48 -right-32 size-[36rem] bg-info/15 [animation-delay:-6s]" aria-hidden />

      {/* Apresentação */}
      <section className="relative hidden flex-col justify-between p-12 lg:flex xl:p-16">
        <ChatflowLogo tagline />

        <div className="max-w-xl">
          <h1 className="text-5xl font-bold leading-[1.08] tracking-tight text-white xl:text-6xl">
            Do pedido à solução, <span className="text-cobalt-300">sem nada se perder.</span>
          </h1>
          <ul className="mt-10 space-y-5">
            {HIGHLIGHTS.map(({ icon: Icon, title, text }) => (
              <li key={title} className="flex gap-4">
                <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-cobalt-500/15 text-cobalt-300 ring-1 ring-cobalt-400/25">
                  <Icon className="size-5" aria-hidden />
                </span>
                <span>
                  <span className="block font-semibold text-white">{title}</span>
                  <span className="block text-sm text-ink-2">{text}</span>
                </span>
              </li>
            ))}
          </ul>
        </div>

        <p className="text-xs text-ink-3">Acesso restrito à equipe.</p>
      </section>

      {/* Formulário */}
      <main id="conteudo" className="relative flex items-center justify-center p-4 sm:p-8">
        <motion.div
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, ease: 'easeOut' }}
          className="w-full max-w-md rounded-[2rem] border border-white/8 bg-surface/80 p-6 shadow-[0_40px_90px_-40px_rgb(0_0_0/0.9)] backdrop-blur-xl sm:p-8"
        >
          <ChatflowLogo className="mb-8 lg:hidden" />

          <h2 className="text-2xl font-bold tracking-tight text-white">{needsSetup ? 'Criar o administrador' : 'Entrar no painel'}</h2>
          <p className="mt-1 text-sm text-ink-2">
            {needsSetup ? 'Primeiro acesso: crie a conta de quem vai gerenciar o sistema.' : 'Use o e-mail e a senha da sua conta.'}
          </p>

          <form onSubmit={submit} className="mt-6 space-y-4" noValidate>
            {needsSetup && (
              <Field label="Seu nome">
                {(id) => <input id={id} className={field} value={name} onChange={(e) => setName(e.target.value)} maxLength={80} autoComplete="name" />}
              </Field>
            )}
            <Field label="E-mail">
              {(id) => (
                <input id={id} type="email" className={field} value={email} onChange={(e) => setEmail(e.target.value)} maxLength={120} autoComplete="email" placeholder="voce@empresa.com.br" />
              )}
            </Field>
            <Field label="Senha">
              {(id) => (
                <div className="relative">
                  <input
                    id={id}
                    type={showPassword ? 'text' : 'password'}
                    className={`${field} pr-12`}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    maxLength={128}
                    autoComplete={needsSetup ? 'new-password' : 'current-password'}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? 'Esconder senha' : 'Mostrar senha'}
                    className="absolute right-1.5 top-1/2 grid size-9 -translate-y-1/2 place-items-center rounded-lg text-ink-3 transition hover:bg-raised hover:text-ink"
                  >
                    {showPassword ? <EyeOff className="size-4" aria-hidden /> : <Eye className="size-4" aria-hidden />}
                  </button>
                </div>
              )}
            </Field>
            {needsSetup && <p className="text-xs text-ink-3">Pelo menos 8 caracteres, com letras e números.</p>}

            {error && (
              <p role="alert" className={alertError}>
                {error}
              </p>
            )}

            <button type="submit" disabled={busy || !email || !password || (needsSetup && !name)} className={`${button.primary} w-full py-3.5`}>
              {busy && <Loader2 className="size-4 animate-spin" aria-hidden />}
              {needsSetup ? 'Criar conta e entrar' : 'Entrar'}
            </button>
          </form>
        </motion.div>
      </main>
    </div>
  );
}
