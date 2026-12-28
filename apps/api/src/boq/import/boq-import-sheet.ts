import {
  BOQ_IMPORT_CELL_MAX,
  BOQ_IMPORT_HEADER_SEARCH_ROWS,
  type BoqImportRowInput,
} from '@uie/contracts';
import type { SheetData, SheetRow } from '../../items/import/import-sheet';

/** The file columns we read; everything else is ignored. */
export type BoqImportColumn = 'wbsCode' | 'itemCode' | 'quantity' | 'rate' | 'remarks';

const COLUMNS: readonly BoqImportColumn[] = ['wbsCode', 'itemCode', 'quantity', 'rate', 'remarks'];

/** A missing rate is only a warning, so the rate column is optional. */
const REQUIRED_COLUMNS: readonly BoqImportColumn[] = ['wbsCode', 'itemCode', 'quantity'];

export interface BoqSheetHeader {
  sheet: SheetData;
  headerRowNumber: number;
  /** Column -> 0-based cell index. */
  columns: Partial<Record<BoqImportColumn, number>>;
}

/** Which import column a header cell names: case, spaces and punctuation are ignored. */
export function boqColumnOf(header: string): BoqImportColumn | null {
  const key = header.toLowerCase().replace(/[^a-z]/g, '');

  if (key.includes('wbscode')) {
    return 'wbsCode';
  }

  if (key.includes('itemcode')) {
    return 'itemCode';
  }

  if (key === 'qty' || key.startsWith('quantity')) {
    return 'quantity';
  }

  if (key.startsWith('rate')) {
    return 'rate';
  }

  if (key.startsWith('remark')) {
    return 'remarks';
  }

  return null;
}

/** First sheet with a header row naming the required columns, within the first 10 rows. */
export function findBoqHeader(sheets: readonly SheetData[]): BoqSheetHeader | null {
  for (const sheet of sheets) {
    for (const row of sheet.rows.slice(0, BOQ_IMPORT_HEADER_SEARCH_ROWS)) {
      const columns: Partial<Record<BoqImportColumn, number>> = {};

      row.cells.forEach((cell, index) => {
        const column = boqColumnOf(cell);

        if (column !== null && columns[column] === undefined) {
          columns[column] = index;
        }
      });

      if (REQUIRED_COLUMNS.every((column) => columns[column] !== undefined)) {
        return { sheet, headerRowNumber: row.rowNumber, columns };
      }
    }
  }

  return null;
}

/** Data rows below the header. Rows with nothing in the five columns are left out. */
export function extractBoqRows(header: BoqSheetHeader): BoqImportRowInput[] {
  const cell = (row: SheetRow, column: BoqImportColumn): string => {
    const index = header.columns[column];

    return index === undefined ? '' : (row.cells[index] ?? '').trim().slice(0, BOQ_IMPORT_CELL_MAX);
  };
  const rows: BoqImportRowInput[] = [];

  for (const row of header.sheet.rows) {
    if (row.rowNumber <= header.headerRowNumber) {
      continue;
    }

    if (COLUMNS.every((column) => cell(row, column) === '')) {
      continue;
    }

    rows.push({
      rowNumber: row.rowNumber,
      wbsCode: cell(row, 'wbsCode'),
      itemCode: cell(row, 'itemCode'),
      quantity: cell(row, 'quantity'),
      rate: cell(row, 'rate'),
      remarks: cell(row, 'remarks'),
    });
  }

  return rows;
}
