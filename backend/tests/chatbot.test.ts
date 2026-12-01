import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { INITIAL_STATE, normalize, runBot, type BotContext, type BotState } from '../src/modules/chatbot/chatbot.flow.js';
import { startTestApi } from './helpers.js';

// ─── Roteiro (sem banco) ─────────────────────────────────────

const ctx: BotContext = {
  companyName: 'Empresa Teste',
  contactName: 'Maria Souza',
  types: [
    { id: 't1', name: 'Civil' },
    { id: 't2', name: 'Elétrica' },
    { id: 't3', name: 'Hidráulica' },
  ],
};

/** Manda várias mensagens em sequência e devolve o resultado da última. */
function talk(messages: (string | { text?: string; photoFile: string })[], start: BotState = INITIAL_STATE) {
  let state = start;
  let last = runBot(state, { text: '' }, ctx);
  for (const m of messages) {
    last = runBot(state, typeof m === 'string' ? { text: m } : { text: m.text ?? '', photoFile: m.photoFile }, ctx);
    state = last.state;
  }
  return last;
}

test('normalize tira acento, maiúsculas e pontuação', () => {
  assert.equal(normalize('  Elétrica!! '), 'eletrica');
  assert.equal(normalize('NÃO.'), 'nao');
});

test('a primeira mensagem recebe a saudação com o nome e o menu dos tipos', () => {
  const r = talk(['oi']);
  assert.equal(r.state.step, 'tipo');
  assert.match(r.replies[0]!, /Olá, Maria/);
  assert.match(r.replies[0]!, /\*1\* - Civil/);
  assert.match(r.replies[0]!, /\*3\* - Hidráulica/);
});

test('aceita o tipo pelo número ou pelo nome, com ou sem acento', () => {
  assert.equal(talk(['oi', '2']).state.data.typeName, 'Elétrica');
  assert.equal(talk(['oi', 'hidraulica']).state.data.typeName, 'Hidráulica');
  assert.equal(talk(['oi', 'É elétrica']).state.data.typeName, 'Elétrica');
});

test('opção inexistente repete o menu sem avançar', () => {
  const r = talk(['oi', '9']);
  assert.equal(r.state.step, 'tipo');
  assert.match(r.replies[0]!, /Não entendi/);
});

test('caminho completo sem foto termina pedindo para criar o pedido', () => {
  const r = talk(['oi', '1', 'Porta da sala não fecha', 'Bloco A, sala 12', 'pular']);
  assert.equal(r.state.step, 'confirmar');
  assert.match(r.replies[0]!, /\*Foto:\* sem foto/);
  const done = runBot(r.state, { text: 'sim' }, ctx);
  assert.deepEqual(done.action, {
    kind: 'criar-pedido',
    data: { typeId: 't1', description: 'Porta da sala não fecha', location: 'Bloco A, sala 12', photoFile: undefined },
  });
  assert.equal(done.state.step, 'inicio');
});

test('com foto, o nome do arquivo vai junto no pedido', () => {
  const r = talk(['oi', '3', 'Torneira vazando', 'Copa do 1º andar', { photoFile: 'abc.jpg' }, '1']);
  assert.equal(r.action?.kind, 'criar-pedido');
  assert.equal(r.action?.kind === 'criar-pedido' && r.action.data.photoFile, 'abc.jpg');
});

test('na hora da foto, texto qualquer não avança', () => {
  const r = talk(['oi', '3', 'Torneira vazando', 'Copa', 'como assim?']);
  assert.equal(r.state.step, 'foto');
});

test('foto mandada antes da hora é guardada e não é pedida de novo', () => {
  const r = talk(['oi', '1', { photoFile: 'cedo.jpg' }, 'Rachadura na parede', 'Pátio']);
  assert.equal(r.state.step, 'confirmar');
  assert.equal(r.state.data.photoFile, 'cedo.jpg');
});

test('"corrigir" volta ao menu e "cancelar" encerra sem criar nada', () => {
  const ready = talk(['oi', '1', 'Porta não fecha', 'Sala 2', 'pular']);
  const fix = runBot(ready.state, { text: '2' }, ctx);
  assert.equal(fix.state.step, 'tipo');
  assert.equal(fix.action, undefined);
  const cancel = runBot(ready.state, { text: '3' }, ctx);
  assert.equal(cancel.state.step, 'inicio');
  assert.equal(cancel.action, undefined);
});

