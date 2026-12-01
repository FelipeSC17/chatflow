import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { ORIGIN, startTestApi } from './helpers.js';

let api: Awaited<ReturnType<typeof startTestApi>>;
let receive: typeof import('../src/modules/conversas/conversas.service.js').receiveWhatsAppMessage;
let admin = '';
let ana = '';
let beto = '';
let conversationId = '';

const as = (cookie: string) => ({ Cookie: cookie, Origin: ORIGIN });

before(async () => {
  api = await startTestApi();
  const { ensureDefaultTypes } = await import('../src/modules/pedidos/pedidos.service.js');
  await ensureDefaultTypes();
  receive = (await import('../src/modules/conversas/conversas.service.js')).receiveWhatsAppMessage;
  admin = (await api.call('POST', '/api/auth/setup', { name: 'Dona Admin', email: 'dona@teste.com', password: 'senha-forte-123' })).cookie!;
});

after(() => api.close());

// ─── Equipe ──────────────────────────────────────────────────

test('o administrador cadastra atendentes, e eles conseguem entrar', async () => {
  for (const [name, email] of [
    ['Ana Lima', 'ana@teste.com'],
    ['Beto Reis', 'beto@teste.com'],
  ]) {
    const r = await api.call('POST', '/api/equipe', { name, email, role: 'atendente', password: 'senha-forte-456' }, as(admin));
    assert.equal(r.status, 201);
  }
  assert.equal((await api.call('POST', '/api/equipe', { name: 'Outra', email: 'ana@teste.com', role: 'atendente', password: 'senha-forte-456' }, as(admin))).status, 409);
  ana = (await api.call('POST', '/api/auth/login', { email: 'ana@teste.com', password: 'senha-forte-456' })).cookie!;
  beto = (await api.call('POST', '/api/auth/login', { email: 'beto@teste.com', password: 'senha-forte-456' })).cookie!;
  assert.ok(ana && beto);
  assert.equal((await api.call('GET', '/api/equipe', undefined, as(ana))).status, 403, 'atendente não mexe na equipe');
});

test('não dá para remover a si mesmo nem ficar sem administrador', async () => {
  const members = (await api.call('GET', '/api/equipe', undefined, as(admin))).json.members;
  const me = members.find((m: any) => m.role === 'administrador');
  assert.equal((await api.call('DELETE', `/api/equipe/${me.id}`, undefined, as(admin))).status, 422);
  assert.equal((await api.call('PATCH', `/api/equipe/${me.id}`, { role: 'atendente' }, as(admin))).status, 422);
});

// ─── Atendimento ─────────────────────────────────────────────

async function clientSays(text: string) {
  const r = await receive('5511977776666', 'Carla Dias', { text });
  conversationId = r.conversationId;
  return r;
}

test('cliente que pede atendente aparece em "Aguardando" e no aviso da barra lateral', async () => {
  await clientSays('oi');
  await clientSays('1');
  await clientSays('quero falar com um atendente');
  const list = await api.call('GET', '/api/conversas?aba=aguardando', undefined, as(ana));
  assert.equal(list.json.conversations.length, 1);
  const c = list.json.conversations[0];
  assert.equal(c.contact.name, 'Carla Dias');
  assert.equal(c.queue.name, 'Civil', 'a fila é o tipo que o cliente escolheu');
  assert.equal(list.json.counts.aguardando, 1);
  assert.deepEqual((await api.call('GET', '/api/conversas/resumo', undefined, as(ana))).json, { aguardando: 1, minhasSemResposta: 0 });
});

test('o filtro por tipo separa as filas', async () => {
  const types = (await api.call('GET', '/api/tipos', undefined, as(ana))).json.types;
  const eletrica = types.find((t: any) => t.name === 'Elétrica').id;
  const civil = types.find((t: any) => t.name === 'Civil').id;
  assert.equal((await api.call('GET', `/api/conversas?aba=aguardando&tipo=${eletrica}`, undefined, as(ana))).json.conversations.length, 0);
  assert.equal((await api.call('GET', `/api/conversas?aba=aguardando&tipo=${civil}`, undefined, as(ana))).json.conversations.length, 1);
});

test('Ana assume; Beto não consegue responder nem assumir sem forçar', async () => {
  const r = await api.call('POST', `/api/conversas/${conversationId}/assumir`, {}, as(ana));
  assert.equal(r.status, 200);
  assert.equal(r.json.conversation.assignedUser.name, 'Ana Lima');
  assert.match(r.json.conversation.messages.at(-1).content, /Ana Lima assumiu/);

  const blocked = await api.call('POST', `/api/conversas/${conversationId}/assumir`, {}, as(beto));
  assert.equal(blocked.status, 409);
  assert.match(blocked.json.error, /Ana Lima já está atendendo/);
  assert.equal((await api.call('POST', `/api/conversas/${conversationId}/mensagens`, { text: 'Oi!' }, as(beto))).status, 409);
  assert.equal((await api.call('GET', '/api/conversas?aba=minhas', undefined, as(ana))).json.conversations.length, 1);
});

test('sem WhatsApp ligado, a resposta não é gravada como enviada', async () => {
  const r = await api.call('POST', `/api/conversas/${conversationId}/mensagens`, { text: 'Olá, Carla!' }, as(ana));
  assert.equal(r.status, 503);
  const detail = (await api.call('GET', `/api/conversas/${conversationId}`, undefined, as(ana))).json.conversation;
  assert.equal(detail.messages.filter((m: any) => m.role === 'atendente').length, 0);
});

