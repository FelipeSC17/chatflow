'use client';

import { useCallback, useEffect, useId, useState, type FormEvent, type ReactNode } from 'react';
import { KeyRound, Loader2, Trash2, UserPlus } from 'lucide-react';
import { z } from 'zod';
import { useAuth } from '@/components/auth/AuthGate';
import { initials } from '@/components/layout/Topbar';
import { apiGet, apiSend } from '@/lib/api';
import { ROLE_LABEL, roleSchema, type Role } from '@/lib/auth-api';
import { cn } from '@/lib/cn';
import { alertError, button, field, label } from '@/lib/ui';

const memberSchema = z.object({ id: z.string(), name: z.string(), email: z.string(), role: roleSchema, createdAt: z.string() });
type Member = z.infer<typeof memberSchema>;
const ok = z.object({ ok: z.boolean() });

const teamApi = {
  list: () => apiGet('/api/equipe', z.object({ members: z.array(memberSchema) })).then((r) => r.members),
  create: (input: { name: string; email: string; role: Role; password: string }) => apiSend('POST', '/api/equipe', input, z.object({ member: memberSchema })),
  setRole: (id: string, role: Role) => apiSend('PATCH', `/api/equipe/${id}`, { role }, ok),
  setPassword: (id: string, password: string) => apiSend('POST', `/api/equipe/${id}/senha`, { password }, ok),
  remove: (id: string) => apiSend('DELETE', `/api/equipe/${id}`, {}, ok),
};

const ROLE_HINT: Record<Role, string> = {
  administrador: 'Tudo, inclusive configurações, equipe e WhatsApp',
  atendente: 'Pedidos, conversas e planilha',
};

function Field({ title, children }: { title: string; children: (id: string) => ReactNode }) {
  const id = useId();
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className={label}>
        {title}
      </label>
      {children(id)}
    </div>
  );
}

