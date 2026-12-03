import { jest } from '@jest/globals';
import { EMPLOYEE_IMPORT_MAX_ROWS, type EmployeeImportRowInput } from '@uie/contracts';
import type { AuditService } from '../../audit/audit.service';
import type { PasswordService } from '../../auth/password.service';
import type { SheetData } from '../../items/import/import-sheet';
import { codeOf, globalAccess, scopedAccess } from '../../masters/test-harness';
import type { PrismaService } from '../../prisma/prisma.service';
import { EmployeeImportService } from './employee-import.service';

const COMPANY_ID = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const CIVIL = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1';
const ACTOR = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';

interface CompanyRow {
  id: string;
  code: string;
  isActive: boolean;
  emailDomain: string | null;
}

const COMPANY: CompanyRow = {
  id: COMPANY_ID,
  code: 'UIEPL',
  isActive: true,
  emailDomain: 'example.test',
};

const HEADER = ['S. No', 'EMP CODE', 'Name of the Employee', 'Designation', 'DOJ', 'Email IDs'];

function sheet(dataRows: string[][]): SheetData[] {
  return [
    {
      name: 'Sheet1',
      rows: [
        { rowNumber: 1, cells: HEADER },
        ...dataRows.map((cells, index) => ({ rowNumber: index + 2, cells })),
      ],
    },
  ];
}

/** Every row gets its own code and email unless a test overrides them. */
function gridRow(
  rowNumber: number,
  overrides: Partial<EmployeeImportRowInput> = {},
): EmployeeImportRowInput {
  return {
    rowNumber,
    code: `UIEPL/HO/${100 + rowNumber}`,
    fullName: 'Ravi Shah',
    designationText: 'Civil Engineer',
    designationId: null,
    dateOfJoining: '15-03-2022',
    officialEmail: `ravi.${rowNumber}@example.test`,
    ...overrides,
  };
}

interface Existing {
  employees?: unknown[];
  users?: unknown[];
  company?: CompanyRow | null;
}

function setup(existing: Existing = {}) {
  const tx = {
    $executeRaw: jest.fn(async () => 1),
    $queryRaw: jest.fn(async () => [{ last: 7 }]),
    designation: { findMany: jest.fn(async () => [{ id: CIVIL, name: 'Civil Engineer' }]) },
    employee: {
      findMany: jest.fn(async () => existing.employees ?? []),
      createMany: jest.fn(async (_args: { data: unknown[] }) => ({ count: 0 })),
    },
    user: {
      findMany: jest.fn(async () => existing.users ?? []),
      createMany: jest.fn(async (_args: { data: unknown[] }) => ({ count: 0 })),
    },
  };
  const prisma = {
    ...tx,
    company: {
      findUnique: jest.fn(async (_args: unknown): Promise<CompanyRow | null> =>
        existing.company === undefined ? COMPANY : existing.company,
      ),
    },
    $transaction: jest.fn(async (fn: (client: typeof tx) => Promise<unknown>, _options?: unknown) =>
      fn(tx),
    ),
  };
  const audit = { recordMany: jest.fn(async (_tx: unknown, _events: unknown[]) => undefined) };
  const passwords = { hash: jest.fn(async (_password: string) => 'hashed-value') };

  return {
    prisma,
    tx,
    audit,
    passwords,
    service: new EmployeeImportService(
      prisma as unknown as PrismaService,
      audit as unknown as AuditService,
      passwords as unknown as PasswordService,
    ),
  };
}

const MANAGER = () => scopedAccess('COMPANY', { companyId: COMPANY_ID }, ['hr.employees.manage']);
const VIEWER = () => scopedAccess('COMPANY', { companyId: COMPANY_ID }, ['hr.employees.view']);
const FIELDS = { companyId: COMPANY_ID, createUsers: false };

