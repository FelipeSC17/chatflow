import { Router } from 'express';
import { z } from 'zod';
import { env, whatsappConfig } from '../config/env.js';
import { evolutionClient } from '../integrations/evolution/evolution.client.js';
import { AppError } from '../lib/errors.js';
import { sanitizeText } from '../lib/text.js';
import { audit } from '../modules/auditoria/auditoria.service.js';
import { rateLimit } from '../lib/rate-limit.js';
import { verifyOrigin } from '../middlewares/verify-origin.js';
import { requireAdmin, requireStaff } from '../modules/auth/auth.middleware.js';
import { atendimentoRouter } from '../modules/atendimento/atendimento.routes.js';
import { authRouter } from '../modules/auth/auth.routes.js';
import { equipeRouter } from '../modules/equipe/equipe.routes.js';
import { estoqueRouter } from '../modules/estoque/estoque.routes.js';
import { chatbotRouter } from '../modules/chatbot/chatbot.routes.js';
import { conversasRouter } from '../modules/conversas/conversas.routes.js';
import { pedidosRouter } from '../modules/pedidos/pedidos.routes.js';
import { planilhaRouter } from '../modules/planilha/planilha.routes.js';
import { getCompanyInfo, saveCompanyInfo } from '../modules/settings/settings.service.js';
import { osRouter } from '../modules/os/os.routes.js';
import { whatsappWebhookRouter } from '../modules/whatsapp/whatsapp.routes.js';

export const routes = Router();

routes.get('/health', (_req, res) => {
  res.json({ status: 'ok', uptime: Math.round(process.uptime()), timestamp: new Date().toISOString() });
});

// Freio geral contra robôs e abuso: 300 pedidos por minuto por IP (o painel usa bem menos).
routes.use('/api', rateLimit({ windowMs: 60_000, max: 300, message: 'Muitas requisições. Aguarde um minuto.' }));
routes.use('/api', verifyOrigin);

routes.use('/api', authRouter);

// Daqui para baixo, só quem está logado (atendente ou administrador).
routes.use('/api', requireStaff);

/** Dados básicos da empresa para o painel. */
routes.get('/api/empresa', async (_req, res) => {
  res.json({ ...(await getCompanyInfo()), timezone: env.TIMEZONE });
});

routes.put('/api/empresa', requireAdmin, async (req, res) => {
  const optional = (max: number) =>
    z
      .string()
      .optional()
      .transform((v) => sanitizeText(v ?? '', max));
  const info = z
    .object({
      name: z
        .string({ error: 'Informe o nome da empresa' })
        .transform((v) => sanitizeText(v, 60) ?? '')
        .refine((v) => v.length >= 2, 'Informe o nome da empresa'),
      phone: optional(30),
      address: optional(200),
      document: optional(30),
    })
    .parse(req.body);
  // Campo que não veio fica como estava (a tela antiga só mandava o nome).
  const current = await getCompanyInfo();
  await saveCompanyInfo({
    name: info.name,
    phone: req.body?.phone === undefined ? current.phone : info.phone,
    address: req.body?.address === undefined ? current.address : info.address,
    document: req.body?.document === undefined ? current.document : info.document,
  });
  await audit(req, { action: 'empresa.dados-alterados', target: info.name });
  res.json({ ok: true });
});

// ─── Conexão do WhatsApp ─────────────────────────────────────

/** Situação da conexão: todos da equipe veem; só o administrador conecta e desconecta. */
routes.get('/api/whatsapp', async (_req, res) => {
  if (!whatsappConfig) return void res.json({ configured: false, state: 'desativado' });
  const state = await evolutionClient.getConnectionState().catch(() => 'indisponivel');
  res.json({ configured: true, state });
});

routes.post('/api/whatsapp/qrcode', requireAdmin, async (req, res) => {
  if (!whatsappConfig) throw new AppError('O servidor do WhatsApp ainda não foi configurado neste computador', 422);
  const result = await evolutionClient.connect();
  await audit(req, { action: 'whatsapp.qrcode-gerado' });
  res.json(result);
});

routes.post('/api/whatsapp/desconectar', requireAdmin, async (req, res) => {
  if (!whatsappConfig) throw new AppError('O servidor do WhatsApp ainda não foi configurado neste computador', 422);
  await evolutionClient.logout();
  await audit(req, { action: 'whatsapp.desconectado' });
  res.json({ ok: true });
});

routes.use('/api', pedidosRouter);
routes.use('/api', conversasRouter);
routes.use('/api', planilhaRouter);
routes.use('/api', chatbotRouter);
routes.use('/api', atendimentoRouter);
routes.use('/api', equipeRouter);
routes.use('/api', osRouter);
routes.use('/api', estoqueRouter);

// O webhook so existe com a Evolution configurada no .env. Quem prova a origem e o segredo, nao o login.
if (whatsappConfig) {
  routes.use("/webhook/whatsapp", rateLimit({ windowMs: 60_000, max: 600, message: "Muitas requisicoes" }), whatsappWebhookRouter);
}
