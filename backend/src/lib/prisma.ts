import { existsSync, readFileSync } from 'node:fs';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '@prisma/client';
import { env } from '../config/env.js';

/** Certificado raiz do Supabase (baixado no painel do Supabase → Database → SSL). */
const SUPABASE_CA = new URL('../../certs/supabase-ca.crt', import.meta.url);

/**
 * Conexão com o PostgreSQL pelo conector oficial do Prisma 7 (biblioteca "pg").
 * - O "?schema=" do endereço vira a opção do conector.
 * - Fora deste computador, a conexão é criptografada E confere o certificado do servidor com a CA do
 *   Supabase: ninguém no meio do caminho consegue se passar pelo banco. Sem o certificado, não conecta.
 * - Poucas conexões: o pooler grátis do Supabase aceita poucas ao mesmo tempo.
 */
export function createAdapter(databaseUrl: string) {
  const url = new URL(databaseUrl);
  const schema = url.searchParams.get('schema') ?? undefined;
  url.searchParams.delete('schema');
  const local = ['localhost', '127.0.0.1', '::1'].includes(url.hostname);

  let ssl: { ca: string; rejectUnauthorized: true } | undefined;
  if (!local) {
    if (!existsSync(SUPABASE_CA)) throw new Error('Falta o certificado do banco em certs/supabase-ca.crt');
    ssl = { ca: readFileSync(SUPABASE_CA, 'utf8'), rejectUnauthorized: true };
  }

  // Comandos SQL diretos (ex.: a trava da agenda) também precisam enxergar o esquema certo.
  if (schema && !/^[a-z_][a-z0-9_]*$/i.test(schema)) throw new Error('Nome de esquema inválido no DATABASE_URL');
  const options = schema ? `-c search_path=${schema}` : undefined;

  return new PrismaPg(
    { connectionString: url.toString(), options, max: 5, connectionTimeoutMillis: 5_000, idleTimeoutMillis: 30_000, ssl },
    { schema },
  );
}

/** Conexão única com o banco, compartilhada por toda a aplicação. */
export const prisma = new PrismaClient({
  adapter: createAdapter(env.DATABASE_URL),
  log: env.NODE_ENV === 'development' ? ['warn', 'error'] : ['error'],
});
