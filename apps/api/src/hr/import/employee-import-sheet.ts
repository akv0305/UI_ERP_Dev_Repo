import {
  EMPLOYEE_IMPORT_CELL_MAX,
  EMPLOYEE_IMPORT_HEADER_SEARCH_ROWS,
  normalizeText,
  type EmployeeImportRowInput,
} from '@uie/contracts';
import type { SheetData, SheetRow } from '../../items/import/import-sheet';

/** The file columns we read (OQ-151); S. No and everything else is ignored. */
export type EmployeeImportColumn =
  'code' | 'fullName' | 'designation' | 'dateOfJoining' | 'officialEmail';

/** EMP CODE and Name of the Employee must be in the header (OQ-160). */
const REQUIRED_COLUMNS: readonly EmployeeImportColumn[] = ['code', 'fullName'];

export interface EmployeeSheetHeader {
  sheet: SheetData;
  headerRowNumber: number;
  /** Column -> 0-based cell index. */
  columns: Partial<Record<EmployeeImportColumn, number>>;
}

/** Which import column a header cell names: case, spaces and punctuation are ignored. */
export function employeeColumnOf(header: string): EmployeeImportColumn | null {
  const key = header.toLowerCase().replace(/[^a-z]/g, '');

  if (key.length === 0) {
    return null;
  }

  if (key.includes('email')) {
    return 'officialEmail';
  }

  if (key.startsWith('designation')) {
    return 'designation';
  }

  if (key === 'code' || (key.includes('code') && key.includes('emp'))) {
    return 'code';
  }

  if (key.includes('name') && (key.includes('employee') || key === 'name' || key === 'fullname')) {
    return 'fullName';
  }

  if (key === 'doj' || key.includes('joining')) {
    return 'dateOfJoining';
  }

  return null;
}

/** First sheet with a header row naming the code and name columns, within the first 10 rows. */
export function findEmployeeHeader(sheets: readonly SheetData[]): EmployeeSheetHeader | null {
  for (const sheet of sheets) {
    for (const row of sheet.rows.slice(0, EMPLOYEE_IMPORT_HEADER_SEARCH_ROWS)) {
      const columns: Partial<Record<EmployeeImportColumn, number>> = {};

      row.cells.forEach((cell, index) => {
        const column = employeeColumnOf(cell);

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

/** Data rows below the header. Rows with only an S. No (nothing in the five columns) are left out. */
export function extractEmployeeRows(header: EmployeeSheetHeader): EmployeeImportRowInput[] {
  const cell = (row: SheetRow, column: EmployeeImportColumn): string => {
    const index = header.columns[column];

    return index === undefined
      ? ''
      : (row.cells[index] ?? '').trim().slice(0, EMPLOYEE_IMPORT_CELL_MAX);
  };
  const rows: EmployeeImportRowInput[] = [];

  for (const row of header.sheet.rows) {
    if (row.rowNumber <= header.headerRowNumber) {
      continue;
    }

    const code = cell(row, 'code');
    const fullName = normalizeText(cell(row, 'fullName'));
    const designationText = normalizeText(cell(row, 'designation'));
    const dateOfJoining = cell(row, 'dateOfJoining');
    const officialEmail = cell(row, 'officialEmail');

    if (
      code === '' &&
      fullName === '' &&
      designationText === '' &&
      dateOfJoining === '' &&
      officialEmail === ''
    ) {
      continue;
    }

    rows.push({
      rowNumber: row.rowNumber,
      code,
      fullName,
      designationText,
      designationId: null,
      dateOfJoining,
      officialEmail,
    });
  }

  return rows;
}
