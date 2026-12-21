import { requireWhatsAppConfig } from '../../config/env.js';
import { AppError } from '../../lib/errors.js';
import { logger } from '../../lib/logger.js';

const log = logger.child({ module: 'evolution-client' });
const DEFAULT_TIMEOUT_MS = 15_000;

/**
 * Cliente HTTP mínimo para a Evolution API (v2).
 * Usado para enviar as respostas do chatbot e dos atendentes e consultar o estado da conexão.
 * Docs: https://doc.evolution-api.com
 */
async function request<T>(method: 'GET' | 'POST' | 'DELETE', path: string, body?: unknown): Promise<T> {
  const { apiUrl, apiKey } = requireWhatsAppConfig();
  const url = `${apiUrl}${path}`;

  let response: Response;
  try {
    response = await fetch(url, {
      method,
      headers: { 'Content-Type': 'application/json', apikey: apiKey },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(DEFAULT_TIMEOUT_MS),
    });
  } catch (err) {
    // Evolution desligada, fora da rede ou demorando demais.
    log.error({ err, path }, 'Evolution API fora do ar');
    throw new AppError('O servidor do WhatsApp (Evolution API) não respondeu', 503);
  }

  if (!response.ok) {
    const detail = await response.text().catch(() => '');
    log.error({ status: response.status, path, detail: detail.slice(0, 500) }, 'Erro na Evolution API');
    throw new AppError('Falha na comunicação com a Evolution API', 502);
  }

  return (await response.json()) as T;
}

const instancePath = () => encodeURIComponent(requireWhatsAppConfig().instanceName);

export const evolutionClient = {
  /** Envia uma mensagem de texto. `number` no formato internacional, ex.: 5511999999999. */
  sendText(number: string, text: string) {
    return request<unknown>('POST', `/message/sendText/${instancePath()}`, {
      number: number.replace(/\D/g, ''),
      text,
    });
  },

  /** Baixa a mídia de uma mensagem (usado quando a foto não veio dentro do webhook). */
  async getMediaBase64(messageId: string): Promise<string | null> {
    const data = await request<{ base64?: string }>('POST', `/chat/getBase64FromMediaMessage/${instancePath()}`, {
      message: { key: { id: messageId } },
      convertToMp4: false,
    });
    return data.base64 ?? null;
  },

  /** Pede o QR Code para ligar o número da empresa. Já conectado, não vem QR Code. */
  async connect(): Promise<{ qrcode: string | null; pairingCode: string | null }> {
    const data = await request<{ base64?: string; pairingCode?: string | null }>(
      'GET',
      `/instance/connect/${instancePath()}`,
    );
    return { qrcode: data.base64 ?? null, pairingCode: data.pairingCode ?? null };
  },

  /** Desliga o número da empresa (como "sair" em Aparelhos conectados). Depois, é só gerar outro QR Code. */
  async logout(): Promise<void> {
    await request<unknown>('DELETE', `/instance/logout/${instancePath()}`);
  },

  /** Estado da conexão do WhatsApp (open | close | connecting). */
  async getConnectionState(): Promise<string> {
    const data = await request<{ instance?: { state?: string } }>(
      'GET',
      `/instance/connectionState/${instancePath()}`,
    );
    return data.instance?.state ?? 'unknown';
  },
};
