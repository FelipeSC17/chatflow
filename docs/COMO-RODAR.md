# Chatflow

Atendimento pelo WhatsApp e pedidos de manutenção em um só lugar. Plano completo em [PLANO.md](PLANO.md).

## Como ligar (Windows / PowerShell)

1. Abra o **Docker Desktop** e espere ficar verde.
2. Dentro desta pasta:

```bash
npm.cmd run servicos
npm.cmd run dev
```

3. Abra http://localhost:3100. No primeiro acesso, crie a conta do administrador.

Para parar: `Ctrl + C` no terminal (responda `S` se o Windows perguntar).

Primeira vez num computador novo: `npm.cmd run instalar`, crie `banco-local/.env` com `POSTGRES_PASSWORD=...`, coloque a mesma senha no `DATABASE_URL` de `backend/.env` e rode `npm.cmd run db:setup`.

## Endereços

- Painel: http://localhost:3100
- API: http://localhost:3400/health
- Banco local: PostgreSQL no Docker, porta 5433 (container `chatflow_banco_local`)
- WhatsApp: Evolution API no Docker, porta 8085, só neste computador (pasta `evolution/`). Conectar o número: Configurações → WhatsApp → Gerar QR Code.

## Testes

```bash
npm.cmd test
```

Os testes usam um esquema temporário do banco local e o apagam no final; não tocam nos dados reais.

## Pastas

```
CHATFLOW/
├─ backend/      API (Node.js, Express, Prisma, PostgreSQL)
├─ frontend/     Painel (Next.js, Tailwind)
├─ banco-local/  Banco de dados para desenvolvimento (Docker)
└─ PLANO.md      Etapas do projeto
```

## Cuidados

- `backend/.env` e `banco-local/.env` têm senhas: não envie para ninguém nem para repositórios.
- Não apague o `APP_SECRET` do `backend/.env`.
