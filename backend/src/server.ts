import { createApp } from './app.js';
import { env, whatsappConfig } from './config/env.js';
import { logger } from './lib/logger.js';
import { prisma } from './lib/prisma.js';
import { startSessionCleanup } from './modules/auth/auth.service.js';
import { ensureDefaultTypes } from './modules/pedidos/pedidos.service.js';
import { startSheetSync } from './modules/planilha/planilha.google.js';
import { startWhatsAppBridge } from './modules/whatsapp/whatsapp.bridge.js';

startWhatsAppBridge();

const app = createApp();

const server = app.listen(env.PORT, () => {
  logger.info(`🚀 Chatflow: API rodando na porta ${env.PORT} (${env.NODE_ENV})`);
  logger.info(whatsappConfig ? '📩 WhatsApp ligado: POST /webhook/whatsapp' : '💬 WhatsApp desligado: só o simulador do chatbot');
});

startSessionCleanup();
startSheetSync();
ensureDefaultTypes().catch((err) => logger.error({ err }, 'Falha ao criar os tipos de serviço padrão'));

/** Encerra conexões abertas antes de sair. */
function shutdown(signal: string): void {
  logger.info({ signal }, 'Encerrando servidor...');
  server.close(async () => {
    await prisma.$disconnect();
    logger.info('Servidor encerrado');
    process.exit(0);
  });
  setTimeout(() => process.exit(1), 10_000).unref();
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));

process.on('unhandledRejection', (reason) => {
  logger.error({ reason }, 'Promise rejeitada sem tratamento');
});
process.on('uncaughtException', (err) => {
  logger.fatal({ err }, 'Exceção não capturada');
  process.exit(1);
});
