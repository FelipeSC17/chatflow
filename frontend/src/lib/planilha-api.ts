import { z } from 'zod';
import { API_URL, ApiError, apiGet, apiSend, SESSION_EXPIRED_EVENT } from './api';
import type { Status } from './pedidos-api';

export interface ExportFilters {
  de?: string;
  ate?: string;
  tipo?: string;
  situacao?: Status;
  pendentes?: boolean;
}

const toQuery = (f: ExportFilters & { limite?: string }) => {
  const params = new URLSearchParams();
  if (f.de) params.set('de', f.de);
  if (f.ate) params.set('ate', f.ate);
  if (f.tipo) params.set('tipo', f.tipo);
  if (f.situacao) params.set('situacao', f.situacao);
  if (f.pendentes) params.set('pendentes', '1');
  if (f.limite) params.set('limite', f.limite);
  return params;
};

/** Baixa o Excel e salva no computador. Devolve quantos pedidos foram e o instante do download. */
async function downloadExcel(filters: ExportFilters): Promise<{ total: number; limite: string }> {
  const limite = new Date().toISOString();
  let response: Response;
  try {
    response = await fetch(`${API_URL}/api/planilha/excel?${toQuery({ ...filters, limite })}`, { credentials: 'include', signal: AbortSignal.timeout(60_000) });
  } catch {
    throw new ApiError('Não foi possível conectar ao servidor');
  }
  if (!response.ok) {
    if (response.status === 401) window.dispatchEvent(new Event(SESSION_EXPIRED_EVENT));
    const body: unknown = await response.json().catch(() => null);
    const message = body && typeof body === 'object' && 'error' in body && typeof body.error === 'string' ? body.error : `Erro ${response.status} ao gerar a planilha`;
    throw new ApiError(message, response.status);
  }
  const total = Number(response.headers.get('X-Total-Pedidos') ?? 0);
  const url = URL.createObjectURL(await response.blob());
  const link = document.createElement('a');
  link.href = url;
  link.download = `pedidos-${limite.slice(0, 10)}.xlsx`;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
  return { total, limite };
}

const googleStatusSchema = z.object({
  configured: z.boolean(),
  pending: z.number(),
  lastSyncAt: z.string().nullable(),
  lastError: z.string().nullable(),
});
export type GoogleSheetStatus = z.infer<typeof googleStatusSchema>;

const okSchema = z.object({ ok: z.boolean() });
const testSchema = z.object({ spreadsheet: z.string().nullable() });

export const planilhaApi = {
  downloadExcel,
  markLaunched: (filters: ExportFilters, limite: string) =>
    apiSend('POST', '/api/planilha/lancados', Object.fromEntries(toQuery({ ...filters, limite })), z.object({ marked: z.number() })),

  googleStatus: (signal?: AbortSignal) => apiGet('/api/planilha/google', googleStatusSchema, { signal }),
  googleScript: () => apiGet('/api/planilha/google/codigo', z.object({ script: z.string() })).then((r) => r.script),
  googleConnect: (url: string) => apiSend('PUT', '/api/planilha/google', { url }, testSchema),
  googleTest: () => apiSend('POST', '/api/planilha/google/testar', {}, testSchema),
  googleResend: () => apiSend('POST', '/api/planilha/google/reenviar', {}, okSchema),
  googleDisconnect: () => apiSend('DELETE', '/api/planilha/google', {}, okSchema),
};
