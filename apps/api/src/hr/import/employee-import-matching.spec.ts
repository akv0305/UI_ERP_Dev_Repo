import type { EmployeeImportRowInput } from '@uie/contracts';
import {
  checkEmployeeRows,
  summariseEmployeeRows,
  type EmployeeImportRefs,
} from './employee-import-matching';

const CIVIL = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1';
const SURVEYOR = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2';
const INACTIVE = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa3';

const REFS: EmployeeImportRefs = {
  emailDomain: 'example.test',
  designations: [
    { id: CIVIL, name: 'Civil Engineer' },
    { id: SURVEYOR, name: 'Surveyor' },
  ],
  employees: [
    { code: 'UIEPL/HO/001', fullName: 'Meera Nair', officialEmail: 'meera.nair@example.test' },
  ],
  users: [{ username: 'UIEPL/HO/050', email: 'kiran.das@example.test' }],
};

const OPTIONS = { createUsers: false, today: '2026-12-03' };

/** Every row gets its own code and email unless a test overrides them. */
function row(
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

function codes(result: { issues: { code: string }[] }): string[] {
  return result.issues.map((issue) => issue.code);
}

describe('checkEmployeeRows', () => {
  it('accepts a clean row and returns it in the stored form', () => {
    const [result] = checkEmployeeRows(
      [
        row(2, {
          code: ' uiepl/ho/110 ',
          designationText: 'civil   engineer',
          officialEmail: 'Ravi.Shah@Example.Test',
        }),
      ],
      REFS,
      OPTIONS,
    );

    expect(result).toMatchObject({
      status: 'READY',
      code: 'UIEPL/HO/110',
      designationText: 'civil engineer',
      designationId: CIVIL,
      dateOfJoining: '15-03-2022',
      officialEmail: 'ravi.shah@example.test',
    });
    expect(result?.issues).toEqual([]);
  });

  it('flags a missing, invalid, too long, existing or repeated Employee Code red', () => {
    const results = checkEmployeeRows(
      [
        row(2, { code: '' }),
        row(3, { code: 'AB!' }),
        row(4, { code: 'A'.repeat(41) }),
        row(5, { code: ' uiepl / ho / 001 ' }),
        row(6, { code: 'UIEPL/HO/200' }),
        row(7, { code: 'uiepl/ho/200' }),
      ],
      REFS,
      OPTIONS,
    );

    expect(codes(results[0]!)).toEqual(['CODE_REQUIRED']);
    expect(codes(results[1]!)).toEqual(['CODE_INVALID']);
    expect(codes(results[2]!)).toEqual(['CODE_TOO_LONG']);
    expect(results[3]?.issues[0]).toMatchObject({
      code: 'DUPLICATE_EXISTING',
      refCode: 'UIEPL/HO/001',
      refText: 'Meera Nair',
    });
    expect(results[4]?.status).toBe('READY');
    expect(results[5]?.issues[0]).toMatchObject({ code: 'DUPLICATE_IN_FILE', refRow: 6 });
    expect(results.slice(0, 4).every((result) => result.status === 'ERROR')).toBe(true);
    expect(results[5]?.status).toBe('ERROR');
  });

  it('requires a full name', () => {
    const [result] = checkEmployeeRows([row(2, { fullName: '   ' })], REFS, OPTIONS);

    expect(codes(result!)).toEqual(['FULL_NAME_REQUIRED']);
    expect(result?.status).toBe('ERROR');
  });

  it('makes an unmatched or inactive designation yellow and imports it without one', () => {
    const results = checkEmployeeRows(
      [
        row(2, { designationText: 'Welder' }),
        row(3, { designationText: 'Civil Engineer', designationId: INACTIVE }),
        row(4, { designationText: '' }),
        row(5, { designationText: 'Whatever', designationId: SURVEYOR }),
      ],
      REFS,
      OPTIONS,
    );

    expect(results[0]).toMatchObject({ status: 'WARNING', designationId: null });
    expect(codes(results[0]!)).toEqual(['DESIGNATION_NOT_MATCHED']);
    expect(results[1]).toMatchObject({ status: 'WARNING', designationId: null });
    expect(results[2]).toMatchObject({ status: 'READY', designationId: null });
    expect(results[3]).toMatchObject({ status: 'READY', designationId: SURVEYOR });
    expect(summariseEmployeeRows(results).unmatchedDesignations).toEqual([
      { text: 'Civil Engineer', rows: 1 },
      { text: 'Welder', rows: 1 },
    ]);
  });

  it('reads the date of joining: valid forms, unreadable red, future yellow, blank none', () => {
    const results = checkEmployeeRows(
      [
        row(2, { dateOfJoining: '15-Mar-2022' }),
        row(3, { dateOfJoining: '15-03-22' }),
        row(4, { dateOfJoining: '15-03-2027' }),
        row(5, { dateOfJoining: '' }),
        row(6, { dateOfJoining: '03-12-2026' }),
      ],
      REFS,
      OPTIONS,
    );

    expect(results[0]).toMatchObject({ status: 'READY', dateOfJoining: '15-03-2022' });
    expect(codes(results[1]!)).toEqual(['DATE_OF_JOINING_INVALID']);
    expect(results[1]?.status).toBe('ERROR');
    expect(results[1]?.dateOfJoining).toBe('15-03-22');
    expect(codes(results[2]!)).toEqual(['DATE_OF_JOINING_IN_FUTURE']);
    expect(results[2]?.status).toBe('WARNING');
    expect(results[3]).toMatchObject({ status: 'READY', dateOfJoining: '' });
    expect(results[4]?.status).toBe('READY');
  });

  it('treats placeholders as no email and several addresses as invalid', () => {
    const results = checkEmployeeRows(
      [
        row(2, { officialEmail: 'NA' }),
        row(3, { officialEmail: ' n/a ' }),
        row(4, { officialEmail: '--' }),
        row(5, { officialEmail: 'a.one@example.test, b.two@example.test' }),
        row(6, { officialEmail: 'not an email' }),
      ],
      REFS,
      OPTIONS,
    );

    expect(results[0]).toMatchObject({ status: 'READY', officialEmail: '' });
    expect(results[1]).toMatchObject({ status: 'READY', officialEmail: '' });
    expect(results[2]).toMatchObject({ status: 'READY', officialEmail: '' });
    expect(codes(results[3]!)).toEqual(['EMAIL_INVALID']);
    expect(codes(results[4]!)).toEqual(['EMAIL_INVALID']);
  });

  it('checks the email against the company domain and against other employees', () => {
    const results = checkEmployeeRows(
      [
        row(2, { officialEmail: 'ravi@other.test' }),
        row(3, { officialEmail: 'MEERA.NAIR@example.test' }),
        row(4, { officialEmail: 'same.person@example.test' }),
        row(5, { officialEmail: 'same.person@example.test' }),
      ],
      REFS,
      OPTIONS,
    );

    expect(codes(results[0]!)).toEqual(['EMAIL_DOMAIN_MISMATCH']);
    expect(results[1]?.issues[0]).toMatchObject({
      code: 'EMAIL_DUPLICATE_EXISTING',
      refCode: 'UIEPL/HO/001',
    });
    expect(results[2]?.status).toBe('READY');
    expect(results[3]?.issues[0]).toMatchObject({ code: 'EMAIL_DUPLICATE_IN_FILE', refRow: 4 });
  });

  it('is red when the company has no official email domain (OQ-158)', () => {
    const [result] = checkEmployeeRows(
      [row(2, { officialEmail: 'ravi@example.test' })],
      { ...REFS, emailDomain: null },
      OPTIONS,
    );

    expect(codes(result!)).toEqual(['EMAIL_NO_COMPANY_DOMAIN']);
    expect(result?.status).toBe('ERROR');
  });

  it('checks usernames and user emails only when users are created (OQ-159)', () => {
    const rows = [
      row(2, { code: 'UIEPL/HO/050' }),
      row(3, { officialEmail: 'kiran.das@example.test' }),
    ];
    const without = checkEmployeeRows(rows, REFS, OPTIONS);
    const withUsers = checkEmployeeRows(rows, REFS, { ...OPTIONS, createUsers: true });

    expect(without.map((result) => result.status)).toEqual(['READY', 'READY']);
    expect(withUsers[0]?.issues[0]).toMatchObject({
      code: 'USERNAME_TAKEN',
      refCode: 'UIEPL/HO/050',
    });
    expect(withUsers[1]?.issues[0]).toMatchObject({
      code: 'USER_EMAIL_TAKEN',
      refCode: 'UIEPL/HO/050',
    });
  });

  it('summarises counts per colour', () => {
    const summary = summariseEmployeeRows(
      checkEmployeeRows(
        [row(2), row(3, { fullName: '' }), row(4, { designationText: 'Welder' })],
        REFS,
        OPTIONS,
      ),
    ).summary;

    expect(summary).toEqual({ total: 3, ready: 1, warning: 1, error: 1 });
  });
});
