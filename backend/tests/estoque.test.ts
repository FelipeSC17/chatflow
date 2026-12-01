import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { ORIGIN, startTestApi } from './helpers.js';

let api: Awaited<ReturnType<typeof startTestApi>>;
let admin = '';
let atendente = '';
let pedido = '';
let fio = '';
let torneira = '';

const as = (cookie: string) => ({ Cookie: cookie, Origin: ORIGIN });
const material = async (id: string) => (await api.call('GET', '/api/materiais', undefined, as(atendente))).json.items.find((m: any) => m.id === id);
const detail = async () => (await api.call('GET', `/api/pedidos/${pedido}`, undefined, as(atendente))).json.request;

before(async () => {
  api = await startTestApi();
  const { ensureDefaultTypes } = await import('../src/modules/pedidos/pedidos.service.js');
  const { hashPassword } = await import('../src/lib/crypto.js');
  await ensureDefaultTypes();
  admin = (await api.call('POST', '/api/auth/setup', { name: 'Dona Admin', email: 'dona@teste.com', password: 'senha-forte-123' })).cookie!;
  await api.prisma.user.create({ data: { name: 'Beto Atendente', email: 'beto@teste.com', role: 'atendente', passwordHash: await hashPassword('senha-forte-456') } });
  atendente = (await api.call('POST', '/api/auth/login', { email: 'beto@teste.com', password: 'senha-forte-456' })).cookie!;
  const tipo = (await api.call('GET', '/api/tipos', undefined, as(atendente))).json.types[0].id;
  pedido = (await api.call('POST', '/api/pedidos', { typeId: tipo, description: 'Tomada queimada', location: 'Sala 2', requesterName: 'Carla' }, as(atendente))).json.request.id;
});

after(() => api.close());

test('só o administrador cadastra material; estoque inicial vira entrada no histórico', async () => {
  assert.equal((await api.call('POST', '/api/materiais', { name: 'Fio 2,5mm', unit: 'm' }, as(atendente))).status, 403);
  const r = await api.call('POST', '/api/materiais', { name: 'Fio 2,5mm', unit: 'm', costCents: 150, priceCents: 300, quantity: '100', minQuantity: '20' }, as(admin));
  assert.equal(r.status, 201, JSON.stringify(r.json));
  fio = r.json.item.id;
  assert.equal(r.json.item.quantity, 100);
  torneira = (await api.call('POST', '/api/materiais', { name: 'Torneira 1/2"', unit: 'un', costCents: 2500, priceCents: 4500, quantity: 2 }, as(admin))).json.item.id;
  const mov = (await api.call('GET', `/api/movimentos?material=${fio}`, undefined, as(atendente))).json.items;
  assert.equal(mov[0].kind, 'entrada');
  assert.equal(mov[0].note, 'Estoque inicial');
});

test('usar material no pedido baixa o estoque e soma no valor (com "2,5" escrito com vírgula)', async () => {
  const r = await api.call('POST', `/api/pedidos/${pedido}/materiais`, { materialId: fio, quantity: '12,5' }, as(atendente));
  assert.equal(r.status, 201, JSON.stringify(r.json));
  assert.equal((await material(fio)).quantity, 87.5);
  const d = await detail();
  assert.equal(d.materials[0].name, 'Fio 2,5mm');
  assert.equal(d.materials[0].subtotalCents, 3750);
  assert.equal(d.materialsCents, 3750);
  assert.equal(d.totalCents, 3750);
  assert.match(d.events.at(-1).text, /Material usado: 12,5 m de Fio 2,5mm/);
});

test('não deixa usar mais do que há no estoque', async () => {
  const r = await api.call('POST', `/api/pedidos/${pedido}/materiais`, { materialId: torneira, quantity: 3 }, as(atendente));
  assert.equal(r.status, 409);
  assert.match(r.json.error, /Estoque insuficiente de Torneira.*há 2 un/);
  assert.equal((await material(torneira)).quantity, 2);
});

test('mudar o preço depois não altera o que já foi usado', async () => {
  await api.call('PUT', `/api/materiais/${fio}`, { name: 'Fio 2,5mm', unit: 'm', costCents: 150, priceCents: 999, minQuantity: 20 }, as(admin));
  assert.equal((await detail()).materials[0].unitPriceCents, 300);
});

