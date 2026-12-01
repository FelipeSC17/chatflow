'use client';

import { useEffect, useId, useState, type FormEvent, type ReactNode } from 'react';
import { Loader2 } from 'lucide-react';
import { Modal } from '@/components/ui/Modal';
import { osApi, type Technician } from '@/lib/os-api';
import { formatPhone, pedidosApi, type MaintenanceRequest, type RequestInput, type ServiceType } from '@/lib/pedidos-api';
import { alertError, button, field, label } from '@/lib/ui';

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

/** Formulário de pedido: cria um novo ou edita o que foi passado em `editing`. */
export function RequestForm({
  types,
  editing,
  onClose,
  onSaved,
}: {
  types: ServiceType[];
  editing?: MaintenanceRequest;
  onClose: () => void;
  onSaved: (id: string) => void;
}) {
  // Tipos ativos, mais o tipo atual do pedido (mesmo se foi desativado depois).
  const options = types.filter((t) => t.active || t.id === editing?.type.id);
  const [form, setForm] = useState<RequestInput>({
    typeId: editing?.type.id ?? options[0]?.id ?? '',
    description: editing?.description ?? '',
    location: editing?.location ?? '',
    requesterName: editing?.requesterName ?? '',
    requesterPhone: formatPhone(editing?.requesterPhone ?? null),
    priority: editing?.priority ?? 'normal',
  });
  const [technicians, setTechnicians] = useState<Technician[]>([]);
  const [technicianId, setTechnicianId] = useState(editing?.technician?.id ?? '');
  const [scheduledAt, setScheduledAt] = useState(editing?.scheduledAt ? toLocalInput(editing.scheduledAt) : '');
  const [instructions, setInstructions] = useState(editing?.instructions ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    osApi.technicians().then(setTechnicians).catch(() => undefined);
  }, []);
  // Técnicos ativos, mais o atual do pedido (mesmo se foi desativado depois).
  const technicianOptions = technicians.filter((t) => t.active || t.id === editing?.technician?.id);

  const set = <K extends keyof RequestInput>(key: K, value: RequestInput[K]) => setForm((f) => ({ ...f, [key]: value }));

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const execution = {
        technicianId: technicianId || null,
        scheduledAt: scheduledAt ? new Date(scheduledAt).toISOString() : null,
        instructions: instructions.trim() || null,
      };
      if (editing) {
        await pedidosApi.update(editing.id, { ...form, ...execution });
        onSaved(editing.id);
      } else {
        const created = await pedidosApi.create(form);
        if (execution.technicianId || execution.scheduledAt || execution.instructions) await pedidosApi.update(created.id, execution);
        onSaved(created.id);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível salvar');
      setBusy(false);
    }
  }

  return (
    <Modal title={editing ? `Editar ${editing.protocol}` : 'Novo pedido'} onClose={onClose}>
      <form onSubmit={submit} className="space-y-4" noValidate>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field title="Tipo de serviço">
            {(id) => (
              <select id={id} className={field} value={form.typeId} onChange={(e) => set('typeId', e.target.value)}>
                {options.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
            )}
          </Field>
          <Field title="Prioridade">
            {(id) => (
              <select id={id} className={field} value={form.priority} onChange={(e) => set('priority', e.target.value as RequestInput['priority'])}>
                <option value="normal">Normal</option>
                <option value="urgente">Urgente</option>
              </select>
            )}
          </Field>
        </div>
        <Field title="Defeito">
          {(id) => (
            <textarea
              id={id}
              className={`${field} min-h-24 resize-y`}
              value={form.description}
              onChange={(e) => set('description', e.target.value)}
              maxLength={2000}
              placeholder="O que está acontecendo?"
            />
          )}
        </Field>
        <Field title="Local">
          {(id) => (
            <input id={id} className={field} value={form.location} onChange={(e) => set('location', e.target.value)} maxLength={300} placeholder="Ex.: Bloco B, banheiro do 2º andar" />
          )}
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field title="Quem pediu">
            {(id) => <input id={id} className={field} value={form.requesterName} onChange={(e) => set('requesterName', e.target.value)} maxLength={120} />}
          </Field>
          <Field title="Telefone" hint="opcional">
            {(id) => (
              <input id={id} type="tel" className={field} value={form.requesterPhone} onChange={(e) => set('requesterPhone', e.target.value)} maxLength={20} placeholder="(11) 98888-7777" />
            )}
          </Field>
        </div>

        <fieldset className="space-y-4 rounded-2xl bg-raised/40 p-4 ring-1 ring-line">
          <legend className="px-1 text-sm font-semibold text-ink">Execução (vai para a ordem de serviço)</legend>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field title="Técnico responsável" hint="opcional">
              {(id) => (
                <select id={id} className={field} value={technicianId} onChange={(e) => setTechnicianId(e.target.value)}>
                  <option value="">Ninguém ainda</option>
                  {technicianOptions.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                      {t.role ? ` · ${t.role}` : ''}
                    </option>
                  ))}
                </select>
              )}
            </Field>
            <Field title="Data prevista" hint="opcional">
              {(id) => <input id={id} type="datetime-local" className={field} value={scheduledAt} onChange={(e) => setScheduledAt(e.target.value)} />}
            </Field>
          </div>
          {technicians.length === 0 && <p className="text-xs text-ink-3">Cadastre os técnicos em Configurações → Técnicos.</p>}
          <Field title="Instruções para o técnico" hint="opcional">
            {(id) => (
              <textarea
                id={id}
                className={`${field} min-h-16 resize-y`}
                value={instructions}
                onChange={(e) => setInstructions(e.target.value)}
                maxLength={2000}
                placeholder="Ex.: levar escada; falar com a portaria antes de subir"
              />
            )}
          </Field>
        </fieldset>

        {error && (
          <p role="alert" className={alertError}>
            {error}
          </p>
        )}

        <div className="flex justify-end gap-2 pt-2">
          <button type="button" onClick={onClose} className={button.ghost}>
            Cancelar
          </button>
          <button type="submit" disabled={busy || !form.typeId} className={button.primary}>
            {busy && <Loader2 className="size-4 animate-spin" aria-hidden />}
            {editing ? 'Salvar alterações' : 'Abrir pedido'}
          </button>
        </div>
      </form>
    </Modal>
  );
}

/** ISO → valor do campo datetime-local (hora do computador). */
function toLocalInput(iso: string) {
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
