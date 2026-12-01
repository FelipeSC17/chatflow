import { API_URL } from '@/lib/api';
import { cn } from '@/lib/cn';
import type { CompanyInfo } from '@/lib/os-api';
import { formatPhone, STATUS_LABEL, type MaintenanceRequest } from '@/lib/pedidos-api';

const dateTime = (iso: string) => new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });

/** Rótulo pequeno em cima de cada campo. */
function Label({ children }: { children: React.ReactNode }) {
  return <p className="text-[8.5px] font-bold uppercase tracking-[0.12em] text-slate-500">{children}</p>;
}

function Box({ label, children, className }: { label: string; children: React.ReactNode; className?: string }) {
  return (
    <div className={cn('rounded-md border border-slate-300 px-3 py-2', className)}>
      <Label>{label}</Label>
      <div className="mt-0.5 text-[11.5px] leading-snug text-slate-900">{children}</div>
    </div>
  );
}

/** Linha para preencher à mão. */
const Blank = ({ className }: { className?: string }) => <span className={cn('inline-block border-b border-slate-400 align-bottom', className)} aria-hidden />;

function Check({ label }: { label: string }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className="inline-block size-3 rounded-[2px] border border-slate-500" aria-hidden />
      {label}
    </span>
  );
}

/**
 * Uma ordem de serviço em uma folha A4. Na tela aparece como uma folha de papel;
 * ao imprimir, cada OS ocupa uma página.
 */
