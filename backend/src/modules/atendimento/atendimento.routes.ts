import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../lib/prisma.js';
import { sanitizeText } from '../../lib/text.js';
import { audit } from '../auditoria/auditoria.service.js';
import { requireAdmin } from '../auth/auth.middleware.js';
import * as atendimento from './atendimento.service.js';

const id = z.string().min(1).max(40);

/** Texto de mensagem: mantém as quebras de linha, tira caracteres de controle. */
const messageText = (label: string) =>
  z
    .string({ error: `Escreva ${label}` })
    .max(4000, 'Mensagem muito longa')
    // eslint-disable-next-line no-control-regex
    .transform((v) => v.replace(/[\u0000-\u0009\u000B\u000C\u000E-\u001F\u007F]/g, '').replace(/\r\n?/g, '\n').trim())
    .refine((v) => v.length > 0, `Escreva ${label}`);

const listSchema = z.object({
  aba: z.enum(atendimento.VIEWS).default('aguardando'),
  tipo: id.optional(),
  q: z
    .string()
    .max(80)
    .transform((v) => sanitizeText(v, 80) ?? undefined)
    .optional(),
  testes: z.enum(['1', '0']).optional(),
});

export const atendimentoRouter = Router();

atendimentoRouter.get('/conversas', async (req, res) => {
  const f = listSchema.parse(req.query);
  res.json(await atendimento.listConversations(req.admin!, { view: f.aba, typeId: f.tipo, q: f.q, tests: f.testes === '1' }));
});

atendimentoRouter.get('/conversas/resumo', async (req, res) => {
  res.json(await atendimento.attentionSummary(req.admin!));
});

atendimentoRouter.get('/conversas/:id', async (req, res) => {
  res.json({ conversation: await atendimento.getConversationDetail(id.parse(req.params.id)) });
});

atendimentoRouter.post('/conversas/:id/assumir', async (req, res) => {
  const { forcar } = z.object({ forcar: z.boolean().default(false) }).parse(req.body ?? {});
  res.json({ conversation: await atendimento.assume(id.parse(req.params.id), req.admin!, forcar) });
});

atendimentoRouter.post('/conversas/:id/mensagens', async (req, res) => {
  const { text } = z.object({ text: messageText('a mensagem') }).parse(req.body);
  res.status(201).json({ conversation: await atendimento.reply(id.parse(req.params.id), req.admin!, text) });
});

atendimentoRouter.post('/conversas/:id/devolver', async (req, res) => {
  res.json({ conversation: await atendimento.giveBackToBot(id.parse(req.params.id), req.admin!) });
});

atendimentoRouter.post('/conversas/:id/encerrar', async (req, res) => {
  const { despedida } = z.object({ despedida: messageText('a despedida').optional() }).parse(req.body ?? {});
  res.json({ conversation: await atendimento.close(id.parse(req.params.id), req.admin!, despedida) });
});

// ─── Mensagens rápidas (toda a equipe usa; o administrador cadastra) ───

const quickSchema = z.object({
  title: z
    .string({ error: 'Dê um nome à mensagem' })
    .transform((v) => sanitizeText(v, 60) ?? '')
    .refine((v) => v.length >= 2, 'Dê um nome à mensagem'),
  text: messageText('o texto da mensagem').pipe(z.string().max(1000, 'Mensagem muito longa (máximo de 1000 letras)')),
});

const toQuick = (q: { id: string; title: string; text: string }) => ({ id: q.id, title: q.title, text: q.text });

atendimentoRouter.get('/mensagens-rapidas', async (_req, res) => {
  const items = await prisma.quickReply.findMany({ orderBy: { title: 'asc' } });
  res.json({ items: items.map(toQuick) });
});

atendimentoRouter.post('/mensagens-rapidas', requireAdmin, async (req, res) => {
  const item = await prisma.quickReply.create({ data: quickSchema.parse(req.body) });
  await audit(req, { action: 'mensagem-rapida.criada', target: item.title });
  res.status(201).json({ item: toQuick(item) });
});

atendimentoRouter.put('/mensagens-rapidas/:id', requireAdmin, async (req, res) => {
  const { count } = await prisma.quickReply.updateMany({ where: { id: id.parse(req.params.id) }, data: quickSchema.parse(req.body) });
  if (count === 0) return void res.status(404).json({ error: 'Mensagem não encontrada' });
  res.json({ ok: true });
});

atendimentoRouter.delete('/mensagens-rapidas/:id', requireAdmin, async (req, res) => {
  await prisma.quickReply.deleteMany({ where: { id: id.parse(req.params.id) } });
  await audit(req, { action: 'mensagem-rapida.apagada', target: String(req.params.id) });
  res.json({ ok: true });
});
