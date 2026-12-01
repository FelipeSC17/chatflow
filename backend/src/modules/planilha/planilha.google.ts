import { randomBytes } from 'node:crypto';
import { logger } from '../../lib/logger.js';
import { prisma } from '../../lib/prisma.js';
import { pedidosEvents } from '../pedidos/pedidos.events.js';
import { getSheetSettings, saveSheetToken, saveSheetUrl } from '../settings/settings.service.js';
import { googleAppsScript } from './google-apps-script.js';
import { COLUMNS, formatLocal, neutralizeFormula, toRow, type RequestWithType } from './planilha.rows.js';

const log = logger.child({ module: 'planilha-google' });

/** Só endereços de Apps Script publicados: o servidor nunca manda pedidos para outro lugar. */
export const SCRIPT_URL = /^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]{20,}\/exec$/;

const BATCH = 50;
const TIMEOUT_MS = 30_000;
// 1 caractere de largura no Excel ≈ 7 px na Planilha Google.
const WIDTHS_PX = COLUMNS.map((c) => Math.round(c.width * 7.5));
const STATUS_COLUMN = COLUMNS.findIndex((c) => c.key === 'situacao') + 1;

let lastSyncAt: Date | null = null;
let lastError: string | null = null;
let running = false;

// ─── Configuração ────────────────────────────────────────────

/** Senha que a planilha confere. Criada uma vez; continua a mesma se a planilha for religada. */
async function ensureToken(): Promise<string> {
  const { token } = await getSheetSettings();
  if (token) return token;
  const fresh = randomBytes(24).toString('base64url');
  await saveSheetToken(fresh);
  return fresh;
}

export async function getScript(): Promise<string> {
  return googleAppsScript(await ensureToken());
}

export async function getStatus() {
  const { url } = await getSheetSettings();
  return { configured: Boolean(url), pending: await countPending(), lastSyncAt: lastSyncAt?.toISOString() ?? null, lastError };
}

export async function connect(url: string) {
  await ensureToken();
  await saveSheetUrl(url);
  lastError = null;
  return sendTest();
}

export async function disconnect() {
  await saveSheetUrl(null);
  lastError = null;
}

/** Manda todos os pedidos de novo (ex.: depois de apagar linhas da planilha sem querer). */
export async function resendAll() {
  await prisma.$executeRaw`UPDATE requests SET "sheetSyncedAt" = NULL WHERE "isTest" = false`;
  kickSync();
}

// ─── Envio ───────────────────────────────────────────────────

async function post(url: string, body: unknown): Promise<{ ok: boolean; erro?: string; planilha?: string }> {
  let response: Response;
  try {
    // O Apps Script responde com um redirecionamento para o resultado; o fetch segue sozinho.
    response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch {
    throw new Error('A Planilha Google não respondeu. Confira a internet deste computador.');
  }
  const text = await response.text();
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    // Página de login do Google em vez de JSON: a publicação não está como "Qualquer pessoa".
    throw new Error('A planilha não aceitou o envio. Confira se o App da Web foi publicado com acesso para "Qualquer pessoa".');
  }
  const result = data as { ok?: unknown; erro?: unknown; planilha?: unknown };
  if (result.ok !== true) throw new Error(typeof result.erro === 'string' ? `A planilha recusou: ${result.erro}` : 'A planilha recusou o envio.');
  return { ok: true, planilha: typeof result.planilha === 'string' ? result.planilha : undefined };
}

export async function sendTest() {
  const { url, token } = await getSheetSettings();
  if (!url || !token) throw new Error('A planilha ainda não foi ligada');
  try {
    const r = await post(url, { token, teste: true });
    lastError = null;
    kickSync();
    return { spreadsheet: r.planilha ?? null };
  } catch (err) {
    lastError = err instanceof Error ? err.message : String(err);
    throw err;
  }
}

async function countPending(): Promise<number> {
  const [row] = await prisma.$queryRaw<{ total: bigint }[]>`
    SELECT count(*) AS total FROM requests
    WHERE "isTest" = false AND ("sheetSyncedAt" IS NULL OR "updatedAt" > "sheetSyncedAt")`;
  return Number(row?.total ?? 0);
}

export function toSheetPayload(r: RequestWithType) {
  const row = toRow(r);
  const linha = COLUMNS.map(({ key }) => {
    const value = row[key];
    return value instanceof Date ? formatLocal(value) : neutralizeFormula(String(value ?? ''));
  });
  return { protocolo: row.protocolo, tipo: row.tipo, situacao: row.situacao, linha };
}

/** Envia o que mudou desde o último envio, em lotes. Falhou? Tenta de novo no próximo ciclo. */
export async function syncPending(): Promise<number> {
  if (running) return 0;
  running = true;
  let sent = 0;
  try {
    const { url, token } = await getSheetSettings();
    if (!url || !token) return 0;

    for (;;) {
      // A versão vai como texto e é comparada no próprio banco: nenhuma conversão de fuso no meio do caminho.
      const pending = await prisma.$queryRaw<{ id: string; stamp: string }[]>`
        SELECT id, "updatedAt"::text AS stamp FROM requests
        WHERE "isTest" = false AND ("sheetSyncedAt" IS NULL OR "updatedAt" > "sheetSyncedAt")
        ORDER BY number LIMIT ${BATCH}`;
      if (pending.length === 0) break;

      const requests = await prisma.request.findMany({ where: { id: { in: pending.map((p) => p.id) } }, include: { type: true }, orderBy: { number: 'asc' } });
      await post(url, {
        token,
        cabecalho: COLUMNS.map((c) => c.header),
        larguras: WIDTHS_PX,
        colunaSituacao: STATUS_COLUMN,
        pedidos: requests.map(toSheetPayload),
      });

      // Marca a versão que foi enviada. Se o pedido mudou durante o envio, a condição falha e ele vai de novo.
      // (SQL direto: pelo Prisma, mexer na linha mudaria o updatedAt e o pedido nunca sairia da fila.)
      for (const p of pending) {
        await prisma.$executeRaw`UPDATE requests SET "sheetSyncedAt" = "updatedAt" WHERE id = ${p.id} AND "updatedAt"::text = ${p.stamp}`;
      }
      sent += requests.length;
      if (pending.length < BATCH) break;
    }

    lastSyncAt = new Date();
    lastError = null;
    if (sent > 0) log.info({ sent }, 'Pedidos enviados para a Planilha Google');
  } catch (err) {
    lastError = err instanceof Error ? err.message : String(err);
    log.warn({ err: lastError }, 'Falha ao enviar para a Planilha Google; tento de novo em breve');
  } finally {
    running = false;
  }
  return sent;
}

let kickTimer: NodeJS.Timeout | null = null;

/** Pede um envio daqui a pouco (junta várias mudanças seguidas num envio só). */
export function kickSync() {
  if (kickTimer) return;
  kickTimer = setTimeout(() => {
    kickTimer = null;
    void syncPending();
  }, 3_000);
  kickTimer.unref();
}

/** Liga o envio automático: a cada pedido novo ou alterado, e uma conferência por minuto. */
export function startSheetSync() {
  pedidosEvents.on('changed', kickSync);
  setInterval(() => void syncPending(), 60_000).unref();
  kickSync();
}
