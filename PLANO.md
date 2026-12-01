# Chatflow — plano por etapas

Sistema de atendimento pelo WhatsApp para receber pedidos de manutenção, separar por tipo e entregar tudo numa planilha para o planejamento lançar no Prisma.

Regra de trabalho: uma etapa por vez. Faz, testa, mostra o que conferir e para. Só segue quando o Felipe disser "pode seguir".

## O que o cliente pediu

1. Canal de atendimento para o cliente dele abrir pedido de manutenção.
2. Chatbot que separa por tipo de serviço: civil, elétrica, hidráulica etc.
3. O bot coleta o defeito, o local e a foto (opcional), e confirma os dados.
4. Tudo cai automaticamente numa planilha, já separado, para a planejadora lançar no Prisma.

## O que o Felipe acrescentou (10/11/2026)

- O dono da empresa decide, pelo painel, as mensagens que o robô envia.
- IA do Gemini (plano grátis) para entender respostas fora do padrão e ajudar a agendar o serviço.
- Ordem de serviço impressa, bonita e organizada, para o funcionário ficar ciente.
- Baixa de itens do estoque e faturamento do serviço.

## Etapas

- [x] **1. Base e visual novo** — projeto, login, barra lateral, painel inicial com dados de exemplo. (10/11/2026)
- [x] **2. Pedidos de manutenção** — cadastro, lista com filtros e busca, detalhes, situação, urgência, histórico com anotações e tipos de serviço editáveis. (10/11/2026)
- [x] **3. Chatbot no simulador** — roteiro (tipo, defeito, local, foto, confirmação, protocolo), tela "Testar o chatbot", fotos e pedidos marcados como teste. (10/11/2026)
- [x] **4. WhatsApp de verdade** — Evolution no Docker (pasta `evolution/`, porta 8085), QR Code e nome da empresa em Configurações, fotos, aviso para áudio/vídeo. Feito em 10/11/2026; falta o Felipe ler o QR Code e testar com um celular.
- [x] **5. Planilha automática** — Excel para baixar (aba geral + uma por tipo, filtros, só os não lançados), Planilha Google atualizada sozinha pelo Apps Script e marcação "lançado no Prisma" (no pedido ou em lote depois do download). Feito em 10/11/2026; falta o Felipe ligar a Planilha Google com a conta dele.
- [x] **6. Mensagens do robô editáveis** — Chatbot → Mensagens: as 21 mensagens do robô editáveis, com variáveis ({nome}, {empresa}, {protocolo}...), validação, pré-visualização como no WhatsApp, "Voltar ao padrão" e chave "Pedir foto". (10/11/2026)
- [x] **7. Atendimento humano** — tela Conversas (abas Aguardando/Minhas/Em atendimento/Com o robô/Encerradas, filas por tipo, busca), assumir, responder pelo painel com o nome do atendente, devolver ao robô, encerrar com despedida, mensagens rápidas com "/", aviso com número e som na barra lateral, Equipe em Configurações. (10/11/2026)
- [x] **8. Ordem de serviço** — OS em A4 para imprimir ou salvar PDF (uma ou várias de uma vez): dados da empresa, solicitante, local, técnico, data prevista, defeito, foto, instruções, campos de execução, materiais e assinaturas. Técnicos e dados da empresa em Configurações; "OS impressa" registrada no histórico. (10/11/2026)
- [x] **9. Estoque e faturamento** — tela Estoque e faturamento: materiais (custo, preço, mínimo, aviso de estoque baixo), entrada e ajuste, movimentações; no pedido, materiais usados saem do estoque na hora (sem deixar negativo) e voltam ao tirar, mão de obra, total e situação do faturamento; OS com a tabela de materiais preenchida; relatório de faturamento por período. (10/11/2026)
- [ ] **10. IA do Gemini (grátis)** — o robô entende texto livre ("a torneira da copa do bloco B está vazando"), responde perguntas fora do roteiro e sugere data e horário para o serviço. Precisa da chave do Gemini, que o Felipe cria.
- [ ] **11. Indicadores e relatórios** — painel com números reais (sai o `sample-data.ts`).
- [ ] **12. No ar de graça** — Oracle Cloud, Supabase e DuckDNS.
- [ ] **13. Integração com o Prisma** — depende de acesso autorizado pela empresa.

## Como fica no ar neste computador

`iniciar-chatflow.ps1` liga o Docker, o banco, o WhatsApp, a API e o painel (versão compilada, mais leve) e religa o que cair. `instalar-inicio-automatico.ps1` (rodar uma vez) faz isso ligar sozinho ao entrar no Windows. Para atualizar depois de mudar o código: criar `logs/reiniciar.pedido`. Registros em `logs/`.

## Visual

Tema escuro, cartões bem arredondados, barra lateral fina de ícones, indicadores em formato de bilhete.
Paleta em `frontend/src/app/globals.css`: neutros azul-marinho, destaque azul-cobalto, sinalização verde (concluído), âmbar (atenção), vermelho (urgente) e ciano (informação).

## De onde veio cada coisa

- **Oralis** (`C:\Users\felip\SISTEMA`): login e sessões, criptografia, freio de tentativas, verificação de origem, auditoria, conexão com o banco, estrutura do painel, integração com a Evolution.
- **Whazing**: só a lista de funcionalidades do manual. O Whazing é fechado; nenhum código dele foi usado.
