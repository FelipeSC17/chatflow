import 'dotenv/config';
import { z } from 'zod';

/**
 * Variáveis de ambiente validadas na inicialização.
 * Se algo estiver faltando ou inválido, o processo encerra na hora
 * em vez de falhar silenciosamente depois.
 */
const booleanFromString = z
  .enum(['true', 'false'])
  .default('true')
  .transform((value) => value === 'true');

const WHATSAPP_KEYS = ['EVOLUTION_API_URL', 'EVOLUTION_API_KEY', 'EVOLUTION_INSTANCE_NAME', 'WEBHOOK_SECRET'] as const;

const envSchema = z
  .object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  PORT: z.coerce.number().int().positive().default(3400),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace']).default('info'),
  // Origens liberadas para o painel (separadas por vírgula)
  CORS_ORIGIN: z.string().default('http://localhost:3100'),
  // Em quem confiar para saber o IP real do visitante (usado no freio de tentativas).
  TRUST_PROXY: z
    .string()
    .default('loopback')
    .transform((v) => (v === 'false' ? false : v === 'true' ? true : /^\d+$/.test(v) ? Number(v) : v)),

  // Segredo interno: criptografa chaves salvas no painel (gerado por scripts/ensure-env.mjs).
  APP_SECRET: z.string().min(32, 'APP_SECRET ausente: rode "npm run dev" (ele gera automaticamente)'),

  DATABASE_URL: z.string().regex(/^postgres(ql)?:\/\//, 'DATABASE_URL deve ser um endereço PostgreSQL (postgresql://...)'),
  COMPANY_NAME: z.string().default('Minha Empresa'),
  TIMEZONE: z
    .string()
    .default('America/Sao_Paulo')
    .refine((tz) => {
      try {
        new Intl.DateTimeFormat('pt-BR', { timeZone: tz });
        return true;
      } catch {
        return false;
      }
    }, 'fuso horário inválido (ex.: America/Sao_Paulo)'),

  // Limite do corpo do webhook (as fotos do WhatsApp chegam dentro dele).
  BODY_LIMIT: z.string().default('12mb'),
  // Integração WhatsApp (opcional): preencha todas ou nenhuma.
  EVOLUTION_API_URL: z
    .string()
    .url()
    .transform((url) => url.replace(/\/+$/, ''))
    .optional(),
  EVOLUTION_API_KEY: z.string().min(1).optional(),
  EVOLUTION_INSTANCE_NAME: z.string().min(1).optional(),
  WEBHOOK_SECRET: z.string().min(32, 'WEBHOOK_SECRET deve ter no mínimo 32 caracteres').optional(),
  WEBHOOK_IGNORE_GROUPS: booleanFromString,
  })
  .superRefine((data, ctx) => {
    const filled = WHATSAPP_KEYS.filter((key) => data[key] !== undefined);
    if (filled.length === 0 || filled.length === WHATSAPP_KEYS.length) return;
    for (const key of WHATSAPP_KEYS) {
      if (data[key] === undefined) {
        ctx.addIssue({ code: 'custom', path: [key], message: 'obrigatória quando a integração com o WhatsApp está ativa' });
      }
    }
  });

// Variáveis vazias no .env contam como não definidas.
const rawEnv = Object.fromEntries(Object.entries(process.env).filter(([, value]) => value !== ''));
const parsed = envSchema.safeParse(rawEnv);

if (!parsed.success) {
  console.error('❌ Variáveis de ambiente inválidas:');
  for (const issue of parsed.error.issues) {
    console.error(`   - ${issue.path.join('.')}: ${issue.message}`);
  }
  process.exit(1);
}

export const env = parsed.data;
export type Env = typeof env;

const { EVOLUTION_API_URL, EVOLUTION_API_KEY, EVOLUTION_INSTANCE_NAME, WEBHOOK_SECRET } = env;

/** Configuração do WhatsApp, ou `null` quando a integração está desativada (só o simulador funciona). */
export const whatsappConfig =
  EVOLUTION_API_URL && EVOLUTION_API_KEY && EVOLUTION_INSTANCE_NAME && WEBHOOK_SECRET
    ? {
        apiUrl: EVOLUTION_API_URL,
        apiKey: EVOLUTION_API_KEY,
        instanceName: EVOLUTION_INSTANCE_NAME,
        webhookSecret: WEBHOOK_SECRET,
        ignoreGroups: env.WEBHOOK_IGNORE_GROUPS,
      }
    : null;

export type WhatsAppConfig = NonNullable<typeof whatsappConfig>;

/** Usado pelos módulos do WhatsApp, que só são montados quando a integração está ativa. */
export function requireWhatsAppConfig(): WhatsAppConfig {
  if (!whatsappConfig) throw new Error('Integração com o WhatsApp não configurada');
  return whatsappConfig;
}
