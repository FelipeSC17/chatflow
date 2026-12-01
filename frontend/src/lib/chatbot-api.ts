import { z } from 'zod';
import { apiGet, apiSend } from './api';

const messageSchema = z.object({
  key: z.string(),
  group: z.enum(['inicio', 'coleta', 'foto', 'resumo', 'avisos']),
  label: z.string(),
  when: z.string(),
  text: z.string(),
  default: z.string(),
  vars: z.array(z.string()),
  required: z.array(z.string()).optional(),
  customized: z.boolean(),
});
export type BotMessage = z.infer<typeof messageSchema>;

const configSchema = z.object({
  messages: z.array(messageSchema),
  variables: z.record(z.string(), z.string()),
  askPhoto: z.boolean(),
  companyName: z.string(),
});
export type BotMessagesConfig = z.infer<typeof configSchema>;

export const chatbotApi = {
  messages: () => apiGet('/api/chatbot/mensagens', configSchema),
  save: (input: { texts?: Record<string, string>; askPhoto?: boolean }) => apiSend('PUT', '/api/chatbot/mensagens', input, z.object({ ok: z.boolean() })),
};

export const MAX_MESSAGE_LENGTH = 1000;

/** Mesma regra do servidor: troca {variáveis}; sem valor, some junto com a vírgula ou o espaço antes. */
export function renderText(template: string, values: Record<string, string | undefined>): string {
  return template
    .replace(/(,\s*|\s+)?\{(\w+)\}/g, (match, before: string | undefined, name: string) => {
      if (!(name in values)) return match;
      const value = values[name];
      return value ? `${before ?? ''}${value}` : '';
    })
    .replace(/[ \t]+\n/g, '\n')
    .trim();
}

/** Mesma validação do servidor, para avisar enquanto a pessoa digita. */
export function validateText(message: BotMessage, text: string): string | null {
  if (!text.trim()) return 'A mensagem não pode ficar vazia.';
  if (text.length > MAX_MESSAGE_LENGTH) return `Passou de ${MAX_MESSAGE_LENGTH} letras.`;
  const used = [...text.matchAll(/\{([^{}\s]+)\}/g)].map((m) => m[1]!);
  const unknown = used.find((v) => !message.vars.includes(v));
  if (unknown) return `{${unknown}} não existe nesse momento da conversa.`;
  const missing = message.required?.find((v) => !used.includes(v));
  if (missing) return `Precisa ter {${missing}}.`;
  return null;
}