describe('EmployeeImportService.preview', () => {
  it('refuses a company the user only views, before reading the file', async () => {
    const { service } = setup();
    const load = jest.fn(async () => sheet([]));

    await expect(codeOf(service.preview(FIELDS, VIEWER(), load))).resolves.toBe('INVALID_COMPANY');
    expect(load).not.toHaveBeenCalled();
  });

  it('refuses an unknown or inactive company with the same answer', async () => {
    const missing = setup({ company: null });
    const inactive = setup({ company: { ...COMPANY, isActive: false } });

    await expect(
      codeOf(missing.service.preview(FIELDS, globalAccess(), async () => sheet([]))),
    ).resolves.toBe('INVALID_COMPANY');
    await expect(
      codeOf(inactive.service.preview(FIELDS, globalAccess(), async () => sheet([]))),
    ).resolves.toBe('INVALID_COMPANY');
  });

  it('reports IMPORT_HEADER_NOT_FOUND', async () => {
    const { service } = setup();
    const load = async (): Promise<SheetData[]> => [
      { name: 'Sheet1', rows: [{ rowNumber: 1, cells: ['Name', 'Qty'] }] },
    ];

    await expect(codeOf(service.preview(FIELDS, MANAGER(), load))).resolves.toBe(
      'IMPORT_HEADER_NOT_FOUND',
    );
  });

  it('reports IMPORT_NO_ROWS for a header with nothing under it', async () => {
    const { service } = setup();

    await expect(codeOf(service.preview(FIELDS, MANAGER(), async () => sheet([])))).resolves.toBe(
      'IMPORT_NO_ROWS',
    );
  });

  it('reports IMPORT_TOO_MANY_ROWS above the limit', async () => {
    const { service } = setup();
    const rows = Array.from({ length: EMPLOYEE_IMPORT_MAX_ROWS + 1 }, (_, index) => [
      String(index + 1),
      `UIEPL/HO/${index + 1}`,
      `Person ${index + 1}`,
      '',
      '',
      '',
    ]);

    await expect(codeOf(service.preview(FIELDS, MANAGER(), async () => sheet(rows)))).resolves.toBe(
      'IMPORT_TOO_MANY_ROWS',
    );
  });

  it('returns the sheet, header row, checked rows and summary', async () => {
    const { service } = setup();
    const result = await service.preview(FIELDS, MANAGER(), async () =>
      sheet([
        ['1', 'UIEPL/HO/101', 'Asha Rao', 'Civil Engineer', '15-03-2022', 'asha@example.test'],
        ['2', 'UIEPL/HO/102', 'Vikram Rao', 'Welder', '', ''],
      ]),
    );

    expect(result).toMatchObject({ sheetName: 'Sheet1', headerRowNumber: 1 });
    expect(result.rows[0]).toMatchObject({ status: 'READY', designationId: CIVIL });
    expect(result.summary).toEqual({ total: 2, ready: 1, warning: 1, error: 0 });
    expect(result.unmatchedDesignations).toEqual([{ text: 'Welder', rows: 1 }]);
  });

  it('reads users only when users are to be created', async () => {
    const { service, tx } = setup();
    const load = async () => sheet([['1', 'UIEPL/HO/101', 'Asha Rao', '', '', '']]);

    await service.preview(FIELDS, MANAGER(), load);

    expect(tx.user.findMany).not.toHaveBeenCalled();

    await service.preview({ ...FIELDS, createUsers: true }, MANAGER(), load);

    expect(tx.user.findMany).toHaveBeenCalledTimes(1);
  });
});

describe('EmployeeImportService.check', () => {
  it('flags a code that is already saved, in any company', async () => {
    const { service } = setup({
      employees: [{ code: 'UIEPL/HO/101', fullName: 'Meera Nair', officialEmail: null }],
    });
    const result = await service.check({ ...FIELDS, rows: [gridRow(1), gridRow(2)] }, MANAGER());

    expect(result.summary).toEqual({ total: 2, ready: 1, warning: 0, error: 1 });
    expect(result.rows[0]?.issues[0]).toMatchObject({
      code: 'DUPLICATE_EXISTING',
      refCode: 'UIEPL/HO/101',
      refText: 'Meera Nair',
    });
  });
});

