/**
 * Cria ou apaga uma conta de administrador só para testes no navegador.
 *   npx tsx scripts/conta-de-teste.ts criar <senha>
 *   npx tsx scripts/conta-de-teste.ts apagar
 * Nunca use em produção: a conta de verdade se cria pela tela de primeiro acesso ou em Configurações.
 */
import { hashPassword } from '../src/lib/crypto.js';
import { prisma } from '../src/lib/prisma.js';

const EMAIL = 'teste-visual@chatflow.test';
const [action, password] = process.argv.slice(2);

if (action === 'criar' && password) {
  const passwordHash = await hashPassword(password);
  await prisma.user.upsert({
    where: { email: EMAIL },
    update: { passwordHash },
    create: { name: 'Conta de Teste', email: EMAIL, role: 'administrador', passwordHash },
  });
  console.log(`Conta de teste pronta: ${EMAIL}`);
} else if (action === 'apagar') {
  const { count } = await prisma.user.deleteMany({ where: { email: EMAIL } });
  console.log(count ? 'Conta de teste apagada.' : 'Não havia conta de teste.');
} else {
  console.log('Uso: conta-de-teste.ts criar <senha> | apagar');
}
await prisma.$disconnect();