test('com a Ana atendendo, o robô fica calado e a conversa mostra que o cliente espera resposta', async () => {
  const r = await clientSays('alguém aí?');
  assert.deepEqual(
    r.messages.map((m) => m.role),
    ['cliente'],
  );
  assert.deepEqual((await api.call('GET', '/api/conversas/resumo', undefined, as(ana))).json, { aguardando: 0, minhasSemResposta: 1 });
});

test('devolver ao robô: na próxima mensagem ele começa do início', async () => {
  assert.equal((await api.call('POST', `/api/conversas/${conversationId}/devolver`, {}, as(beto))).status, 409, 'Beto não devolve conversa da Ana');
  const r = await api.call('POST', `/api/conversas/${conversationId}/devolver`, {}, as(ana));
  assert.equal(r.json.conversation.status, 'bot');
  const next = await clientSays('bom dia');
  assert.match(next.messages.at(-1)!.content, /Qual é o tipo de serviço/);
});

test('encerrar: a conversa fecha e o cliente que voltar começa outra', async () => {
  await clientSays('atendente por favor');
  const r = await api.call('POST', `/api/conversas/${conversationId}/encerrar`, {}, as(admin));
  assert.equal(r.status, 200);
  assert.equal(r.json.conversation.status, 'encerrada');
  assert.ok(r.json.conversation.closedAt);
  assert.match(r.json.conversation.farewell, /Obrigado pelo contato, Carla/);
  assert.equal((await api.call('POST', `/api/conversas/${conversationId}/mensagens`, { text: 'Oi' }, as(ana))).status, 409);

  const old = conversationId;
  await clientSays('oi de novo');
  assert.notEqual(conversationId, old);
  assert.equal((await api.call('GET', '/api/conversas?aba=encerradas', undefined, as(ana))).json.conversations.length, 1);
});

test('no simulador, a resposta do atendente é gravada (sem WhatsApp)', async () => {
  const sim = (await api.call('POST', '/api/simulador/conversas', { name: 'Teste Sim' }, as(admin))).json.conversation;
  await api.call('POST', `/api/simulador/conversas/${sim.id}/mensagens`, { text: 'atendente' }, as(admin));
  assert.equal((await api.call('GET', '/api/conversas?aba=aguardando', undefined, as(ana))).json.conversations.length, 0, 'simulador fica fora por padrão');
  assert.equal((await api.call('GET', '/api/conversas?aba=aguardando&testes=1', undefined, as(ana))).json.conversations.length, 1);
  const r = await api.call('POST', `/api/conversas/${sim.id}/mensagens`, { text: 'Oi, aqui é a Ana!\nComo posso ajudar?' }, as(ana));
  assert.equal(r.status, 201);
  const last = r.json.conversation.messages.at(-1);
  assert.equal(last.role, 'atendente');
  assert.equal(last.userName, 'Ana Lima');
  assert.equal(last.content, 'Oi, aqui é a Ana!\nComo posso ajudar?');
  // O simulador (visão do cliente) enxerga a resposta.
  const seen = (await api.call('GET', `/api/simulador/conversas/${sim.id}`, undefined, as(admin))).json.conversation.messages.at(-1);
  assert.equal(seen.content, 'Oi, aqui é a Ana!\nComo posso ajudar?');
});

test('remover um atendente devolve as conversas dele para "Aguardando"', async () => {
  const sim = (await api.call('GET', '/api/conversas?aba=minhas&testes=1', undefined, as(ana))).json.conversations[0];
  const members = (await api.call('GET', '/api/equipe', undefined, as(admin))).json.members;
  const anaId = members.find((m: any) => m.email === 'ana@teste.com').id;
  assert.equal((await api.call('DELETE', `/api/equipe/${anaId}`, undefined, as(admin))).status, 200);
  assert.equal((await api.call('GET', '/api/conversas/resumo', undefined, as(ana))).status, 401, 'o login da Ana caiu');
  const waiting = (await api.call('GET', '/api/conversas?aba=aguardando&testes=1', undefined, as(beto))).json.conversations;
  assert.ok(waiting.some((c: any) => c.id === sim.id));
});

// ─── Mensagens rápidas ───────────────────────────────────────

test('mensagens rápidas: o administrador cadastra e toda a equipe vê', async () => {
  assert.equal((await api.call('POST', '/api/mensagens-rapidas', { title: 'Prazo', text: 'Atendemos em até 48 horas.' }, as(beto))).status, 403);
  const created = await api.call('POST', '/api/mensagens-rapidas', { title: 'Prazo', text: 'Olá, {nome}! Atendemos em até 48 horas.' }, as(admin));
  assert.equal(created.status, 201);
  assert.equal((await api.call('POST', '/api/mensagens-rapidas', { title: 'x', text: '' }, as(admin))).status, 400);
  const list = await api.call('GET', '/api/mensagens-rapidas', undefined, as(beto));
  assert.equal(list.json.items[0].title, 'Prazo');
  assert.equal((await api.call('DELETE', `/api/mensagens-rapidas/${created.json.item.id}`, undefined, as(admin))).status, 200);
});
