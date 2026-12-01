import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { normalizeMessage } from '../src/modules/whatsapp/message.parser.js';
import { startTestApi } from './helpers.js';

let api: Awaited<ReturnType<typeof startTestApi>>;
let receive: typeof import('../src/modules/conversas/conversas.service.js').receiveWhatsAppMessage;
let admin = '';

before(async () => {
  api = await startTestApi();
  const { ensureDefaultTypes } = await import('../src/modules/pedidos/pedidos.service.js');
  await ensureDefaultTypes();
  receive = (await import('../src/modules/conversas/conversas.service.js')).receiveWhatsAppMessage;
  admin = (await api.call('POST', '/api/auth/setup', { name: 'Ana Admin', email: 'ana@teste.com', password: 'senha-forte-123' })).cookie!;
});

after(() => api.close());

const lastBot = (r: Awaited<ReturnType<typeof receive>>) => r.messages.filter((m) => m.role === 'bot').at(-1)?.content ?? '';

test('a mensagem do WhatsApp é lida com telefone, nome e texto', () => {
  const m = normalizeMessage('chatflow', {
    key: { remoteJid: '5511988887777@s.whatsapp.net', fromMe: false, id: 'ABC' },
    pushName: 'João Lima',
    message: { conversation: 'Bom dia' },
    messageType: 'conversation',
    messageTimestamp: 1_800_000_000,
  });
  assert.equal(m.phone, '5511988887777');
  assert.equal(m.contactName, 'João Lima');
  assert.equal(m.text, 'Bom dia');
  assert.equal(m.direction, 'inbound');
});

test('foto com legenda é reconhecida como imagem e mantém a legenda', () => {
  const m = normalizeMessage('chatflow', {
    key: { remoteJid: '5511988887777@s.whatsapp.net', fromMe: false, id: 'DEF' },
    message: { imageMessage: { caption: 'olha o vazamento' }, base64: 'AAAA' },
    messageType: 'imageMessage',
  });
  assert.equal(m.type, 'image');
  assert.equal(m.text, 'olha o vazamento');
});

test('conversa pelo WhatsApp cria o contato e um pedido de verdade (não é teste)', async () => {
  const hello = await receive('5511988887777', 'João Lima', { text: 'oi' });
  assert.match(lastBot(hello), /Olá, João/);
  await receive('5511988887777', 'João Lima', { text: '2' });
  await receive('5511988887777', 'João Lima', { text: 'Disjuntor desarmando toda hora' });
  await receive('5511988887777', 'João Lima', { text: 'Quadro do 3º andar' });
  await receive('5511988887777', 'João Lima', { text: 'pular' });
  const done = await receive('5511988887777', 'João Lima', { text: 'sim' });
  assert.match(lastBot(done), /protocolo \*PD-0001\*/);

  const pedido = (await api.call('GET', '/api/pedidos', undefined, { Cookie: admin })).json.requests[0];
  assert.equal(pedido.type.name, 'Elétrica');
  assert.equal(pedido.requesterName, 'João Lima');
  assert.equal(pedido.requesterPhone, '5511988887777');
  assert.equal(pedido.source, 'whatsapp');
  assert.equal(pedido.isTest, false);
});

test('o mesmo número sem o nono dígito cai na mesma conversa', async () => {
  const again = await receive('551188887777', 'João Lima', { text: 'oi de novo' });
  assert.equal(await api.prisma.contact.count(), 1);
  assert.equal(await api.prisma.conversation.count(), 1);
  assert.match(lastBot(again), /Qual é o tipo de serviço/);
});

test('áudio recebe um aviso e não avança o roteiro', async () => {
  const r = await receive('5511988887777', 'João Lima', { text: '[O cliente enviou um áudio]', unsupported: 'midia_nao_suportada' });
  assert.match(lastBot(r), /só consigo ler \*texto\* e \*fotos\*/);
  const conversation = await api.prisma.conversation.findFirstOrThrow();
  assert.equal(conversation.botStep, 'tipo');
});

test('conversa que ficou com atendente volta para o robô depois de 2 horas parada', async () => {
  await receive('5511988887777', 'João Lima', { text: 'quero um atendente' });
  const silent = await receive('5511988887777', 'João Lima', { text: 'oi?' });
  assert.equal(lastBot(silent), '');
  await api.prisma.conversation.updateMany({ data: { lastMessageAt: new Date(Date.now() - 3 * 60 * 60 * 1000) } });
  const back = await receive('5511988887777', 'João Lima', { text: 'bom dia' });
  assert.match(lastBot(back), /Qual é o tipo de serviço/);
});

test('o nome da empresa salvo no painel aparece na saudação do robô', async () => {
  assert.equal((await api.call('PUT', '/api/empresa', { name: 'Predial Norte' }, { Cookie: admin, Origin: 'http://painel.teste' })).status, 200);
  const r = await receive('5521977776666', 'Bia', { text: 'olá' });
  assert.match(lastBot(r), /atendimento da \*Predial Norte\*/);
});

test('sem a Evolution configurada, o painel informa que o WhatsApp está desativado', async () => {
  const r = await api.call('GET', '/api/whatsapp', undefined, { Cookie: admin });
  assert.deepEqual(r.json, { configured: false, state: 'desativado' });
  assert.equal((await api.call('POST', '/api/whatsapp/qrcode', {}, { Cookie: admin, Origin: 'http://painel.teste' })).status, 422);
});
