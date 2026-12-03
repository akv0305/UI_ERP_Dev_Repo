import * as ExcelJS from 'exceljs';
import { HEADER_SCAN_ROWS, type SheetData, type SheetRow } from './import-sheet';
import { importFileInvalid } from './item-import-errors';

const MAX_COLUMNS = 30;

type XlsxSource = Parameters<ExcelJS.Workbook['xlsx']['load']>[0];

export interface ReadWorkbookOptions {
  /** True: an Excel date cell is returned as DD-MM-YYYY instead of its cell text (employee DOJ, OQ-157). */
  dateCells?: boolean;
}

function pad(value: number, length: number): string {
  return String(value).padStart(length, '0');
}

/** DD-MM-YYYY from the UTC parts: a date cell is built from the Excel serial number in UTC. */
export function formatDayFirst(date: Date): string {
  return `${pad(date.getUTCDate(), 2)}-${pad(date.getUTCMonth() + 1, 2)}-${pad(date.getUTCFullYear(), 4)}`;
}

/** The date held by a cell value: a date cell, or a formula whose result is a date. */
function dateOf(value: ExcelJS.CellValue): Date | null {
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? null : value;
  }

  if (
    typeof value === 'object' &&
    value !== null &&
    'result' in value &&
    value.result instanceof Date
  ) {
    return Number.isNaN(value.result.getTime()) ? null : value.result;
  }

  return null;
}

function cellText(cell: ExcelJS.Cell, dateCells: boolean): string {
  try {
    if (dateCells) {
      const date = dateOf(cell.value);

      if (date !== null) {
        return formatDayFirst(date);
      }
    }

    return cell.text.trim();
  } catch {
    return '';
  }
}

/** Every sheet as display text (what the user sees in Excel), capped just above the row limit. */
export async function readWorkbook(
  buffer: Buffer,
  maxDataRows: number,
  options: ReadWorkbookOptions = {},
): Promise<SheetData[]> {
  const workbook = new ExcelJS.Workbook();
  const dateCells = options.dateCells === true;

  try {
    await workbook.xlsx.load(buffer as unknown as XlsxSource);
  } catch {
    throw importFileInvalid();
  }

  const limit = maxDataRows + HEADER_SCAN_ROWS + 1;
  const sheets: SheetData[] = [];

  workbook.eachSheet((worksheet) => {
    const rows: SheetRow[] = [];

    worksheet.eachRow({ includeEmpty: false }, (row, rowNumber) => {
      if (rows.length >= limit) {
        return;
      }

      const cells: string[] = [];
      const count = Math.min(row.cellCount, MAX_COLUMNS);

      for (let column = 1; column <= count; column += 1) {
        cells.push(cellText(row.getCell(column), dateCells));
      }

      rows.push({ rowNumber, cells });
    });

    sheets.push({ name: worksheet.name, rows });
  });

  return sheets;
}
