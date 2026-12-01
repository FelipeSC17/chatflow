'use client';

import { useEffect, useId, useState, type FormEvent, type ReactNode } from 'react';
import { Check, Loader2 } from 'lucide-react';
import { settingsApi, type CompanyData } from '@/lib/settings-api';
import { alertError, button, field, label } from '@/lib/ui';

const EMPTY: CompanyData = { name: '', phone: '', address: '', document: '' };

function Field({ title, hint, children }: { title: string; hint?: string; children: (id: string) => ReactNode }) {
  const id = useId();
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className={label}>
        {title} {hint && <span className="font-normal text-ink-3">({hint})</span>}
      </label>
      {children(id)}
    </div>
  );
}

/** Nome com que o robô se apresenta e os dados que saem no cabeçalho da ordem de serviço. */
export function CompanySection() {
  const [form, setForm] = useState<CompanyData>(EMPTY);
  const [saved, setSaved] = useState<CompanyData | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  useEffect(() => {
    settingsApi
      .company()
      .then((c) => {
        const data = { name: c.name, phone: c.phone ?? '', address: c.address ?? '', document: c.document ?? '' };
        setForm(data);
        setSaved(data);
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Erro ao carregar'));
  }, []);

  const set = (key: keyof CompanyData, value: string) => {
    setForm((f) => ({ ...f, [key]: value }));
    setDone(false);
  };
  const changed = saved !== null && (Object.keys(form) as (keyof CompanyData)[]).some((k) => form[k].trim() !== saved[k]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setDone(false);
    try {
      await settingsApi.saveCompany(form);
      setSaved({ name: form.name.trim(), phone: form.phone.trim(), address: form.address.trim(), document: form.document.trim() });
      setDone(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível salvar');
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="card p-5 sm:p-6" aria-labelledby="empresa-titulo">
      <h2 id="empresa-titulo" className="text-lg font-bold tracking-tight text-ink">
        Empresa
      </h2>
      <p className="mt-1 max-w-2xl text-sm text-ink-2">
        O robô cumprimenta o cliente com o nome (&quot;Aqui é o atendimento da {saved?.name || '...'}&quot;). Nome, telefone, endereço e CNPJ saem no cabeçalho da ordem de serviço.
      </p>

      <form onSubmit={submit} className="mt-4 grid max-w-3xl gap-4 sm:grid-cols-2" noValidate>
        <Field title="Nome da empresa">
          {(id) => <input id={id} className={field} value={form.name} onChange={(e) => set('name', e.target.value)} maxLength={60} disabled={saved === null} />}
        </Field>
        <Field title="Telefone" hint="opcional">
          {(id) => <input id={id} className={field} value={form.phone} onChange={(e) => set('phone', e.target.value)} maxLength={30} disabled={saved === null} placeholder="(11) 3333-4444" />}
        </Field>
        <Field title="Endereço" hint="opcional">
          {(id) => <input id={id} className={field} value={form.address} onChange={(e) => set('address', e.target.value)} maxLength={200} disabled={saved === null} />}
        </Field>
        <Field title="CNPJ" hint="opcional">
          {(id) => <input id={id} className={field} value={form.document} onChange={(e) => set('document', e.target.value)} maxLength={30} disabled={saved === null} placeholder="00.000.000/0000-00" />}
        </Field>
        <div className="flex flex-wrap items-center gap-3 sm:col-span-2">
          <button type="submit" disabled={busy || !changed || form.name.trim().length < 2} className={button.primary}>
            {busy && <Loader2 className="size-4 animate-spin" aria-hidden />}
            Salvar
          </button>
          {done && (
            <p role="status" className="flex items-center gap-1.5 text-sm font-medium text-good">
              <Check className="size-4" aria-hidden />
              Dados salvos.
            </p>
          )}
        </div>
      </form>

      {error && (
        <p role="alert" className={`${alertError} mt-3 max-w-md`}>
          {error}
        </p>
      )}
    </section>
  );
}
