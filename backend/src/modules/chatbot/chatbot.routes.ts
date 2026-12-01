import { Router } from 'express';
import { z } from 'zod';
import { AppError } from '../../lib/errors.js';
import { audit } from '../auditoria/auditoria.service.js';
import { requireAdmin } from '../auth/auth.middleware.js';
import { getBotConfig, saveBotConfig } from '../settings/settings.service.js';
import { isMessageKey, MAX_MESSAGE_LENGTH, MESSAGE_DEFS, validateText, VARIABLES, type BotTexts, type MessageKey } from './chatbot.messages.js';

/** Tira caracteres de controle, mas mantém as quebras de linha (o texto do WhatsApp usa muito). */
const cleanMessage = (value: string) =>
  value
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u0009\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .replace(/\r\n?/g, '\n')
    .trim();

const saveSchema = z.object({
  texts: z.record(z.string(), z.string().max(MAX_MESSAGE_LENGTH + 200)).optional(),
  askPhoto: z.boolean().optional(),
});

export const chatbotRouter = Router();

/** Tudo o que a tela de mensagens precisa: a lista, os padrões, o que está valendo e as variáveis. */
chatbotRouter.get('/chatbot/mensagens', requireAdmin, async (_req, res) => {
  const config = await getBotConfig();
  res.json({
    messages: MESSAGE_DEFS.map((d) => ({ ...d, default: d.text, text: config.texts[d.key], customized: config.customized.includes(d.key) })),
    variables: VARIABLES,
    askPhoto: config.askPhoto,
    companyName: config.companyName,
  });
});

chatbotRouter.put('/chatbot/mensagens', requireAdmin, async (req, res) => {
  const body = saveSchema.parse(req.body);
  const texts: Partial<BotTexts> = {};
  for (const [key, raw] of Object.entries(body.texts ?? {})) {
    if (!isMessageKey(key)) throw new AppError('Mensagem desconhecida', 400);
    const text = cleanMessage(raw);
    const problem = validateText(key, text);
    if (problem) throw new AppError(problem, 400, { key });
    texts[key as MessageKey] = text;
  }
  await saveBotConfig({ texts, askPhoto: body.askPhoto });
  await audit(req, { action: 'chatbot.mensagens-alteradas', details: { mensagens: Object.keys(texts), pedirFoto: body.askPhoto } });
  res.json({ ok: true });
});
