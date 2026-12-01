import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { startTestApi } from './helpers.js';

let api: Awaited<ReturnType<typeof startTestApi>>;
let admin = '';
let atendente = '';
let civil = '';
let pedidoId = '';

const as = (cookie: string) => ({ Cookie: cookie });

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

after(() => api.close());

test('os três tipos pedidos pelo cliente já vêm criados', async () => {
  const r = await api.call('GET', '/api/tipos', undefined, as(atendente));
  assert.deepEqual(
    r.json.types.map((t: any) => t.name),
    ['Civil', 'Elétrica', 'Hidráulica'],
  );
  civil = r.json.types[0].id;
});

test('sem login não se vê nem se cria pedido', async () => {
  assert.equal((await api.call('GET', '/api/pedidos')).status, 401);
  assert.equal((await api.call('POST', '/api/pedidos', {})).status, 401);
});

test('pedido sem defeito é recusado com mensagem clara', async () => {
  const r = await api.call('POST', '/api/pedidos', { typeId: civil, description: '', location: 'Sala 2', requesterName: 'Maria' }, as(atendente));
  assert.equal(r.status, 400);
  assert.match(r.json.error, /defeito/);
});

test('atendente cria um pedido e ele recebe o protocolo PD-0001', async () => {
  const r = await api.call(
    'POST',
    '/api/pedidos',
    {
      typeId: civil,
      description: 'Porta da sala empenada, não fecha',
      location: 'Bloco A, sala 12',
      requesterName: 'Maria Souza',
      requesterPhone: '(11) 98888-7777',
    },
    as(atendente),
  );
  assert.equal(r.status, 201);
  assert.equal(r.json.request.protocol, 'PD-0001');
  assert.equal(r.json.request.status, 'aberto');
  assert.equal(r.json.request.requesterPhone, '5511988887777');
  pedidoId = r.json.request.id;
});

test('a lista filtra por situação e busca (inclusive pelo protocolo)', async () => {
  const count = async (query: string) => (await api.call('GET', `/api/pedidos${query}`, undefined, as(atendente))).json.requests.length;
  const all = await api.call('GET', '/api/pedidos', undefined, as(atendente));
  assert.equal(all.json.requests.length, 1);
  assert.equal(all.json.counts.aberto, 1);
  assert.equal(await count('?status=concluido'), 0);
  assert.equal(await count('?q=empenada'), 1);
  assert.equal(await count('?q=PD-0001'), 1);
  assert.equal(await count('?q=inexistente'), 0);
  assert.equal(await count(`?typeId=${civil}`), 1);
});

test('mudar a situação fica no histórico com o nome de quem mudou', async () => {
  const r = await api.call('PATCH', `/api/pedidos/${pedidoId}`, { status: 'andamento' }, as(atendente));
  assert.equal(r.json.request.status, 'andamento');
  const last = r.json.request.events.at(-1);
  assert.equal(last.kind, 'situacao');
  assert.equal(last.userName, 'Beto Atendente');
  assert.match(last.text, /Aberto → Em andamento/);
});

test('cancelar exige motivo; concluir grava a data de fechamento; reabrir limpa', async () => {
  assert.equal((await api.call('PATCH', `/api/pedidos/${pedidoId}`, { status: 'cancelado' }, as(atendente))).status, 400);
  const done = await api.call('PATCH', `/api/pedidos/${pedidoId}`, { status: 'concluido', note: 'Porta ajustada' }, as(atendente));
  assert.ok(done.json.request.closedAt);
  const reopened = await api.call('PATCH', `/api/pedidos/${pedidoId}`, { status: 'aberto' }, as(atendente));
  assert.equal(reopened.json.request.closedAt, null);
});

test('anotação interna entra no histórico', async () => {
  const r = await api.call('POST', `/api/pedidos/${pedidoId}/notas`, { text: 'Aguardando peça' }, as(atendente));
  assert.equal(r.status, 201);
  assert.equal(r.json.request.events.at(-1).text, 'Aguardando peça');
});

test('só o administrador cria ou apaga tipos, e não aceita nome repetido', async () => {
  assert.equal((await api.call('POST', '/api/tipos', { name: 'Pintura' }, as(atendente))).status, 403);
  const created = await api.call('POST', '/api/tipos', { name: 'Pintura' }, as(admin));
  assert.equal(created.status, 201);
  assert.equal((await api.call('POST', '/api/tipos', { name: 'pintura' }, as(admin))).status, 409);
  assert.equal((await api.call('DELETE', `/api/tipos/${created.json.type.id}`, undefined, as(admin))).status, 200);
});

test('tipo com pedidos não pode ser apagado, e tipo desativado não aceita pedido novo', async () => {
  assert.equal((await api.call('DELETE', `/api/tipos/${civil}`, undefined, as(admin))).status, 409);
  assert.equal((await api.call('PATCH', `/api/tipos/${civil}`, { active: false }, as(admin))).status, 200);
  const r = await api.call('POST', '/api/pedidos', { typeId: civil, description: 'Rachadura na parede', location: 'Pátio', requesterName: 'João' }, as(atendente));
  assert.equal(r.status, 400);
});
