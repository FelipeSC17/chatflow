import ExcelJS from 'exceljs';
import { COLUMNS, DATE_COLUMNS, toLocalWallClock, toRow, type RequestWithType } from './planilha.rows.js';

const COBALT = 'FF1F55E0';
const STRIPE = 'FFF2F5FC';

/** Cor do texto da coluna Situação: as mesmas cores de sinalização do painel. */
const STATUS_COLOR: Record<string, string> = {
  Aberto: 'FF0B7FAB',
  'Em andamento': 'FFA86A00',
  Concluído: 'FF13895F',
  Cancelado: 'FF6B7280',
};

/** Nome de aba válido no Excel: até 31 letras e sem : \ / ? * [ ] */
function sheetName(name: string, used: Set<string>): string {
  const base = name.replace(/[:\\/?*[\]]/g, ' ').trim().slice(0, 31) || 'Aba';
  let candidate = base;
  for (let i = 2; used.has(candidate.toLowerCase()); i++) candidate = `${base.slice(0, 28)} ${i}`;
  used.add(candidate.toLowerCase());
  return candidate;
}

function addSheet(workbook: ExcelJS.Workbook, name: string, requests: RequestWithType[]) {
  const sheet = workbook.addWorksheet(name, { views: [{ state: 'frozen', ySplit: 1 }] });
  sheet.columns = COLUMNS.map((c) => ({ header: c.header, key: c.key, width: c.width }));

  const header = sheet.getRow(1);
  header.height = 24;
  header.eachCell((cell) => {
    cell.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COBALT } };
    cell.alignment = { vertical: 'middle' };
  });

  requests.forEach((request, index) => {
    const values: Record<string, unknown> = toRow(request);
    for (const key of DATE_COLUMNS) values[key] = toLocalWallClock(values[key] as Date | null);
    const row = sheet.addRow(values);
    row.alignment = { vertical: 'top', wrapText: true };
    if (index % 2 === 1) {
      row.eachCell({ includeEmpty: true }, (cell) => {
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: STRIPE } };
      });
    }
    const status = row.getCell('situacao');
    status.font = { bold: true, color: { argb: STATUS_COLOR[String(status.value)] ?? 'FF111827' } };
    if (request.priority === 'urgente') row.getCell('prioridade').font = { bold: true, color: { argb: 'FFC81E3A' } };
  });

  for (const key of DATE_COLUMNS) sheet.getColumn(key).numFmt = 'dd/mm/yyyy hh:mm';
  sheet.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: COLUMNS.length } };
}

/** Planilha com uma aba geral e uma aba por tipo de serviço, na ordem dos tipos. */
export async function buildWorkbook(requests: RequestWithType[], typesInOrder: { id: string; name: string }[]): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'Chatflow';
  workbook.created = new Date();
  const used = new Set<string>();

  addSheet(workbook, sheetName('Todos os pedidos', used), requests);
  for (const type of typesInOrder) {
    const ofType = requests.filter((r) => r.typeId === type.id);
    if (ofType.length > 0) addSheet(workbook, sheetName(type.name, used), ofType);
  }

  return Buffer.from(await workbook.xlsx.writeBuffer());
}
