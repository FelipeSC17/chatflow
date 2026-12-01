import type { ZodType } from 'zod';

export const API_URL = (process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3400').replace(/\/+$/, '');

const DEFAULT_TIMEOUT_MS = 8_000;

export const SESSION_EXPIRED_EVENT = 'sessao-expirada';

export class ApiError extends Error {
  constructor(
    message: string,
    public readonly status?: number,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

function withTimeout(signal?: AbortSignal | null): AbortSignal {
  const timeout = AbortSignal.timeout(DEFAULT_TIMEOUT_MS);
  return signal ? AbortSignal.any([signal, timeout]) : timeout;
}

/**
 * Chamada ao backend com timeout e validação da resposta.
 * Todo dado que chega da API passa por um schema Zod antes de ir para a tela,
 * então um formato inesperado vira erro tratado em vez de quebrar o componente.
 */
async function request<T>(path: string, schema: ZodType<T>, init: RequestInit = {}): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${API_URL}${path}`, {
      // Envia o cookie de login do painel.
      credentials: 'include',
      ...init,
      headers: { Accept: 'application/json', ...(init.body ? { 'Content-Type': 'application/json' } : {}), ...init.headers },
      signal: withTimeout(init.signal),
    });
  } catch (err) {
    if (init.signal?.aborted) throw err;
    throw new ApiError('Não foi possível conectar ao servidor');
  }

  const body: unknown = await response.json().catch(() => null);

  if (!response.ok) {
    // Login expirou no meio do uso: avisa o painel para voltar à tela de entrada.
    if (response.status === 401 && !path.startsWith('/api/auth/') && typeof window !== 'undefined') {
      window.dispatchEvent(new Event(SESSION_EXPIRED_EVENT));
    }
    // O backend devolve { error: "mensagem amigável" }
    const message =
      body && typeof body === 'object' && 'error' in body && typeof body.error === 'string'
        ? body.error
        : `Erro ${response.status} ao acessar o servidor`;
    throw new ApiError(message, response.status);
  }

  const parsed = schema.safeParse(body);
  if (!parsed.success) throw new ApiError('Resposta do servidor em formato inesperado');
  return parsed.data;
}

export function apiGet<T>(path: string, schema: ZodType<T>, init?: RequestInit): Promise<T> {
  return request(path, schema, { ...init, method: 'GET' });
}

export function apiSend<T>(
  method: 'POST' | 'PATCH' | 'PUT' | 'DELETE',
  path: string,
  body: unknown,
  schema: ZodType<T>,
): Promise<T> {
  return request(path, schema, { method, body: JSON.stringify(body ?? {}) });
}
