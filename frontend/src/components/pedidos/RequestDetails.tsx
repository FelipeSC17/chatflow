'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { AlertTriangle, Ban, CalendarClock, CheckCircle2, HardHat, Loader2, NotebookPen, Printer, MapPin, MessageSquareText, Pencil, Phone, Play, RotateCcw, Stamp, User, Wrench } from 'lucide-react';
import { Modal } from '@/components/ui/Modal';
import { cn } from '@/lib/cn';
import { formatPhone, formatWhen, pedidosApi, type RequestDetail, type Status } from '@/lib/pedidos-api';
import { alertError, button, field } from '@/lib/ui';
import { API_URL } from '@/lib/api';
import { osUrl } from '@/lib/os-api';
import { MaterialsSection } from './MaterialsSection';
import { PrismaBadge, StatusBadge, TestBadge, UrgentBadge } from './status';

/** Painel lateral com tudo de um pedido: dados, ações de situação, histórico e anotações. */
export function RequestDetails({ id, onClose, onChanged, onEdit }: { id: string; onClose: () => void; onChanged: () => void; onEdit: (r: RequestDetail) => void }) {
  const [request, setRequest] = useState<RequestDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');
  const [cancelling, setCancelling] = useState(false);
  const [reason, setReason] = useState('');

  useEffect(() => {
    let alive = true;
    pedidosApi
      .get(id)
      .then((r) => alive && setRequest(r))
      .catch((err) => alive && setError(err instanceof Error ? err.message : 'Erro ao carregar'));
    return () => {
      alive = false;
    };
  }, [id]);

  const run = useCallback(
    async (action: () => Promise<RequestDetail>) => {
      setBusy(true);
      setError(null);
      try {
        setRequest(await action());
        onChanged();
        return true;
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Não foi possível salvar');
        return false;
      } finally {
        setBusy(false);
      }
    },
    [onChanged],
  );

  const setStatus = (status: Status, noteText?: string) => run(() => pedidosApi.update(id, { status, note: noteText }));

  async function submitNote(e: FormEvent) {
    e.preventDefault();
    if (await run(() => pedidosApi.addNote(id, note))) setNote('');
  }

  async function submitCancel(e: FormEvent) {
    e.preventDefault();
    if (await setStatus('cancelado', reason)) {
      setCancelling(false);
      setReason('');
    }
  }

  if (!request) {
    return (
      <Modal title="Pedido" onClose={onClose} side>
        {error ? (
          <p role="alert" className={alertError}>
            {error}
          </p>
        ) : (
          <div className="grid h-40 place-items-center" role="status" aria-label="Carregando">
            <Loader2 className="size-6 animate-spin text-cobalt-400" aria-hidden />
          </div>
        )}
      </Modal>
    );
  }

  const closed = request.status === 'concluido' || request.status === 'cancelado';

  return (
    <Modal title={request.protocol} onClose={onClose} side>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center gap-2">
          <StatusBadge status={request.status} />
          {request.priority === 'urgente' && <UrgentBadge />}
          {request.isTest && <TestBadge />}
          {request.prismaLaunchedAt && <PrismaBadge />}
          <span className="ml-auto text-xs text-ink-3">Aberto {formatWhen(request.createdAt).toLowerCase()}</span>
        </div>

        <section className="space-y-3">
          <Row icon={Wrench} label="Tipo de serviço">
            {request.type.name}
          </Row>
          <Row icon={MessageSquareText} label="Defeito">
            <span className="whitespace-pre-wrap">{request.description}</span>
          </Row>
          <Row icon={MapPin} label="Local">
            {request.location}
          </Row>
          <Row icon={User} label="Quem pediu">
            {request.requesterName}
          </Row>
          {request.requesterPhone && (
            <Row icon={Phone} label="Telefone">
              {formatPhone(request.requesterPhone)}
            </Row>
          )}
          <Row icon={HardHat} label="Técnico responsável">
            {request.technician ? `${request.technician.name}${request.technician.role ? ` · ${request.technician.role}` : ''}` : <span className="text-ink-3">Ninguém ainda (defina em Editar)</span>}
          </Row>
          {request.scheduledAt && (
            <Row icon={CalendarClock} label="Data prevista">
              {new Date(request.scheduledAt).toLocaleString('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}
            </Row>
          )}
          {request.instructions && (
            <Row icon={NotebookPen} label="Instruções para o técnico">
              <span className="whitespace-pre-wrap">{request.instructions}</span>
            </Row>
          )}
        </section>

        <a href={osUrl([request.id])} target="_blank" rel="noreferrer" className={cn(button.outline, 'w-full')}>
          <Printer className="size-4" aria-hidden />
          Ordem de serviço (imprimir ou PDF)
        </a>

        {request.photoFile && (
          <a href={`${API_URL}/api/arquivos/${request.photoFile}`} target="_blank" rel="noreferrer" className="block overflow-hidden rounded-2xl ring-1 ring-line transition hover:ring-cobalt-400/60">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={`${API_URL}/api/arquivos/${request.photoFile}`} alt={`Foto enviada no pedido ${request.protocol}`} className="max-h-72 w-full bg-canvas object-contain" />
          </a>
        )}

        {error && (
          <p role="alert" className={alertError}>
            {error}
          </p>
        )}

        <section aria-label="Ações" className="flex flex-wrap gap-2">
          {request.status === 'aberto' && (
            <button type="button" disabled={busy} onClick={() => setStatus('andamento')} className={button.primary}>
              <Play className="size-4" aria-hidden />
              Iniciar atendimento
            </button>
          )}
          {request.status === 'andamento' && (
            <button type="button" disabled={busy} onClick={() => setStatus('concluido')} className={button.primary}>
              <CheckCircle2 className="size-4" aria-hidden />
              Concluir
            </button>
          )}
          {closed && (
            <button type="button" disabled={busy} onClick={() => setStatus('aberto')} className={button.outline}>
              <RotateCcw className="size-4" aria-hidden />
              Reabrir
            </button>
          )}
          {!closed && (
            <>
              <button
                type="button"
                disabled={busy}
                onClick={() => run(() => pedidosApi.update(id, { priority: request.priority === 'urgente' ? 'normal' : 'urgente' }))}
                className={button.outline}
              >
                <AlertTriangle className="size-4" aria-hidden />
                {request.priority === 'urgente' ? 'Tirar urgência' : 'Marcar urgente'}
              </button>
              <button type="button" disabled={busy} onClick={() => onEdit(request)} className={button.outline}>
                <Pencil className="size-4" aria-hidden />
                Editar
              </button>
              <button type="button" disabled={busy} onClick={() => setCancelling((v) => !v)} aria-expanded={cancelling} className={cn(button.ghost, 'text-bad hover:bg-bad/10 hover:text-bad')}>
                <Ban className="size-4" aria-hidden />
                Cancelar pedido
              </button>
            </>
          )}
        </section>

        {!request.isTest && (
          <section aria-label="Prisma" className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-raised/60 px-4 py-3 ring-1 ring-line">
            <p className="text-sm text-ink-2">
              {request.prismaLaunchedAt ? `Lançado no Prisma ${formatWhen(request.prismaLaunchedAt).toLowerCase()}.` : 'Ainda não foi lançado no Prisma.'}
            </p>
            <button
              type="button"
              disabled={busy}
              onClick={() => run(() => pedidosApi.update(id, { prismaLaunched: !request.prismaLaunchedAt }))}
              className={request.prismaLaunchedAt ? button.ghost : button.outline}
            >
              <Stamp className="size-4" aria-hidden />
              {request.prismaLaunchedAt ? 'Desmarcar' : 'Marcar como lançado'}
            </button>
          </section>
        )}

        {cancelling && !closed && (
          <form onSubmit={submitCancel} className="space-y-3 rounded-2xl bg-bad/8 p-4 ring-1 ring-bad/20">
            <label htmlFor="motivo-cancelamento" className="block text-sm font-semibold text-ink">
              Motivo do cancelamento
            </label>
            <input id="motivo-cancelamento" className={field} value={reason} onChange={(e) => setReason(e.target.value)} maxLength={500} autoFocus />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setCancelling(false)} className={button.ghost}>
                Voltar
              </button>
              <button type="submit" disabled={busy || reason.trim().length < 2} className={cn(button.primary, 'bg-bad shadow-none hover:bg-bad/90 active:bg-bad')}>
                Confirmar cancelamento
              </button>
            </div>
          </form>
        )}

        <MaterialsSection request={request} onChanged={(r) => { setRequest(r); onChanged(); }} />

        <section aria-labelledby="historico-titulo" className="border-t border-line pt-5">
          <h3 id="historico-titulo" className="font-semibold text-ink">
            Histórico
          </h3>
          <ol className="mt-3 space-y-3">
            {request.events.map((e) => (
              <li key={e.id} className="flex gap-3 text-sm">
                <span className={cn('mt-1.5 size-2 shrink-0 rounded-full', e.kind === 'nota' ? 'bg-cobalt-400' : 'bg-ink-3')} aria-hidden />
                <div className="min-w-0">
                  <p className={cn('whitespace-pre-wrap', e.kind === 'nota' ? 'text-ink' : 'text-ink-2')}>{e.text}</p>
                  <p className="text-xs text-ink-3">
                    {e.kind === 'nota' && 'Anotação · '}
                    {e.userName ?? 'Chatbot'} · {formatWhen(e.createdAt)}
                  </p>
                </div>
              </li>
            ))}
          </ol>

          <form onSubmit={submitNote} className="mt-4 flex gap-2">
            <label htmlFor="nova-anotacao" className="sr-only">
              Nova anotação interna
            </label>
            <input id="nova-anotacao" className={field} value={note} onChange={(e) => setNote(e.target.value)} maxLength={1000} placeholder="Anotação interna (o cliente não vê)" />
            <button type="submit" disabled={busy || note.trim().length < 2} className={button.outline}>
              Anotar
            </button>
          </form>
        </section>
      </div>
    </Modal>
  );
}

function Row({ icon: Icon, label, children }: { icon: typeof Wrench; label: string; children: React.ReactNode }) {
  return (
    <div className="flex gap-3">
      <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-raised text-ink-2">
        <Icon className="size-4" aria-hidden />
      </span>
      <div className="min-w-0">
        <p className="text-xs font-medium text-ink-3">{label}</p>
        <p className="break-words text-sm text-ink">{children}</p>
      </div>
    </div>
  );
}
