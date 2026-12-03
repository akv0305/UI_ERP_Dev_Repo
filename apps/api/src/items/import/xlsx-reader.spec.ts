import * as ExcelJS from 'exceljs';
import { codeOf } from '../../masters/test-harness';
import { formatDayFirst, readWorkbook } from './xlsx-reader';

/** A synthetic one-sheet workbook: header, then a text row whose second cell is a real Excel date. */
async function workbookBuffer(): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet('Staff');

  sheet.addRow(['EMP CODE', 'DOJ', 'Note']);
  sheet.addRow(['UIEPL/HO/001', null, 'plain text']);

  const joined = sheet.getCell('B2');

  joined.value = new Date(Date.UTC(2022, 2, 15));
  joined.numFmt = 'dd-mmm-yy';

  return Buffer.from(await workbook.xlsx.writeBuffer());
}

describe('formatDayFirst', () => {
  it('writes DD-MM-YYYY from the UTC parts', () => {
    expect(formatDayFirst(new Date(Date.UTC(2022, 2, 5)))).toBe('05-03-2022');
    expect(formatDayFirst(new Date(Date.UTC(1999, 11, 31)))).toBe('31-12-1999');
  });
});

describe('readWorkbook', () => {
  it('returns an Excel date cell as DD-MM-YYYY when dateCells is on', async () => {
    const sheets = await readWorkbook(await workbookBuffer(), 100, { dateCells: true });

    expect(sheets.map((sheet) => sheet.name)).toEqual(['Staff']);
    expect(sheets[0]?.rows.map((row) => row.cells)).toEqual([
      ['EMP CODE', 'DOJ', 'Note'],
      ['UIEPL/HO/001', '15-03-2022', 'plain text'],
    ]);
  });

  it('keeps text cells as they are when dateCells is off (item import)', async () => {
    const sheets = await readWorkbook(await workbookBuffer(), 100);

    expect(sheets[0]?.rows[0]?.cells).toEqual(['EMP CODE', 'DOJ', 'Note']);
    expect(sheets[0]?.rows[1]?.cells[0]).toBe('UIEPL/HO/001');
    expect(sheets[0]?.rows[1]?.cells[2]).toBe('plain text');
  });

  it('refuses a file that is not a workbook', async () => {
    expect(await codeOf(readWorkbook(Buffer.from('not a workbook'), 10))).toBe(
      'IMPORT_FILE_INVALID',
    );
  });
});