test('pedir um atendente passa a conversa para uma pessoa', () => {
  assert.equal(talk(['oi', 'quero falar com um atendente']).action?.kind, 'chamar-atendente');
});

test('a palavra "pessoa" dentro da descrição do defeito não chama atendente', () => {
  const r = talk(['oi', '1', 'Uma pessoa caiu por causa do piso solto']);
  assert.equal(r.action, undefined);
  assert.equal(r.state.step, 'local');
});

test('pedindo o defeito, "quero falar com um atendente" chama uma pessoa', () => {
  assert.equal(talk(['oi', '1', 'quero falar com um atendente']).action?.kind, 'chamar-atendente');
});

test('sem nenhum tipo ativo, o robô chama um atendente', () => {
  assert.equal(runBot(INITIAL_STATE, { text: 'oi' }, { ...ctx, types: [] }).action?.kind, 'chamar-atendente');
});

// ─── Simulador (com banco e rotas) ───────────────────────────

let api: Awaited<ReturnType<typeof startTestApi>>;
let admin = '';
let atendente = '';
let conversationId = '';
let photoFile = '';

const as = (cookie: string) => ({ Cookie: cookie });
// PNG de 1x1 pixel.
const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';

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
  await api.call('DELETE', '/api/simulador/testes', undefined, as(admin));
  await api.close();
});

const send = (body: unknown) => api.call('POST', `/api/simulador/conversas/${conversationId}/mensagens`, body, as(admin));

test('só o administrador usa o simulador', async () => {
  assert.equal((await api.call('POST', '/api/simulador/conversas', { name: 'Cliente' }, as(atendente))).status, 403);
  const r = await api.call('POST', '/api/simulador/conversas', { name: 'Carla Dias' }, as(admin));
  assert.equal(r.status, 201);
  conversationId = r.json.conversation.id;
});

test('conversa completa no simulador cria um pedido de teste com foto', async () => {
  const hello = await send({ text: 'Bom dia' });
  assert.equal(hello.status, 201);
  assert.deepEqual(
    hello.json.messages.map((m: any) => m.role),
    ['cliente', 'bot'],
  );
  await send({ text: '3' });
  await send({ text: 'Torneira da pia vazando sem parar' });
  await send({ text: 'Bloco B, copa do 1º andar' });
  const photo = await send({ image: PNG });
  photoFile = photo.json.messages[0].mediaFile;
  assert.match(photoFile, /^[a-f0-9]{32}\.png$/);
  const done = await send({ text: '1' });
  assert.match(done.json.messages.at(-1).content, /protocolo \*PD-0001\*/);

  const list = await api.call('GET', '/api/pedidos', undefined, as(atendente));
  const pedido = list.json.requests[0];
  assert.equal(pedido.type.name, 'Hidráulica');
  assert.equal(pedido.requesterName, 'Carla Dias');
  assert.equal(pedido.isTest, true);
  assert.equal(pedido.photoFile, photoFile);
  assert.equal(pedido.conversationId, conversationId);
});

test('a foto só abre para quem está logado, e nomes estranhos são recusados', async () => {
  assert.equal((await api.call('GET', `/api/arquivos/${photoFile}`)).status, 401);
  assert.equal((await api.call('GET', `/api/arquivos/${photoFile}`, undefined, as(atendente))).status, 200);
  assert.equal((await api.call('GET', '/api/arquivos/..%2F.env', undefined, as(atendente))).status, 404);
});

test('arquivo que não é imagem é recusado', async () => {
  const r = await send({ image: Buffer.from('<script>alert(1)</script>').toString('base64') });
  assert.equal(r.status, 400);
});

test('depois de pedir um atendente, o robô para de responder', async () => {
  const r = await send({ text: 'quero um atendente' });
  assert.equal(r.json.status, 'humano');
  const next = await send({ text: 'alguém aí?' });
  assert.deepEqual(
    next.json.messages.map((m: any) => m.role),
    ['cliente'],
  );
});

test('limpar os testes apaga conversas, pedidos de teste e fotos', async () => {
  const r = await api.call('DELETE', '/api/simulador/testes', undefined, as(admin));
  assert.equal(r.json.requests, 1);
  assert.equal((await api.call('GET', '/api/pedidos', undefined, as(atendente))).json.requests.length, 0);
  assert.equal((await api.call('GET', `/api/arquivos/${photoFile}`, undefined, as(atendente))).status, 404);
});
