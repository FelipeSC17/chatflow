import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { runBot, INITIAL_STATE, type BotContext, type BotState } from '../src/modules/chatbot/chatbot.flow.js';
import { defaultTexts, renderText, validateText } from '../src/modules/chatbot/chatbot.messages.js';
import { ORIGIN, startTestApi } from './helpers.js';

// ─── Textos (sem banco) ──────────────────────────────────────

test('sem o nome do cliente, "Olá, {nome}!" vira "Olá!"', () => {
  assert.equal(renderText('Olá, {nome}! Tudo bem?', { nome: 'Maria' }), 'Olá, Maria! Tudo bem?');
  assert.equal(renderText('Olá, {nome}! Tudo bem?', {}), 'Olá! Tudo bem?');
  assert.equal(renderText('Bom dia {nome}, aqui é a {empresa}.', { empresa: 'Predial' }), 'Bom dia, aqui é a Predial.');
});

test('validação: variável que não existe no momento, texto vazio e protocolo obrigatório', () => {
  assert.equal(validateText('saudacao', 'Oi {nome}, bem-vindo à {empresa}'), null);
  assert.match(validateText('saudacao', 'Seu protocolo é {protocolo}')!, /não existe nesse momento/);
  assert.match(validateText('pedir_local', '   ')!, /não pode ficar vazia/);
  assert.match(validateText('confirmacao', 'Pedido registrado!')!, /precisa ter \{protocolo\}/);
  assert.equal(validateText('confirmacao', 'Registrado: {protocolo}'), null);
});

const ctx: BotContext = { companyName: 'Predial Norte', contactName: 'Maria Souza', types: [{ id: 't1', name: 'Civil' }] };

function talk(messages: string[], c: BotContext = ctx) {
  let state: BotState = INITIAL_STATE;
  let last = runBot(state, { text: '' }, c);
  for (const m of messages) {
    last = runBot(state, { text: m }, c);
    state = last.state;
  }
  return last;
}

test('o robô usa o texto que o dono escreveu', () => {
  const texts = { ...defaultTexts(), saudacao: 'Bem-vindo à *{empresa}*, {nome}! Qual serviço?', menu_rodape: 'Digite o número.' };
  const r = talk(['oi'], { ...ctx, texts });
  assert.equal(r.replies[0], 'Bem-vindo à *Predial Norte*, Maria! Qual serviço?\n\n*1* - Civil\n\nDigite o número.');
});

test('com "Pedir foto" desligado, o robô vai do local direto para o resumo', () => {
  const r = talk(['oi', '1', 'Parede com rachadura', 'Pátio'], { ...ctx, askPhoto: false });
  assert.equal(r.state.step, 'confirmar');
  assert.match(r.replies[0]!, /\*Foto:\* sem foto/);
});

// ─── API ─────────────────────────────────────────────────────

let api: Awaited<ReturnType<typeof startTestApi>>;
let admin = '';
let atendente = '';

before(async () => {
  api = await startTestApi();
  const { ensureDefaultTypes } = await import('../src/modules/pedidos/pedidos.service.js');
  const { hashPassword } = await import('../src/lib/crypto.js');
  await ensureDefaultTypes();
  admin = (await api.call('POST', '/api/auth/setup', { name: 'Ana Admin', email: 'ana@teste.com', password: 'senha-forte-123' })).cookie!;
  await api.prisma.user.create({
    data: { name: 'Beto Atendente', email: 'beto@teste.com', role: 'atendente', passwordHash: await hashPassword('senha-forte-456') },
  });
  atendente = (await api.call('POST', '/api/auth/login', { email: 'beto@teste.com', password: 'senha-forte-456' })).cookie!;
});

after(async () => {
  await api.call('DELETE', '/api/simulador/testes', undefined, { Cookie: admin, Origin: ORIGIN });
  await api.close();
});

const as = (cookie: string) => ({ Cookie: cookie, Origin: ORIGIN });

test('só o administrador vê e muda as mensagens', async () => {
  assert.equal((await api.call('GET', '/api/chatbot/mensagens', undefined, as(atendente))).status, 403);
  assert.equal((await api.call('PUT', '/api/chatbot/mensagens', { texts: { saudacao: 'Oi' } }, as(atendente))).status, 403);
  const r = await api.call('GET', '/api/chatbot/mensagens', undefined, as(admin));
  assert.equal(r.status, 200);
  assert.ok(r.json.messages.length >= 20);
  assert.equal(r.json.askPhoto, true);
  assert.ok(r.json.messages.every((m: any) => m.customized === false && m.text === m.default));
});

test('mensagem inválida é recusada e nada é salvo', async () => {
  const bad = await api.call('PUT', '/api/chatbot/mensagens', { texts: { saudacao: 'Olá!', confirmacao: 'Pronto!' } }, as(admin));
  assert.equal(bad.status, 400);
  assert.match(bad.json.error, /protocolo/);
  const r = await api.call('GET', '/api/chatbot/mensagens', undefined, as(admin));
  assert.equal(r.json.messages.find((m: any) => m.key === 'saudacao').customized, false);
  assert.equal((await api.call('PUT', '/api/chatbot/mensagens', { texts: { inventada: 'x' } }, as(admin))).status, 400);
});

test('o texto salvo vale na próxima conversa do simulador, e voltar ao padrão desfaz', async () => {
  const saved = await api.call(
    'PUT',
    '/api/chatbot/mensagens',
    { texts: { saudacao: '  Olá, {nome}!\r\nAqui é a manutenção.  ', confirmacao: 'Anotado! Protocolo {protocolo}.' }, askPhoto: false },
    as(admin),
  );
  assert.equal(saved.status, 200);

  const conv = (await api.call('POST', '/api/simulador/conversas', { name: 'Carla Dias' }, as(admin))).json.conversation;
  const send = async (text: string) => (await api.call('POST', `/api/simulador/conversas/${conv.id}/mensagens`, { text }, as(admin))).json.messages;
  const hello = await send('oi');
  assert.match(hello[1].content, /^Olá, Carla!\nAqui é a manutenção\.\n\n\*1\* - Civil/);
  await send('1');
  await send('Porta não fecha direito');
  const resumo = await send('Sala 12');
  assert.match(resumo[1].content, /Confira o seu pedido/, 'sem pedir foto');
  const done = await send('1');
  assert.equal(done.at(-1).content, 'Anotado! Protocolo PD-0001.');

  const listed = (await api.call('GET', '/api/chatbot/mensagens', undefined, as(admin))).json;
  assert.equal(listed.askPhoto, false);
  assert.deepEqual(listed.messages.filter((m: any) => m.customized).map((m: any) => m.key).sort(), ['confirmacao', 'saudacao']);

  const defaults = Object.fromEntries(listed.messages.map((m: any) => [m.key, m.default]));
  await api.call('PUT', '/api/chatbot/mensagens', { texts: { saudacao: defaults.saudacao } }, as(admin));
  const after = (await api.call('GET', '/api/chatbot/mensagens', undefined, as(admin))).json;
  assert.deepEqual(after.messages.filter((m: any) => m.customized).map((m: any) => m.key), ['confirmacao']);
});
