/**
 * Testes de login e permissões. Rodam num esquema temporário do banco local
 * (nunca tocam nos dados reais) e apagam esse esquema no final.
 */
import 'dotenv/config';
import assert from 'node:assert/strict';
import { execSync } from 'node:child_process';
import type { AddressInfo } from 'node:net';
import { after, before, test } from 'node:test';

const schema = `teste_${Date.now()}`;
const url = new URL(process.env.DATABASE_URL!);
url.searchParams.set('schema', schema);
process.env.DATABASE_URL = url.toString();
process.env.NODE_ENV = 'test';
process.env.LOG_LEVEL = 'fatal';
process.env.CORS_ORIGIN = 'http://painel.teste';

let base = '';
let close: () => Promise<void> = async () => undefined;

before(async () => {
  execSync('npx prisma migrate deploy', { stdio: 'ignore', env: process.env });
  const { createApp } = await import('../src/app.js');
  const { prisma } = await import('../src/lib/prisma.js');
  const server = createApp().listen(0);
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  close = async () => {
    await new Promise((resolve) => server.close(resolve));
    await prisma.$executeRawUnsafe(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`);
    await prisma.$disconnect();
  };
});

after(() => close());

const admin = { name: 'Ana Teste', email: 'ana@teste.com', password: 'senha-forte-123' };

async function call(method: string, path: string, body?: unknown, headers: Record<string, string> = {}) {
  const res = await fetch(base + path, {
    method,
    headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), ...headers },
    body: body ? JSON.stringify(body) : undefined,
  });
  const cookie = res.headers.get('set-cookie')?.split(';')[0];
  return { status: res.status, json: (await res.json().catch(() => null)) as any, cookie };
}

let cookie = '';

test('sem conta nenhuma, o painel pede a criação do administrador', async () => {
  const r = await call('GET', '/api/auth/status');
  assert.equal(r.status, 200);
  assert.deepEqual(r.json, { needsSetup: true, user: null });
});

test('rota protegida recusa quem não fez login', async () => {
  assert.equal((await call('GET', '/api/empresa')).status, 401);
});

test('senha fraca é recusada na criação da conta', async () => {
  const r = await call('POST', '/api/auth/setup', { ...admin, password: '12345678' });
  assert.equal(r.status, 400);
});

test('cria o primeiro administrador e já entra', async () => {
  const r = await call('POST', '/api/auth/setup', admin);
  assert.equal(r.status, 201);
  assert.equal(r.json.user.role, 'administrador');
  assert.ok(r.cookie?.startsWith('cf_sessao='));
  assert.equal(r.json.user.passwordHash, undefined);
});

test('não deixa criar um segundo "primeiro administrador"', async () => {
  const r = await call('POST', '/api/auth/setup', { ...admin, email: 'outro@teste.com' });
  assert.equal(r.status, 409);
});

test('senha errada e e-mail inexistente recebem a mesma resposta', async () => {
  const wrong = await call('POST', '/api/auth/login', { email: admin.email, password: 'errada-123' });
  const ghost = await call('POST', '/api/auth/login', { email: 'ninguem@teste.com', password: 'errada-123' });
  assert.equal(wrong.status, 401);
  assert.equal(ghost.status, 401);
  assert.equal(wrong.json.error, ghost.json.error);
});

test('login correto libera as rotas protegidas', async () => {
  const r = await call('POST', '/api/auth/login', { email: admin.email, password: admin.password });
  assert.equal(r.status, 200);
  cookie = r.cookie!;
  const empresa = await call('GET', '/api/empresa', undefined, { Cookie: cookie });
  assert.equal(empresa.status, 200);
  assert.equal(typeof empresa.json.name, 'string');
});

test('pedido vindo de outro site é bloqueado', async () => {
  const r = await call('POST', '/api/auth/logout', {}, { Cookie: cookie, Origin: 'http://site-malicioso.teste' });
  assert.equal(r.status, 403);
});

test('depois de sair, o login antigo não vale mais', async () => {
  assert.equal((await call('POST', '/api/auth/logout', {}, { Cookie: cookie, Origin: 'http://painel.teste' })).status, 200);
  assert.equal((await call('GET', '/api/empresa', undefined, { Cookie: cookie })).status, 401);
});
