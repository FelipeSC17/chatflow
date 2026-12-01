import { env } from '../../config/env.js';
import { decryptSecret, encryptSecret } from '../../lib/crypto.js';
import { prisma } from '../../lib/prisma.js';
import { defaultTexts, mergeTexts, type BotTexts, type MessageKey } from '../chatbot/chatbot.messages.js';

const getSettings = () => prisma.settings.findUnique({ where: { id: 1 } });

type SettingsData = { companyName?: string; companyPhone?: string | null; companyAddress?: string | null; companyDocument?: string | null; sheetUrl?: string | null; sheetToken?: string | null; botTexts?: Partial<BotTexts>; botAskPhoto?: boolean };

const saveSettings = (data: SettingsData) =>
  prisma.settings.upsert({ where: { id: 1 }, update: data, create: { id: 1, ...data } });

/** Nome da empresa: o que foi salvo no painel ou, antes disso, o COMPANY_NAME do .env. */
export async function getCompanyName(): Promise<string> {
  return (await getSettings())?.companyName ?? env.COMPANY_NAME;
}

export async function setCompanyName(companyName: string): Promise<void> {
  await saveSettings({ companyName });
}

export interface CompanyInfo {
  name: string;
  phone: string | null;
  address: string | null;
  document: string | null;
}

/** Dados da empresa para o cabeçalho da ordem de serviço. */
export async function getCompanyInfo(): Promise<CompanyInfo> {
  const s = await getSettings();
  return { name: s?.companyName ?? env.COMPANY_NAME, phone: s?.companyPhone ?? null, address: s?.companyAddress ?? null, document: s?.companyDocument ?? null };
}

export async function saveCompanyInfo(info: CompanyInfo): Promise<void> {
  await saveSettings({ companyName: info.name, companyPhone: info.phone, companyAddress: info.address, companyDocument: info.document });
}

// ─── Planilha Google (endereço e senha guardados criptografados) ───

export async function getSheetSettings(): Promise<{ url: string | null; token: string | null }> {
  const s = await getSettings();
  return {
    url: s?.sheetUrl ? decryptSecret(s.sheetUrl) : null,
    token: s?.sheetToken ? decryptSecret(s.sheetToken) : null,
  };
}

export async function saveSheetUrl(url: string | null): Promise<void> {
  await saveSettings({ sheetUrl: url ? encryptSecret(url) : null });
}

export async function saveSheetToken(token: string): Promise<void> {
  await saveSettings({ sheetToken: encryptSecret(token) });
}

// ─── Mensagens do robô ───────────────────────────────────────

export interface BotConfig {
  companyName: string;
  texts: BotTexts;
  /** Só o que o dono mudou (o resto é o padrão). */
  customized: MessageKey[];
  askPhoto: boolean;
}

export async function getBotConfig(): Promise<BotConfig> {
  const s = await getSettings();
  const texts = mergeTexts(s?.botTexts);
  const defaults = defaultTexts();
  return {
    companyName: s?.companyName ?? env.COMPANY_NAME,
    texts,
    customized: (Object.keys(texts) as MessageKey[]).filter((k) => texts[k] !== defaults[k]),
    askPhoto: s?.botAskPhoto ?? true,
  };
}

/** Guarda só o que é diferente do padrão: se o padrão melhorar numa atualização, quem não mexeu recebe o novo. */
export async function saveBotConfig(changes: { texts?: Partial<BotTexts>; askPhoto?: boolean }): Promise<void> {
  const current = mergeTexts((await getSettings())?.botTexts);
  const defaults = defaultTexts();
  const next = { ...current, ...changes.texts };
  const overrides = Object.fromEntries((Object.keys(next) as MessageKey[]).filter((k) => next[k] !== defaults[k]).map((k) => [k, next[k]]));
  await saveSettings({ botTexts: overrides, botAskPhoto: changes.askPhoto });
}
