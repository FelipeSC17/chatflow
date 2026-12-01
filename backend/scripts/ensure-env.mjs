// Prepara o backend/.env:
//  1. cria o arquivo a partir do .env.example na primeira execução;
//  2. gera o APP_SECRET (usado para criptografar as chaves de API no banco) se ainda não existir.
import { randomBytes } from 'node:crypto';
import { appendFileSync, copyFileSync, existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const target = join(root, '.env');

if (!existsSync(target)) {
  copyFileSync(join(root, '.env.example'), target);
  console.log('✔ Arquivo backend/.env criado a partir do .env.example');
}

const content = readFileSync(target, 'utf8');
if (!/^APP_SECRET=.{32,}$/m.test(content)) {
  const secret = randomBytes(32).toString('hex');
  appendFileSync(
    target,
    `\n# Segredo interno (gerado automaticamente). Criptografa as chaves de API salvas no painel.\n` +
      `# NÃO altere nem compartilhe: se mudar, as chaves salvas no painel precisarão ser cadastradas de novo.\nAPP_SECRET=${secret}\n`,
  );
  console.log('✔ APP_SECRET gerado em backend/.env');
}
