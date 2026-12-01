import assert from 'node:assert/strict';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { after, before, test } from 'node:test';
import ExcelJS from 'exceljs';
import { ORIGIN, startTestApi } from './helpers.js';

let api: Awaited<ReturnType<typeof startTestApi>>;
let admin = '';
let atendente = '';
let civil = '';
let eletrica = '';

const as = (cookie: string, extra: Record<string, string> = {}) => ({ Cookie: cookie, Origin: ORIGIN, ...extra });

async function newRequest(typeId: string, description: string, extra: Record<string, unknown> = {}) {
  const r = await api.call(
    'POST',
    '/api/pedidos',
    { typeId, description, location: 'Bloco A, sala 1', requesterName: 'Cliente Teste', requesterPhone: '11988887777', ...extra },
    as(atendente),
  );
  assert.equal(r.status, 201, JSON.stringify(r.json));
  return r.json.request;
}

async function downloadExcel(query = '') {
  const res = await fetch(`${api.base}/api/planilha/excel${query}`, { headers: { Cookie: atendente } });
  const workbook = new ExcelJS.Workbook();
  if (res.ok) await workbook.xlsx.load(Buffer.from(await res.arrayBuffer()) as never);
  return { res, workbook, total: Number(res.headers.get('x-total-pedidos')) };
}

before(async () => {
  api = await startTestApi();
  const { ensureDefaultTypes } = await import('../src/modules/pedidos/pedidos.service.js');
  const { hashPassword } = await import('../src/lib/crypto.js');
  await ensureDefaultTypes();
  admin = (await api.call('POST', '/api/auth/setup', { name: 'Ana Admin', email: 'ana@teste.com', password: 'senha-forte-123' })).cookie!;
  await api.prisma.user.create({
    data: { name: 'Pati Planejadora', email: 'pati@teste.com', role: 'atendente', passwordHash: await hashPassword('senha-forte-456') },
  });
  atendente = (await api.call('POST', '/api/auth/login', { email: 'pati@teste.com', password: 'senha-forte-456' })).cookie!;
  const types = (await api.call('GET', '/api/tipos', undefined, as(atendente))).json.types;
  civil = types.find((t: any) => t.name === 'Civil').id;
  eletrica = types.find((t: any) => t.name === 'Elétrica').id;
});

after(() => api.close());

// ─── Excel ───────────────────────────────────────────────────

test('o Excel tem a aba geral e uma aba por tipo, sem os pedidos de teste', async () => {
  await newRequest(civil, 'Porta empenada na sala de reunião');
  await newRequest(eletrica, 'Lâmpada queimada no corredor', { priority: 'urgente' });
  await newRequest(civil, 'Infiltração no teto do banheiro');
  // Pedido de teste do simulador: não pode aparecer na planilha.
  await api.prisma.request.create({ data: { typeId: civil, description: 'teste', location: 'x', requesterName: 'x', isTest: true } });

  const { res, workbook, total } = await downloadExcel();
  assert.equal(res.status, 200);
  assert.match(res.headers.get('content-type')!, /spreadsheetml/);
  assert.equal(total, 3);
  assert.deepEqual(
    workbook.worksheets.map((w) => w.name),
    ['Todos os pedidos', 'Civil', 'Elétrica'],
  );
  const geral = workbook.getWorksheet('Todos os pedidos')!;
  assert.equal(geral.getCell('A1').value, 'Protocolo');
  assert.equal(geral.rowCount, 4);
  assert.equal(geral.getCell('A2').value, 'PD-0001');
  assert.equal(geral.getCell('G2').value, '(11) 98888-7777');
  assert.ok(geral.getCell('B2').value instanceof Date, 'a data de recebimento é uma data de verdade no Excel');
  assert.equal(workbook.getWorksheet('Civil')!.rowCount, 3);
  assert.equal(workbook.getWorksheet('Elétrica')!.getCell('H2').value, 'Urgente');
});

test('filtros por tipo e por período funcionam', async () => {
  assert.equal((await downloadExcel(`?tipo=${eletrica}`)).total, 1);
  assert.equal((await downloadExcel('?de=2000-01-01&ate=2000-12-31')).total, 0);
  const today = new Date().toISOString().slice(0, 10);
  assert.equal((await downloadExcel(`?de=${today}&ate=${today}`)).total, 3);
  assert.equal((await downloadExcel('?de=2026-12-31&ate=2026-01-01')).res.status, 400);
});

test('sem login não baixa', async () => {
  assert.equal((await fetch(`${api.base}/api/planilha/excel`)).status, 401);
});

test('marcar como lançados só pega o que já existia quando a planilha foi baixada', async () => {
  const limite = new Date().toISOString();
  await new Promise((r) => setTimeout(r, 20));
  const later = await newRequest(civil, 'Pedido que chegou depois do download');

  assert.equal((await api.call('POST', '/api/planilha/lancados', { pendentes: '1' }, as(atendente))).status, 400, 'sem limite é recusado');
  const r = await api.call('POST', '/api/planilha/lancados', { pendentes: '1', limite }, as(atendente));
  assert.equal(r.json.marked, 3);

  const pending = await downloadExcel('?pendentes=1');
  assert.equal(pending.total, 1, 'só o pedido novo continua pendente');
  assert.equal(pending.workbook.getWorksheet('Todos os pedidos')!.getCell('A2').value, later.protocol);

  const detail = (await api.call('GET', '/api/pedidos', undefined, as(atendente))).json.requests.find((p: any) => p.protocol === 'PD-0001');
  assert.ok(detail.prismaLaunchedAt);
});

