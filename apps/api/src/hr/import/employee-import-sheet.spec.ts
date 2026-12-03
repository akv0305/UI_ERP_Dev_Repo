import type { SheetData } from '../../items/import/import-sheet';
import { employeeColumnOf, extractEmployeeRows, findEmployeeHeader } from './employee-import-sheet';

describe('employeeColumnOf', () => {
  it.each([
    ['EMP CODE', 'code'],
    ['Employee Code', 'code'],
    ['Name of the Employee', 'fullName'],
    ['Employee Name', 'fullName'],
    ['Name', 'fullName'],
    ['Designation', 'designation'],
    ['DOJ', 'dateOfJoining'],
    ['Date of Joining', 'dateOfJoining'],
    ['Email IDs', 'officialEmail'],
    ['S. No', null],
    ['Father Name', null],
    ['Project Code', null],
    ['', null],
  ])('%s -> %s', (header, column) => {
    expect(employeeColumnOf(header)).toBe(column);
  });
});

const HEADER = ['S. No', 'EMP CODE', 'Name of the Employee', 'Designation', 'DOJ', 'Email IDs'];

const NOTES: SheetData = {
  name: 'Notes',
  rows: [{ rowNumber: 1, cells: ['Prepared by', 'HR'] }],
};

const STAFF: SheetData = {
  name: 'Staff',
  rows: [
    { rowNumber: 1, cells: ['STAFF LIST'] },
    { rowNumber: 2, cells: HEADER },
    {
      rowNumber: 3,
      cells: [
        '1',
        ' uiepl/ho/001 ',
        '  Asha   Rao ',
        'Site  Engineer',
        '15-03-2022',
        'asha.rao@example.test',
      ],
    },
    { rowNumber: 4, cells: ['2', '', '', '', '', ''] },
    { rowNumber: 6, cells: ['3', 'UIEPL/HO/002', 'Vikram Rao', '', '', ''] },
  ],
};

describe('findEmployeeHeader', () => {
  it('skips a sheet without the code and name columns and finds the header row', () => {
    const header = findEmployeeHeader([NOTES, STAFF]);

    expect(header?.sheet.name).toBe('Staff');
    expect(header?.headerRowNumber).toBe(2);
    expect(header?.columns).toEqual({
      code: 1,
      fullName: 2,
      designation: 3,
      dateOfJoining: 4,
      officialEmail: 5,
    });
  });

  it('needs EMP CODE and Name of the Employee', () => {
    const withoutName: SheetData = {
      name: 'Staff',
      rows: [{ rowNumber: 1, cells: ['S. No', 'EMP CODE', 'Designation'] }],
    };

    expect(findEmployeeHeader([withoutName])).toBeNull();
  });

  it('looks only in the first 10 rows', () => {
    const late: SheetData = {
      name: 'Staff',
      rows: [
        ...Array.from({ length: 10 }, (_, index) => ({
          rowNumber: index + 1,
          cells: [`note ${index + 1}`],
        })),
        { rowNumber: 11, cells: HEADER },
      ],
    };

    expect(findEmployeeHeader([late])).toBeNull();
  });
});

describe('extractEmployeeRows', () => {
  it('keeps Excel row numbers, trims, and leaves out rows with only an S. No', () => {
    const header = findEmployeeHeader([STAFF]);

    expect(header).not.toBeNull();

    const rows = extractEmployeeRows(header!);

    expect(rows.map((row) => row.rowNumber)).toEqual([3, 6]);
    expect(rows[0]).toEqual({
      rowNumber: 3,
      code: 'uiepl/ho/001',
      fullName: 'Asha Rao',
      designationText: 'Site Engineer',
      designationId: null,
      dateOfJoining: '15-03-2022',
      officialEmail: 'asha.rao@example.test',
    });
    expect(rows[1]).toMatchObject({
      code: 'UIEPL/HO/002',
      fullName: 'Vikram Rao',
      designationText: '',
      dateOfJoining: '',
      officialEmail: '',
    });
  });
});
