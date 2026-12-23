<h1 align="center">ChatFlow</h1>
<p align="center">Atendimento via WhatsApp para empresas de manutenção predial: o robô recebe o pedido, a equipe resolve e o planejamento recebe tudo numa planilha.</p>

<p align="center">
  <a href="https://github.com/FelipeSC17/chatflow/actions/workflows/ci.yml"><img src="https://github.com/FelipeSC17/chatflow/actions/workflows/ci.yml/badge.svg" alt="CI"></a>
  <img src="https://img.shields.io/badge/Node.js-Express-339933?logo=node.js&logoColor=white">
  <img src="https://img.shields.io/badge/Next.js-Tailwind-000?logo=next.js">
  <img src="https://img.shields.io/badge/PostgreSQL-Prisma-4169E1?logo=postgresql&logoColor=white">
  <img src="https://img.shields.io/badge/WhatsApp-Evolution%20API-25D366?logo=whatsapp&logoColor=white">
  <img src="https://img.shields.io/badge/Docker-Compose-2496ED?logo=docker&logoColor=white">
  <img src="https://img.shields.io/badge/testes-88-brightgreen">
</p>

<p align="center"><img src="docs/telas/07-conversas-atendimento.png" width="860" alt="Conversas do WhatsApp no painel de atendimento"></p>

## O problema

Uma empresa de manutenção recebia pedidos (civil, elétrica, hidráulica) por WhatsApp, de forma solta. A planejadora precisava copiar tudo à mão para o sistema de planejamento. O projeto nasceu de áudios do próprio cliente explicando o processo.

## A solução

- **Robô no WhatsApp** (Evolution API, QR Code): pergunta o tipo de serviço, o defeito, o local e pede foto; confirma os dados e gera um **protocolo**.
- **21 mensagens do robô editáveis** pelo dono, com variáveis (`{nome}`, `{empresa}`, `{protocolo}`) e pré-visualização igual ao WhatsApp.
- **Atendimento humano**: filas por tipo, assumir conversa, responder pelo painel com o nome do atendente, devolver ao robô.
- **Pedidos**: lista com filtros e busca, urgência, situação, histórico com anotações, tipos de serviço editáveis.
- **Planilha automática**: Excel para baixar (aba geral + uma por tipo) e **Google Sheets atualizado sozinho** via Apps Script.
- **Ordem de serviço em A4/PDF**, uma ou várias de uma vez.
- **Estoque e faturamento**: materiais usados saem do estoque na hora, com aviso de estoque baixo.

## Telas

| | |
|---|---|
| <img src="docs/telas/04-detalhes-do-pedido.png" alt="Detalhes do pedido"> | <img src="docs/telas/08-chatbot-mensagens-editaveis.png" alt="Mensagens do robô"> |
| <img src="docs/telas/03-pedidos.png" alt="Pedidos"> | <img src="docs/telas/11-ordem-de-servico.png" alt="Ordem de serviço"> |

Mais telas em [`docs/telas`](docs/telas). Todas com **dados de exemplo**.

## Destaques técnicos

- **Robô como máquina de estados** — o fluxo `inicio → tipo → defeito → local → foto → confirmar` é uma função pura em [`chatbot.flow.ts`](backend/src/modules/chatbot/chatbot.flow.ts): recebe estado + mensagem e devolve novo estado, respostas e ação. Fácil de testar e de evoluir.
- **Entende gente de verdade** — reconhece pedidos de atendente humano, cancelamento, "pular foto", confirmações e correções escritas de vários jeitos, sem depender de botões.
- **Planilha que se atualiza sozinha** — o sistema gera o script do Google Apps Script ([`google-apps-script.ts`](backend/src/modules/planilha/google-apps-script.ts)) e mantém a planilha do planejamento sincronizada, além do Excel para baixar.
- **88 testes** cobrindo robô, pedidos, OS, estoque, planilha e WhatsApp em [`backend/tests`](backend/tests).

## Arquitetura

```
backend/    Node.js + Express + Prisma + PostgreSQL   API, robô, integrações
frontend/   Next.js + Tailwind                        painel
WhatsApp    Evolution API (Docker)                    QR Code, mídia
Sheets      Google Apps Script                        planilha atualizada sozinha
```

Como rodar: [`docs/COMO-RODAR.md`](docs/COMO-RODAR.md)

## Status

9 de 13 etapas entregues. O painel inicial ainda mostra números de exemplo. Próximas: indicadores reais, IA (Gemini) para entender texto livre e publicação.

---

Desenvolvido por [Felipe Soares Cavalcante](https://github.com/FelipeSC17).