test('a planejadora também marca e desmarca um pedido pelo painel', async () => {
  const list = (await api.call('GET', '/api/pedidos', undefined, as(atendente))).json.requests;
  const target = list.find((p: any) => !p.prismaLaunchedAt);
  const on = await api.call('PATCH', `/api/pedidos/${target.id}`, { prismaLaunched: true }, as(atendente));
  assert.ok(on.json.request.prismaLaunchedAt);
  assert.match(on.json.request.events.at(-1).text, /lançado no Prisma/);
  const off = await api.call('PATCH', `/api/pedidos/${target.id}`, { prismaLaunched: false }, as(atendente));
  assert.equal(off.json.request.prismaLaunchedAt, null);
});

// ─── Planilha Google (com uma "planilha" falsa neste computador) ───

let fakeSheet: Server;
let fakeUrl = '';
const received: any[] = [];
let answer: () => unknown = () => ({ ok: true, gravados: 1, planilha: 'Pedidos da empresa' });

test('a planilha só aceita endereço de App da Web do Google, e só o administrador configura', async () => {
  const bad = await api.call('PUT', '/api/planilha/google', { url: 'http://127.0.0.1:9/qualquer' }, as(admin));
  assert.equal(bad.status, 400);
  assert.match(bad.json.error, /script\.google\.com/);
  assert.equal((await api.call('GET', '/api/planilha/google/codigo', undefined, as(atendente))).status, 403);
  const code = await api.call('GET', '/api/planilha/google/codigo', undefined, as(admin));
  assert.match(code.json.script, /var TOKEN = '[A-Za-z0-9_-]{30,}';/);
});

test('envio para a planilha: só o que mudou, texto com "=" não vira fórmula, e repete se falhar', async () => {
  fakeSheet = createServer((req, res) => {
    let body = '';
    req.on('data', (c) => (body += c));
    req.on('end', () => {
      received.push(JSON.parse(body));
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify(answer()));
    });
  }).listen(0);
  fakeUrl = `http://127.0.0.1:${(fakeSheet.address() as AddressInfo).port}/exec`;

  const google = await import('../src/modules/planilha/planilha.google.js');
  const { saveSheetUrl } = await import('../src/modules/settings/settings.service.js');
  const { token } = await import('../src/modules/settings/settings.service.js').then((m) => m.getSheetSettings());
  // O endereço de teste não é do Google, então é gravado direto (a rota recusaria).
  await saveSheetUrl(fakeUrl);

  const first = await google.syncPending();
  assert.equal(first, 4, 'os 4 pedidos reais vão; o de teste não');
  const batch = received.at(-1);
  assert.equal(batch.token, token);
  assert.equal(batch.cabecalho[0], 'Protocolo');
  assert.equal(batch.pedidos[0].protocolo, 'PD-0001');
  assert.equal(batch.pedidos[0].tipo, 'Civil');
  assert.match(batch.pedidos[0].linha[1], /^\d{2}\/\d{2}\/\d{4} \d{2}:\d{2}$/);

  assert.equal(await google.syncPending(), 0, 'nada mudou, nada vai');

  const evil = await newRequest(civil, '=IMPORTXML("http://site-ruim", "//a")');
  assert.equal(await google.syncPending(), 1);
  assert.equal(received.at(-1).pedidos[0].linha[3], `'=IMPORTXML("http://site-ruim", "//a")`);

  await api.call('PATCH', `/api/pedidos/${evil.id}`, { status: 'andamento' }, as(atendente));
  answer = () => ({ ok: false, erro: 'A senha da planilha nao confere' });
  assert.equal(await google.syncPending(), 0, 'falhou: não marca como enviado');
  assert.match((await google.getStatus()).lastError!, /senha da planilha/);
  assert.equal((await google.getStatus()).pending, 1);

  answer = () => ({ ok: true });
  assert.equal(await google.syncPending(), 1, 'na próxima tentativa vai');
  assert.equal(received.at(-1).pedidos[0].situacao, 'Em andamento');

  await api.call('POST', '/api/planilha/google/reenviar', {}, as(admin));
  assert.equal((await google.getStatus()).pending, 5);

  fakeSheet.close();
});

test('desligar a planilha para os envios', async () => {
  assert.equal((await api.call('DELETE', '/api/planilha/google', undefined, as(admin))).status, 200);
  const status = await api.call('GET', '/api/planilha/google', undefined, as(admin));
  assert.equal(status.json.configured, false);
  const google = await import('../src/modules/planilha/planilha.google.js');
  assert.equal(await google.syncPending(), 0);
});
