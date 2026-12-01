import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import path from 'node:path';
import { Router } from 'express';
import { z } from 'zod';
import { AppError } from '../../lib/errors.js';
import { prisma } from '../../lib/prisma.js';
import { sanitizeText } from '../../lib/text.js';
import { CONTENT_TYPE, deleteImage, SAFE_FILE_NAME, saveImage, UPLOADS_DIR } from '../../lib/uploads.js';
import { audit } from '../auditoria/auditoria.service.js';
import { requireAdmin } from '../auth/auth.middleware.js';
import * as conversas from './conversas.service.js';

const id = z.string().min(1).max(40);

const startSchema = z.object({
  name: z
    .string({ error: 'Informe um nome para o cliente de teste' })
    .transform((v) => sanitizeText(v, 80) ?? '')
    .refine((v) => v.length >= 2, 'Informe um nome para o cliente de teste'),
});

const messageSchema = z
  .object({
    text: z
      .string()
      .max(4000)
      .transform((v) => sanitizeText(v, 4000) ?? '')
      .default(''),
    /** Foto em base64 (o painel envia assim; no WhatsApp a foto chega pelo webhook). */
    image: z.string().max(7_500_000).optional(),
  })
  .refine((v) => v.text.length > 0 || v.image, 'Escreva uma mensagem ou envie uma foto');

export const conversasRouter = Router();

// ─── Fotos (só para quem está logado) ────────────────────────

conversasRouter.get('/arquivos/:name', async (req, res) => {
  const name = String(req.params.name);
  // O nome é sempre gerado por nós; qualquer outra coisa (ex.: "../.env") é recusada.
  if (!SAFE_FILE_NAME.test(name)) throw new AppError('Arquivo não encontrado', 404);
  const file = path.join(UPLOADS_DIR, name);
  const info = await stat(file).catch(() => null);
  if (!info?.isFile()) throw new AppError('Arquivo não encontrado', 404);
  res.setHeader('Content-Type', CONTENT_TYPE[name.split('.').pop()!]!);
  res.setHeader('Content-Length', info.size);
  res.setHeader('Cache-Control', 'private, max-age=3600');
  // O painel roda em outra porta neste computador; libera a exibição só para o mesmo site.
  res.setHeader('Cross-Origin-Resource-Policy', 'same-site');
  createReadStream(file).pipe(res);
});

// ─── Simulador do chatbot (só o administrador) ───────────────

conversasRouter.post('/simulador/conversas', requireAdmin, async (req, res) => {
  const { name } = startSchema.parse(req.body);
  res.status(201).json({ conversation: await conversas.startSimulatorConversation(name) });
});

conversasRouter.get('/simulador/conversas/:id', requireAdmin, async (req, res) => {
  const conversation = await conversas.getConversation(id.parse(req.params.id));
  if (conversation.channel !== 'simulador') throw new AppError('Conversa não encontrada', 404);
  res.json({ conversation });
});

conversasRouter.post('/simulador/conversas/:id/mensagens', requireAdmin, async (req, res) => {
  const conversationId = id.parse(req.params.id);
  const { text, image } = messageSchema.parse(req.body);
  // "Falar como cliente" só existe no simulador: nunca numa conversa real do WhatsApp.
  const conversation = await prisma.conversation.findUnique({ where: { id: conversationId }, select: { channel: true } });
  if (conversation?.channel !== 'simulador') throw new AppError('Conversa não encontrada', 404);

  const photoFile = image ? await saveImage(image) : undefined;
  try {
    res.status(201).json(await conversas.receiveClientMessage(conversationId, { text, photoFile }));
  } catch (err) {
    if (photoFile) await deleteImage(photoFile);
    throw err;
  }
});

conversasRouter.delete('/simulador/testes', requireAdmin, async (req, res) => {
  const result = await conversas.clearSimulatorData();
  await audit(req, { action: 'simulador.limpo', details: result });
  res.json(result);
});
