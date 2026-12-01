/**
 * Liga a API num esquema temporário do banco local (nunca toca nos dados reais)
 * e devolve funções para chamar as rotas. Apaga o esquema no final.
 */
import 'dotenv/config';
import { execSync } from 'node:child_process';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';

export const ORIGIN = 'http://painel.teste';

export async function startTestApi() {
  const schema = `teste_${Date.now()}_${Math.floor(Math.random() * 1e6)}`;
  const url = new URL(process.env.DATABASE_URL!);
  url.searchParams.set('schema', schema);
  process.env.DATABASE_URL = url.toString();
  process.env.NODE_ENV = 'test';
  process.env.LOG_LEVEL = 'fatal';
  process.env.CORS_ORIGIN = ORIGIN;
  // Os testes nunca falam com o WhatsApp de verdade.
  for (const key of ['EVOLUTION_API_URL', 'EVOLUTION_API_KEY', 'EVOLUTION_INSTANCE_NAME', 'WEBHOOK_SECRET']) process.env[key] = '';
  // Fotos dos testes ficam fora da pasta de fotos de verdade.
  process.env.UPLOADS_DIR = path.join(tmpdir(), 'chatflow-testes-uploads');

  execSync('npx prisma migrate deploy', { stdio: 'ignore', env: process.env });
  const { createApp } = await import('../src/app.js');
  const { prisma } = await import('../src/lib/prisma.js');
  const server = createApp().listen(0);
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;

  async function call(method: string, path: string, body?: unknown, headers: Record<string, string> = {}) {
    const res = await fetch(base + path, {
      method,
      headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), ...headers },
      body: body ? JSON.stringify(body) : undefined,
    });
    const cookie = res.headers.get('set-cookie')?.split(';')[0];
    return { status: res.status, json: (await res.json().catch(() => null)) as any, cookie };
  }

  async function close() {
    await new Promise((resolve) => server.close(resolve));
    await prisma.$executeRawUnsafe(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`);
    await prisma.$disconnect();
  }

  return { call, close, prisma, base };
}
