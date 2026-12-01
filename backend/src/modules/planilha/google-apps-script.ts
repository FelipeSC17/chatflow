/**
 * Código que o dono cola no Apps Script da Planilha Google (Extensões → Apps Script).
 * Ele recebe os pedidos do Chatflow e grava uma linha por pedido: na aba geral e na aba do tipo.
 * A senha (TOKEN) vem preenchida pelo painel; sem ela, a planilha recusa o envio.
 */
export function googleAppsScript(token: string): string {
  return `// Chatflow -> Planilha Google
// Cole este codigo inteiro no Apps Script da planilha e publique como "App da Web".
// Nao compartilhe: a senha abaixo e o que impede outras pessoas de escreverem na sua planilha.
var TOKEN = '${token}';
var ABA_GERAL = 'Todos os pedidos';
var COR_SITUACAO = { 'Aberto': '#dff3fb', 'Em andamento': '#fdf1d8', 'Concluido': '#dcf5ea', 'Concluído': '#dcf5ea', 'Cancelado': '#eceef1' };

function doGet() {
  return ContentService.createTextOutput('Planilha do Chatflow ligada. Os pedidos chegam sozinhos.');
}

function doPost(e) {
  var corpo;
  try {
    corpo = JSON.parse(e.postData.contents);
  } catch (erro) {
    return resposta({ ok: false, erro: 'Conteudo invalido' });
  }
  if (!corpo || corpo.token !== TOKEN) return resposta({ ok: false, erro: 'A senha da planilha nao confere' });

  var planilha = SpreadsheetApp.getActiveSpreadsheet();
  if (corpo.teste) return resposta({ ok: true, planilha: planilha.getName() });

  var trava = LockService.getScriptLock();
  trava.waitLock(30000);
  try {
    var pedidos = corpo.pedidos || [];
    for (var i = 0; i < pedidos.length; i++) {
      var p = pedidos[i];
      gravar(planilha, ABA_GERAL, corpo, p);
      gravar(planilha, p.tipo, corpo, p);
      // Pedido que mudou de tipo sai da aba antiga.
      var abas = planilha.getSheets();
      for (var j = 0; j < abas.length; j++) {
        var nome = abas[j].getName();
        if (nome !== ABA_GERAL && nome !== p.tipo) apagar(abas[j], p.protocolo);
      }
    }
    return resposta({ ok: true, gravados: pedidos.length });
  } finally {
    trava.releaseLock();
  }
}

function aba(planilha, nome, corpo) {
  var a = planilha.getSheetByName(nome);
  if (a) return a;
  a = planilha.insertSheet(nome);
  var titulo = a.getRange(1, 1, 1, corpo.cabecalho.length);
  titulo.setValues([corpo.cabecalho]).setFontWeight('bold').setFontColor('#ffffff').setBackground('#1f55e0').setVerticalAlignment('middle');
  a.setFrozenRows(1);
  a.setRowHeight(1, 30);
  for (var i = 0; i < corpo.larguras.length; i++) a.setColumnWidth(i + 1, corpo.larguras[i]);
  return a;
}

function linhaDo(a, protocolo) {
  if (a.getLastRow() < 2) return 0;
  var achado = a.getRange(2, 1, a.getLastRow() - 1, 1).createTextFinder(protocolo).matchEntireCell(true).findNext();
  return achado ? achado.getRow() : 0;
}

function gravar(planilha, nome, corpo, p) {
  var a = aba(planilha, nome, corpo);
  var linha = linhaDo(a, p.protocolo);
  if (linha) {
    a.getRange(linha, 1, 1, p.linha.length).setValues([p.linha]);
  } else {
    a.appendRow(p.linha);
    linha = a.getLastRow();
  }
  a.getRange(linha, 1, 1, p.linha.length).setVerticalAlignment('top').setWrap(true);
  var situacao = a.getRange(linha, corpo.colunaSituacao);
  situacao.setBackground(COR_SITUACAO[p.situacao] || null).setFontWeight('bold');
}

function apagar(a, protocolo) {
  if (a.getRange(1, 1).getValue() !== 'Protocolo') return;
  var linha = linhaDo(a, protocolo);
  if (linha) a.deleteRow(linha);
}

function resposta(dados) {
  return ContentService.createTextOutput(JSON.stringify(dados)).setMimeType(ContentService.MimeType.JSON);
}
`;
}
