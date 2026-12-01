import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { ORIGIN, startTestApi } from './helpers.js';

let api: Awaited<ReturnType<typeof startTestApi>>;
let admin = '';
let atendente = '';
let civil = '';
let pedido = '';
let joao = '';

const as = (cookie: string) => ({ Cookie: cookie, Origin: ORIGIN });

before(async () => {
  api = await startTestApi();
  const { ensureDefaultTypes } = await import('../src/modules/pedidos/pedidos.service.js');
  const { hashPassword } = await import('../src/lib/crypto.js');
  await ensureDefaultTypes();
  admin = (await api.call('POST', '/api/auth/setup', { name: 'Dona Admin', email: 'dona@teste.com', password: 'senha-forte-123' })).cookie!;
  await api.prisma.user.create({ data: { name: 'Beto Atendente', email: 'beto@teste.com', role: 'atendente', passwordHash: await hashPassword('senha-forte-456') } });
  atendente = (await api.call('POST', '/api/auth/login', { email: 'beto@teste.com', password: 'senha-forte-456' })).cookie!;
  civil = (await api.call('GET', '/api/tipos', undefined, as(atendente))).json.types[0].id;
  pedido = (
    await api.call(
      'POST',
      '/api/pedidos',
      { typeId: civil, description: 'Porta empenada', location: 'Bloco A, sala 3', requesterName: 'Carla Dias', requesterPhone: '11977776666' },
      as(atendente),
    )
  ).json.request.id;
});

after(() => api.close());

test('técnicos: o administrador cadastra; telefone é conferido', async () => {
  assert.equal((await api.call('POST', '/api/tecnicos', { name: 'João' }, as(atendente))).status, 403);
  assert.equal((await api.call('POST', '/api/tecnicos', { name: 'João', phone: '123' }, as(admin))).status, 400);
  const r = await api.call('POST', '/api/tecnicos', { name: 'João Pedreiro', phone: '(11) 96666-5555', role: 'Pedreiro' }, as(admin));
  assert.equal(r.status, 201);
  assert.equal(r.json.item.phone, '5511966665555');
  joao = r.json.item.id;
  assert.equal((await api.call('GET', '/api/tecnicos', undefined, as(atendente))).json.items.length, 1);
});

test('o pedido recebe técnico, data prevista e instruções, e tudo fica no histórico', async () => {
  const r = await api.call(
    'PATCH',
    `/api/pedidos/${pedido}`,
    { technicianId: joao, scheduledAt: '2026-11-12T14:30:00-03:00', instructions: 'Levar plaina.\nFalar com a portaria.' },
    as(atendente),
  );
  assert.equal(r.status, 200, JSON.stringify(r.json));
  assert.equal(r.json.request.technician.name, 'João Pedreiro');
  assert.equal(r.json.request.scheduledAt, '2026-11-12T17:30:00.000Z');
  assert.equal(r.json.request.instructions, 'Levar plaina.\nFalar com a portaria.');
  const texts = r.json.request.events.map((e: any) => e.text);
  assert.ok(texts.includes('Técnico responsável: João Pedreiro'));
  assert.ok(texts.includes('Data prevista: 12/11/2026, 14:30') || texts.some((t: string) => t.startsWith('Data prevista: 12/11/2026')));
});

test('técnico desativado não pode ser escolhido e técnico com pedido não pode ser apagado', async () => {
  const maria = (await api.call('POST', '/api/tecnicos', { name: 'Maria Eletricista' }, as(admin))).json.item.id;
  await api.call('PUT', `/api/tecnicos/${maria}`, { name: 'Maria Eletricista', active: false }, as(admin));
  assert.equal((await api.call('PATCH', `/api/pedidos/${pedido}`, { technicianId: maria }, as(atendente))).status, 400);
  assert.equal((await api.call('DELETE', `/api/tecnicos/${joao}`, undefined, as(admin))).status, 409);
  assert.equal((await api.call('DELETE', `/api/tecnicos/${maria}`, undefined, as(admin))).status, 200);
});

test('dados da empresa para o cabeçalho da OS', async () => {
  const r = await api.call('PUT', '/api/empresa', { name: 'Predial Norte', phone: '(11) 3333-4444', address: 'Rua das Flores, 100', document: '12.345.678/0001-90' }, as(admin));
  assert.equal(r.status, 200);
  // Mudar só o nome não apaga o resto.
  await api.call('PUT', '/api/empresa', { name: 'Predial Norte Ltda' }, as(admin));
  const empresa = (await api.call('GET', '/api/empresa', undefined, as(atendente))).json;
  assert.equal(empresa.name, 'Predial Norte Ltda');
  assert.equal(empresa.address, 'Rua das Flores, 100');
});

test('a OS traz a empresa e os pedidos pedidos, na ordem', async () => {
  const outro = (await api.call('POST', '/api/pedidos', { typeId: civil, description: 'Rachadura na parede', location: 'Pátio', requesterName: 'Rui' }, as(atendente))).json.request.id;
  const r = await api.call('GET', `/api/os?ids=${outro},${pedido}`, undefined, as(atendente));
  assert.equal(r.status, 200);
  assert.equal(r.json.company.name, 'Predial Norte Ltda');
  assert.deepEqual(
    r.json.orders.map((o: any) => o.protocol),
    ['PD-0002', 'PD-0001'],
  );
  assert.equal(r.json.orders[1].technician.name, 'João Pedreiro');
  assert.equal(r.json.orders[1].events, undefined);
  assert.equal((await api.call('GET', '/api/os?ids=naoexiste', undefined, as(atendente))).status, 404);
  assert.equal((await api.call('GET', '/api/os', undefined, as(atendente))).status, 400);
  assert.equal((await api.call('GET', `/api/os?ids=${pedido}`)).status, 401);
});

test('imprimir registra no histórico de cada pedido', async () => {
  const r = await api.call('POST', '/api/os/impressa', { ids: [pedido] }, as(atendente));
  assert.equal(r.json.registered, 1);
  const detail = (await api.call('GET', `/api/pedidos/${pedido}`, undefined, as(atendente))).json.request;
  assert.equal(detail.events.at(-1).text, 'Ordem de serviço impressa');
  assert.equal(detail.events.at(-1).userName, 'Beto Atendente');
});