export function ServiceOrderSheet({ order, company, issuedAt }: { order: MaintenanceRequest; company: CompanyInfo; issuedAt: Date }) {
  const urgent = order.priority === 'urgente';
  const contact = [company.phone, company.address, company.document ? `CNPJ ${company.document}` : null].filter(Boolean).join('  ·  ');

  return (
    <article
      aria-label={`Ordem de serviço ${order.protocol}`}
      className="print-exact relative mx-auto flex w-[210mm] max-w-full flex-col overflow-hidden bg-white p-[12mm] text-slate-900 shadow-[0_30px_80px_-30px_rgb(0_0_0/0.9)] [break-after:page] last:[break-after:auto] print:min-h-0 print:w-auto print:p-0 print:shadow-none sm:min-h-[297mm]"
    >
      {order.isTest && (
        <span className="pointer-events-none absolute inset-0 grid place-items-center text-[110px] font-black tracking-widest text-slate-900/[0.05] [transform:rotate(-30deg)]" aria-hidden>
          TESTE
        </span>
      )}

      {/* Cabeçalho */}
      <header className="flex items-start justify-between gap-6 border-b-[3px] border-[#1f55e0] pb-4">
        <div className="min-w-0">
          <p className="text-[20px] font-extrabold leading-tight tracking-tight">{company.name}</p>
          {contact && <p className="mt-1 text-[10px] text-slate-600">{contact}</p>}
        </div>
        <div className="shrink-0 rounded-lg bg-[#1f55e0] px-4 py-2.5 text-right text-white">
          <p className="text-[8.5px] font-bold uppercase tracking-[0.18em] text-white/80">Ordem de serviço</p>
          <p className="text-[22px] font-extrabold leading-none tracking-tight">{order.protocol}</p>
          <p className="mt-1 text-[9px] text-white/80">Emitida em {dateTime(issuedAt.toISOString())}</p>
        </div>
      </header>

      {/* Faixa de resumo */}
      <div className="mt-3 flex flex-wrap items-center gap-2 text-[10px] font-semibold">
        <span className="rounded-full bg-slate-100 px-2.5 py-1">{order.type.name}</span>
        <span className={cn('rounded-full px-2.5 py-1', urgent ? 'bg-red-100 text-red-700' : 'bg-slate-100')}>{urgent ? '⚠ Urgente' : 'Prioridade normal'}</span>
        <span className="rounded-full bg-slate-100 px-2.5 py-1">Situação: {STATUS_LABEL[order.status]}</span>
        <span className="rounded-full bg-slate-100 px-2.5 py-1">Aberto em {dateTime(order.createdAt)}</span>
        <span className="rounded-full bg-slate-100 px-2.5 py-1">Origem: {order.source === 'whatsapp' ? 'WhatsApp' : 'Painel'}</span>
        {order.isTest && <span className="rounded-full bg-amber-100 px-2.5 py-1 text-amber-800">Pedido de teste</span>}
      </div>

      {/* Quem, onde, quem executa, quando */}
      <div className="mt-3 grid grid-cols-2 gap-2">
        <Box label="Solicitante">
          <p className="font-semibold">{order.requesterName}</p>
          {order.requesterPhone && <p className="text-slate-600">{formatPhone(order.requesterPhone)}</p>}
        </Box>
        <Box label="Local do serviço">
          <p className="font-semibold">{order.location}</p>
        </Box>
        <Box label="Técnico responsável">
          {order.technician ? (
            <>
              <p className="font-semibold">{order.technician.name}</p>
              <p className="text-slate-600">{[order.technician.role, formatPhone(order.technician.phone)].filter(Boolean).join(' · ') || ' '}</p>
            </>
          ) : (
            <p className="pt-3">
              <Blank className="w-full" />
            </p>
          )}
        </Box>
        <Box label="Data prevista">
          {order.scheduledAt ? (
            <p className="font-semibold">{dateTime(order.scheduledAt)}</p>
          ) : (
            <p className="pt-2 text-slate-500">
              <Blank className="w-8" /> / <Blank className="w-8" /> / <Blank className="w-12" /> às <Blank className="w-8" /> : <Blank className="w-8" />
            </p>
          )}
        </Box>
      </div>

      {/* Defeito e foto */}
      <div className={cn('mt-2 grid gap-2', order.photoFile ? 'grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]' : 'grid-cols-1')}>
        <Box label="Defeito relatado" className="min-h-[24mm]">
          <p className="whitespace-pre-wrap break-words">{order.description}</p>
        </Box>
        {order.photoFile && (
          <div className="rounded-md border border-slate-300 p-1.5">
            <Label>
              <span className="px-1.5">Foto enviada</span>
            </Label>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={`${API_URL}/api/arquivos/${order.photoFile}`} alt={`Foto do problema do pedido ${order.protocol}`} className="mt-1 max-h-[58mm] w-full rounded object-contain" />
          </div>
        )}
      </div>

      {order.instructions && (
        <Box label="Instruções para o técnico" className="mt-2 border-[#1f55e0]/40 bg-[#1f55e0]/[0.04]">
          <p className="whitespace-pre-wrap break-words">{order.instructions}</p>
        </Box>
      )}

      {/* Execução: preenchida à mão pelo técnico */}
      <section className="mt-4">
        <h2 className="flex items-center gap-2 text-[11px] font-extrabold uppercase tracking-[0.14em] text-[#1f55e0]">
          Execução do serviço <span className="h-px flex-1 bg-slate-300" aria-hidden />
        </h2>
        <div className="mt-2 grid grid-cols-3 gap-2 text-[11px]">
          <p>
            Data: <Blank className="w-6" />/<Blank className="w-6" />/<Blank className="w-10" />
          </p>
          <p>
            Chegada: <Blank className="w-8" />:<Blank className="w-8" />
          </p>
          <p>
            Saída: <Blank className="w-8" />:<Blank className="w-8" />
          </p>
        </div>

        <div className="mt-3">
          <Label>Serviço realizado</Label>
          <div className="mt-1 space-y-[7mm] pt-[5mm]">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="border-b border-slate-300" aria-hidden />
            ))}
          </div>
        </div>

        <div className="mt-4">
          <Label>Materiais utilizados</Label>
          <table className="mt-1 w-full border-collapse text-[10.5px]">
            <thead>
              <tr className="bg-slate-100 text-left">
                <th scope="col" className="w-[16%] border border-slate-300 px-2 py-1 font-semibold">
                  Quantidade
                </th>
                <th scope="col" className="border border-slate-300 px-2 py-1 font-semibold">
                  Material
                </th>
                <th scope="col" className="w-[30%] border border-slate-300 px-2 py-1 font-semibold">
                  Observação
                </th>
              </tr>
            </thead>
            <tbody>
              {order.materials.map((m) => (
                <tr key={m.id} className="h-[7mm]">
                  <td className="border border-slate-300 px-2 tabular-nums">
                    {m.quantity.toLocaleString('pt-BR', { maximumFractionDigits: 3 })} {m.unit}
                  </td>
                  <td className="border border-slate-300 px-2">{m.name}</td>
                  <td className="border border-slate-300" />
                </tr>
              ))}
              {/* Linhas em branco para o técnico anotar o que mais usar. */}
              {Array.from({ length: Math.max(2, 5 - order.materials.length) }, (_, i) => (
                <tr key={`vazia-${i}`} className="h-[7mm]">
                  <td className="border border-slate-300" />
                  <td className="border border-slate-300" />
                  <td className="border border-slate-300" />
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-x-6 gap-y-1 text-[11px]">
          <span className="font-semibold">Situação ao final:</span>
          <Check label="Concluído" />
          <Check label="Pendente" />
          <Check label="Precisa retornar" />
          <Check label="Precisa de material" />
        </div>
      </section>

      {/* Assinaturas */}
      <div className="mt-auto grid grid-cols-2 gap-10 pt-[14mm] text-center text-[10px] text-slate-600">
        {['Técnico responsável', 'Solicitante / responsável pelo local'].map((who) => (
          <div key={who}>
            <div className="border-t border-slate-500 pt-1.5">
              <p className="font-semibold text-slate-800">{who}</p>
              <p className="mt-0.5">Nome legível e data</p>
            </div>
          </div>
        ))}
      </div>

      <footer className="mt-5 flex justify-between border-t border-slate-200 pt-2 text-[8.5px] text-slate-400">
        <span>
          {company.name} · Pedido {order.protocol}
        </span>
        <span>Gerado pelo Chatflow</span>
      </footer>
    </article>
  );
}