/** Quem entra no painel: o administrador cadastra os atendentes e define o perfil de cada um. */
export function TeamSection() {
  const { user } = useAuth();
  const [members, setMembers] = useState<Member[] | null>(null);
  const [form, setForm] = useState({ name: '', email: '', role: 'atendente' as Role, password: '' });
  const [adding, setAdding] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(() => teamApi.list().then(setMembers).catch((err) => setError(err instanceof Error ? err.message : 'Erro ao carregar')), []);
  useEffect(() => void load(), [load]);

  async function run(action: () => Promise<string | void>) {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const message = await action();
      if (message) setNotice(message);
      await load();
      return true;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível concluir');
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function add(e: FormEvent) {
    e.preventDefault();
    const name = form.name;
    if (
      await run(async () => {
        await teamApi.create(form);
        return `${name} foi cadastrado(a). Passe o e-mail e a senha para a pessoa entrar.`;
      })
    ) {
      setForm({ name: '', email: '', role: 'atendente', password: '' });
      setAdding(false);
    }
  }

  const resetPassword = (m: Member) => {
    const password = window.prompt(`Nova senha para ${m.name} (pelo menos 8 caracteres, com letras e números):`);
    if (!password) return;
    void run(async () => {
      await teamApi.setPassword(m.id, password);
      return `Senha de ${m.name} trocada. Os logins abertos dessa pessoa foram encerrados.`;
    });
  };

  const remove = (m: Member) => {
    if (!window.confirm(`Remover ${m.name}? As conversas que estavam com essa pessoa voltam para "Aguardando".`)) return;
    void run(async () => {
      await teamApi.remove(m.id);
      return `${m.name} foi removido(a).`;
    });
  };

  return (
    <section className="card p-5 sm:p-6" aria-labelledby="equipe-titulo">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 id="equipe-titulo" className="text-lg font-bold tracking-tight text-ink">
            Equipe
          </h2>
          <p className="mt-1 text-sm text-ink-2">Quem entra no painel e o que cada um pode fazer.</p>
        </div>
        {!adding && (
          <button type="button" onClick={() => setAdding(true)} className={button.primary}>
            <UserPlus className="size-4" aria-hidden />
            Cadastrar pessoa
          </button>
        )}
      </div>

      {error && (
        <p role="alert" className={`${alertError} mt-4`}>
          {error}
        </p>
      )}
      {notice && (
        <p role="status" className="mt-4 rounded-xl bg-good/10 px-4 py-3 text-sm font-medium text-good ring-1 ring-good/25">
          {notice}
        </p>
      )}

      {adding && (
        <form onSubmit={add} className="mt-4 grid gap-4 rounded-2xl bg-raised/50 p-4 ring-1 ring-line sm:grid-cols-2" noValidate>
          <Field title="Nome">{(id) => <input id={id} className={field} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} maxLength={80} autoComplete="off" />}</Field>
          <Field title="E-mail">
            {(id) => <input id={id} type="email" className={field} value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} maxLength={120} autoComplete="off" />}
          </Field>
          <Field title="Perfil">
            {(id) => (
              <select id={id} className={field} value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value as Role })}>
                <option value="atendente">Atendente — {ROLE_HINT.atendente}</option>
                <option value="administrador">Administrador — {ROLE_HINT.administrador}</option>
              </select>
            )}
          </Field>
          <Field title="Senha inicial">
            {(id) => (
              <input id={id} type="text" className={field} value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} maxLength={128} autoComplete="new-password" placeholder="8+ caracteres, letras e números" />
            )}
          </Field>
          <div className="flex justify-end gap-2 sm:col-span-2">
            <button type="button" onClick={() => setAdding(false)} className={button.ghost}>
              Cancelar
            </button>
            <button type="submit" disabled={busy || !form.name || !form.email || !form.password} className={button.primary}>
              {busy && <Loader2 className="size-4 animate-spin" aria-hidden />}
              Cadastrar
            </button>
          </div>
        </form>
      )}

      {members === null ? (
        <div className="grid h-24 place-items-center" role="status" aria-label="Carregando">
          <Loader2 className="size-6 animate-spin text-cobalt-400" aria-hidden />
        </div>
      ) : (
        <ul className="mt-4 divide-y divide-line/70">
          {members.map((m) => {
            const me = m.id === user.id;
            return (
              <li key={m.id} className="flex flex-wrap items-center gap-3 py-3">
                <span className="grid size-10 shrink-0 place-items-center rounded-full bg-cobalt-500/15 text-sm font-bold text-cobalt-200" aria-hidden>
                  {initials(m.name)}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold text-ink">
                    {m.name} {me && <span className="text-xs font-medium text-ink-3">(você)</span>}
                  </p>
                  <p className="truncate text-xs text-ink-3">{m.email}</p>
                </div>
                <label className="w-40">
                  <span className="sr-only">Perfil de {m.name}</span>
                  <select
                    className={cn(field, 'py-2 text-sm')}
                    value={m.role}
                    disabled={busy || me}
                    title={me ? 'Você não pode mudar o próprio perfil' : undefined}
                    onChange={(e) => {
                      const role = e.target.value as Role;
                      void run(async () => {
                        await teamApi.setRole(m.id, role);
                        return `${m.name} agora é ${ROLE_LABEL[role].toLowerCase()}. Ela(e) precisa entrar de novo.`;
                      });
                    }}
                  >
                    <option value="atendente">{ROLE_LABEL.atendente}</option>
                    <option value="administrador">{ROLE_LABEL.administrador}</option>
                  </select>
                </label>
                <button type="button" disabled={busy} onClick={() => resetPassword(m)} aria-label={`Trocar a senha de ${m.name}`} title="Trocar a senha" className={button.icon}>
                  <KeyRound className="size-4" aria-hidden />
                </button>
                <button
                  type="button"
                  disabled={busy || me}
                  onClick={() => remove(m)}
                  aria-label={`Remover ${m.name}`}
                  title={me ? 'Você não pode remover a própria conta' : 'Remover'}
                  className={cn(button.icon, 'hover:bg-bad/10 hover:text-bad')}
                >
                  <Trash2 className="size-4" aria-hidden />
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
