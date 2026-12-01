import 'dotenv/config';
import { defineConfig } from 'prisma/config';

// Prisma 7: o endereço do banco usado pelas migrações vem daqui (não mais do schema.prisma).
// Na montagem da imagem Docker não existe DATABASE_URL (só o "prisma generate" roda ali, sem tocar no banco):
// o endereço de mentira abaixo nunca é usado para conectar.
const url = process.env.DATABASE_URL ?? 'postgresql://montagem@localhost:5432/sem_banco';

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: {
    path: 'prisma/migrations',
  },
  datasource: {
    url,
  },
});
