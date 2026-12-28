import {
  WBS_IMPORT_CELL_MAX,
  WBS_IMPORT_HEADER_SEARCH_ROWS,
  type WbsImportRowInput,
} from '@uie/contracts';
import type { SheetData, SheetRow } from '../../items/import/import-sheet';

/** The file columns we read; everything else is ignored. */
export type WbsImportColumn =
  'code' | 'parentCode' | 'levelText' | 'name' | 'accountHead' | 'costType' | 'classification';

const COLUMNS: readonly WbsImportColumn[] = [
  'code',
  'parentCode',
  'levelText',
  'name',
  'accountHead',
  'costType',
  'classification',
];

/** Without the parent column every row would silently become level 1, so it is required too. */
const REQUIRED_COLUMNS: readonly WbsImportColumn[] = ['code', 'parentCode', 'name'];

export interface WbsSheetHeader {
  sheet: SheetData;
  headerRowNumber: number;
  /** Column -> 0-based cell index. */
  columns: Partial<Record<WbsImportColumn, number>>;
}

/** Which import column a header cell names: case, spaces and punctuation are ignored. */
export function wbsColumnOf(header: string): WbsImportColumn | null {
  const key = header.toLowerCase().replace(/[^a-z]/g, '');

  if (key.includes('parent')) {
    return 'parentCode';
  }

  if (key.includes('level')) {
    return 'levelText';
  }

  if (key === 'code' || key.includes('wbscode')) {
    return 'code';
  }

  if (key.startsWith('elementname')) {
    return 'name';
  }

  if (key.startsWith('accounthead')) {
    return 'accountHead';
  }

  if (key.startsWith('costtype')) {
    return 'costType';
  }

  if (key.includes('statutory') || key.includes('classification')) {
    return 'classification';
  }

  return null;
}

/** First sheet with a header row naming the required columns, within the first 10 rows. */
export function findWbsHeader(sheets: readonly SheetData[]): WbsSheetHeader | null {
  for (const sheet of sheets) {
    for (const row of sheet.rows.slice(0, WBS_IMPORT_HEADER_SEARCH_ROWS)) {
      const columns: Partial<Record<WbsImportColumn, number>> = {};

      row.cells.forEach((cell, index) => {
        const column = wbsColumnOf(cell);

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

/** Data rows below the header. Rows with nothing in the seven columns are left out. */
export function extractWbsRows(header: WbsSheetHeader): WbsImportRowInput[] {
  const cell = (row: SheetRow, column: WbsImportColumn): string => {
    const index = header.columns[column];

    return index === undefined ? '' : (row.cells[index] ?? '').trim().slice(0, WBS_IMPORT_CELL_MAX);
  };
  const rows: WbsImportRowInput[] = [];

  for (const row of header.sheet.rows) {
    if (row.rowNumber <= header.headerRowNumber) {
      continue;
    }

    if (COLUMNS.every((column) => cell(row, column) === '')) {
      continue;
    }

    rows.push({
      rowNumber: row.rowNumber,
      code: cell(row, 'code'),
      parentCode: cell(row, 'parentCode'),
      levelText: cell(row, 'levelText'),
      name: cell(row, 'name'),
      accountHead: cell(row, 'accountHead'),
      costType: cell(row, 'costType'),
      classification: cell(row, 'classification'),
    });
  }

  return rows;
}