test('tirar o material do pedido devolve ao estoque', async () => {
  await api.call('POST', `/api/pedidos/${pedido}/materiais`, { materialId: torneira, quantity: 2 }, as(atendente));
  assert.equal((await material(torneira)).quantity, 0);
  const item = (await detail()).materials.find((m: any) => m.name.startsWith('Torneira'));
  assert.equal((await api.call('DELETE', `/api/pedidos/${pedido}/materiais/${item.id}`, undefined, as(atendente))).status, 200);
  assert.equal((await material(torneira)).quantity, 2);
  const mov = (await api.call('GET', `/api/movimentos?material=${torneira}`, undefined, as(atendente))).json.items;
  assert.deepEqual(
    mov.map((m: any) => m.kind),
    ['estorno', 'saida', 'entrada'],
  );
  assert.equal(mov[0].protocol, 'PD-0001');
});

test('entrada soma; ajuste corrige para o que foi contado; abaixo do mínimo avisa', async () => {
  await api.call('POST', `/api/materiais/${torneira}/movimentos`, { kind: 'entrada', quantity: 10, note: 'Nota 123' }, as(admin));
  assert.equal((await material(torneira)).quantity, 12);
  await api.call('POST', `/api/materiais/${fio}/movimentos`, { kind: 'ajuste', quantity: 15 }, as(admin));
  const f = await material(fio);
  assert.equal(f.quantity, 15);
  assert.equal(f.low, true, '15 m com mínimo de 20 m');
  assert.equal((await api.call('POST', `/api/materiais/${fio}/movimentos`, { kind: 'entrada', quantity: 5 }, as(atendente))).status, 403);
});

test('mão de obra e faturamento: só o administrador muda', async () => {
  assert.equal((await api.call('PATCH', `/api/pedidos/${pedido}`, { laborCents: 8000 }, as(atendente))).status, 403);
  const r = await api.call('PATCH', `/api/pedidos/${pedido}`, { laborCents: 8000 }, as(admin));
  assert.equal(r.json.request.totalCents, 3750 + 8000);
  assert.match(r.json.request.events.at(-1).text, /Mão de obra: R\$\s?80,00/);
});

test('relatório de faturamento: só pedidos concluídos, com totais por situação', async () => {
  assert.equal((await api.call('GET', '/api/faturamento', undefined, as(atendente))).status, 403);
  assert.equal((await api.call('GET', '/api/faturamento', undefined, as(admin))).json.summary.count, 0, 'ainda não concluído');

  await api.call('PATCH', `/api/pedidos/${pedido}`, { status: 'concluido' }, as(atendente));
  let rel = (await api.call('GET', '/api/faturamento', undefined, as(admin))).json;
  assert.equal(rel.summary.count, 1);
  assert.equal(rel.summary.totalCents, 11750);
  assert.equal(rel.summary.pendenteCents, 11750);
  assert.equal(rel.summary.costCents, Math.round(12.5 * 150));

  const pago = await api.call('PATCH', `/api/pedidos/${pedido}`, { billingStatus: 'pago' }, as(admin));
  assert.ok(pago.json.request.paidAt);
  assert.ok(pago.json.request.billedAt);
  rel = (await api.call('GET', '/api/faturamento?situacao=pago', undefined, as(admin))).json;
  assert.equal(rel.summary.pagoCents, 11750);
  assert.equal((await api.call('GET', '/api/faturamento?de=2000-01-01&ate=2000-01-31', undefined, as(admin))).json.summary.count, 0);
});

test('pedido cancelado não recebe material', async () => {
  const tipo = (await api.call('GET', '/api/tipos', undefined, as(atendente))).json.types[0].id;
  const outro = (await api.call('POST', '/api/pedidos', { typeId: tipo, description: 'Porta empenada', location: 'Sala 3', requesterName: 'Rui' }, as(atendente))).json.request.id;
  await api.call('PATCH', `/api/pedidos/${outro}`, { status: 'cancelado', note: 'Duplicado' }, as(atendente));
  assert.equal((await api.call('POST', `/api/pedidos/${outro}/materiais`, { materialId: torneira, quantity: 1 }, as(atendente))).status, 409);
});
