import { Router } from 'express';
import { verifyWebhookSecret } from '../../middlewares/verify-webhook-secret.js';
import { receiveWebhook } from './whatsapp.controller.js';

export const whatsappWebhookRouter = Router();

whatsappWebhookRouter.use(verifyWebhookSecret);
whatsappWebhookRouter.post('/', receiveWebhook);
// Suporte ao modo "webhook by events" da Evolution (ex.: /webhook/whatsapp/messages-upsert)
whatsappWebhookRouter.post('/:event', receiveWebhook);