describe('EmployeeImportService.commit', () => {
  it('refuses a company the user only views and writes nothing', async () => {
    const { service, prisma } = setup();

    await expect(
      codeOf(service.commit({ ...FIELDS, rows: [gridRow(2)] }, ACTOR, VIEWER())),
    ).resolves.toBe('INVALID_COMPANY');
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('refuses a weak temporary password before hashing or opening the transaction', async () => {
    const { service, prisma, passwords } = setup();

    for (const temporaryPassword of ['short1', 'abcdefghij', '12345678', '']) {
      await expect(
        codeOf(
          service.commit(
            { ...FIELDS, createUsers: true, temporaryPassword, rows: [gridRow(2)] },
            ACTOR,
            globalAccess(),
          ),
        ),
      ).resolves.toBe('VALIDATION_ERROR');
    }

    expect(passwords.hash).not.toHaveBeenCalled();
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('creates good rows with gap-free Employee Nos, skips red rows, audits each row', async () => {
    const { service, tx, audit, passwords } = setup();
    const result = await service.commit(
      {
        ...FIELDS,
        rows: [
          gridRow(2),
          gridRow(3, { fullName: '' }),
          gridRow(4, { designationText: 'Welder', dateOfJoining: '' }),
        ],
      },
      ACTOR,
      MANAGER(),
    );

    expect(result).toMatchObject({
      imported: 2,
      skipped: 1,
      usersCreated: 0,
      firstEmployeeNo: 'EMP-000008',
      lastEmployeeNo: 'EMP-000009',
    });
    expect(result.rows.map((row) => row.employeeNo)).toEqual(['EMP-000008', null, 'EMP-000009']);
    expect(result.rows.map((row) => row.code)).toEqual(['UIEPL/HO/102', null, 'UIEPL/HO/104']);
    expect(result.rows[1]?.issues.map((issue) => issue.code)).toContain('FULL_NAME_REQUIRED');

    const data = tx.employee.createMany.mock.calls[0]?.[0].data;

    expect(data).toHaveLength(2);
    expect(data?.[0]).toMatchObject({
      employeeNo: 'EMP-000008',
      code: 'UIEPL/HO/102',
      fullName: 'Ravi Shah',
      companyId: COMPANY_ID,
      designationId: CIVIL,
      dateOfJoining: new Date('2022-03-15T00:00:00.000Z'),
      officialEmail: 'ravi.2@example.test',
      userId: null,
      createdById: ACTOR,
      updatedById: ACTOR,
    });
    expect(data?.[1]).toMatchObject({
      employeeNo: 'EMP-000009',
      designationId: null,
      dateOfJoining: null,
    });
    expect(tx.user.createMany).not.toHaveBeenCalled();
    expect(passwords.hash).not.toHaveBeenCalled();
    expect(audit.recordMany).toHaveBeenCalledTimes(1);
    expect(audit.recordMany.mock.calls[0]?.[1]).toEqual([
      expect.objectContaining({
        action: 'CREATE',
        entityType: 'Employee',
        companyId: COMPANY_ID,
        actorUserId: ACTOR,
        after: expect.objectContaining({
          employeeNo: 'EMP-000008',
          company: 'UIEPL',
          designation: 'Civil Engineer',
          dateOfJoining: '2022-03-15',
          user: null,
        }),
      }),
      expect.objectContaining({ entityType: 'Employee' }),
    ]);
  });

  it('checks again inside the transaction, so a code saved meanwhile is skipped', async () => {
    const { service, tx } = setup({
      employees: [{ code: 'uiepl/ho/102', fullName: 'Meera Nair', officialEmail: null }],
    });
    const result = await service.commit(
      { ...FIELDS, rows: [gridRow(2), gridRow(3)] },
      ACTOR,
      globalAccess(),
    );

    expect(result).toMatchObject({ imported: 1, skipped: 1, firstEmployeeNo: 'EMP-000008' });
    expect(result.rows[0]?.issues[0]?.code).toBe('DUPLICATE_EXISTING');
    expect(tx.employee.createMany.mock.calls[0]?.[0].data).toHaveLength(1);
  });

  it('creates linked users with one shared password hash and keeps the password out of the audit', async () => {
    const { service, tx, audit, passwords } = setup();
    const result = await service.commit(
      {
        ...FIELDS,
        createUsers: true,
        temporaryPassword: 'Temp1234',
        rows: [gridRow(2), gridRow(3, { officialEmail: 'NA' })],
      },
      ACTOR,
      globalAccess(),
    );

    expect(result).toMatchObject({ imported: 2, skipped: 0, usersCreated: 2 });
    expect(result.rows.map((row) => row.userCreated)).toEqual([true, true]);
    expect(passwords.hash).toHaveBeenCalledTimes(1);
    expect(passwords.hash).toHaveBeenCalledWith('Temp1234');

    const users = (tx.user.createMany.mock.calls[0]?.[0].data ?? []) as { id: string }[];
    const employees = (tx.employee.createMany.mock.calls[0]?.[0].data ?? []) as {
      userId: string;
    }[];

    expect(users).toHaveLength(2);
    expect(users[0]).toMatchObject({
      username: 'UIEPL/HO/102',
      displayName: 'Ravi Shah',
      email: 'ravi.2@example.test',
      passwordHash: 'hashed-value',
      isActive: true,
      mustChangePassword: true,
      createdById: ACTOR,
    });
    expect(users[1]).toMatchObject({ username: 'UIEPL/HO/103', email: null });
    expect(employees.map((employee) => employee.userId)).toEqual(users.map((user) => user.id));
    expect(audit.recordMany).toHaveBeenCalledTimes(2);
    expect(audit.recordMany.mock.calls[0]?.[1]).toHaveLength(2);
    expect(audit.recordMany.mock.calls[1]?.[1]).toEqual([
      expect.objectContaining({ entityType: 'User', action: 'CREATE', entityId: users[0]?.id }),
      expect.objectContaining({ entityType: 'User', entityId: users[1]?.id }),
    ]);

    const written = JSON.stringify(audit.recordMany.mock.calls);

    expect(written).not.toContain('Temp1234');
    expect(written).not.toContain('hashed-value');
  });

  it('skips a row whose username or user email is taken, only when users are created', async () => {
    const existing = { users: [{ username: 'uiepl/ho/102', email: null }] };
    const without = setup(existing);
    const withUsers = setup(existing);

    await expect(
      without.service.commit({ ...FIELDS, rows: [gridRow(2)] }, ACTOR, globalAccess()),
    ).resolves.toMatchObject({ imported: 1, skipped: 0 });

    const result = await withUsers.service.commit(
      { ...FIELDS, createUsers: true, temporaryPassword: 'Temp1234', rows: [gridRow(2)] },
      ACTOR,
      globalAccess(),
    );

    expect(result).toMatchObject({ imported: 0, skipped: 1, usersCreated: 0 });
    expect(result.rows[0]?.issues[0]?.code).toBe('USERNAME_TAKEN');
    expect(withUsers.tx.user.createMany).not.toHaveBeenCalled();
    expect(withUsers.tx.employee.createMany).not.toHaveBeenCalled();
  });

  it('writes nothing when every row is red', async () => {
    const { service, tx, audit } = setup();
    const result = await service.commit(
      { ...FIELDS, rows: [gridRow(2, { fullName: '' })] },
      ACTOR,
      globalAccess(),
    );

    expect(result).toMatchObject({
      imported: 0,
      skipped: 1,
      usersCreated: 0,
      firstEmployeeNo: null,
      lastEmployeeNo: null,
    });
    expect(tx.employee.createMany).not.toHaveBeenCalled();
    expect(audit.recordMany).not.toHaveBeenCalled();
  });
});
