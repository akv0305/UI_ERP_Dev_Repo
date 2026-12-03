import {
  EMPLOYEE_CODE_PATTERN,
  EMPLOYEE_IMPORT_CODE_MAX,
  EMPLOYEE_IMPORT_FULL_NAME_MAX,
  EMPLOYEE_IMPORT_WARNING_CODES,
  emailMatchesDomain,
  isEmailPlaceholder,
  normalizeEmployeeCode,
  normalizeImportEmail,
  normalizeText,
  type EmployeeImportCheckResponse,
  type EmployeeImportIssue,
  type EmployeeImportIssueCode,
  type EmployeeImportRowInput,
  type EmployeeImportRowResult,
  type EmployeeImportUnmatched,
} from '@uie/contracts';
import { isoToDayFirst, parseJoiningDate } from './employee-import-dates';

/** An active designation: the only valid pick (OQ-156). */
export interface DesignationRef {
  id: string;
  name: string;
}

/** A saved employee of any company: codes and emails are unique across companies (OQ-136). */
export interface ExistingEmployeeRef {
  code: string;
  fullName: string;
  officialEmail: string | null;
}

/** A saved user: username and email must be free when users are created (OQ-159). */
export interface ExistingUserRef {
  username: string;
  email: string | null;
}

export interface EmployeeImportRefs {
  /** The chosen company's official email domain (lower-case, no "@"), or null when it has none. */
  emailDomain: string | null;
  designations: readonly DesignationRef[];
  employees: readonly ExistingEmployeeRef[];
  users: readonly ExistingUserRef[];
}

export interface EmployeeImportCheckOptions {
  /** OQ-159: username and user email clashes are red only when this is on. */
  createUsers: boolean;
  /** Today in IST, YYYY-MM-DD (todayIst): a later joining date is yellow (OQ-157). */
  today: string;
}

/** Same comparison as the designation unique index: whitespace collapsed, case ignored. */
export function nameKey(text: string): string {
  return normalizeText(text).toLowerCase();
}

/** Checks every row against the master and against earlier rows of the same file (OQ-152 to OQ-163). */
export function checkEmployeeRows(
  rows: readonly EmployeeImportRowInput[],
  refs: EmployeeImportRefs,
  options: EmployeeImportCheckOptions,
): EmployeeImportRowResult[] {
  const activeDesignationIds = new Set(refs.designations.map((designation) => designation.id));
  const designationIndex = new Map<string, string | null>();

  for (const designation of refs.designations) {
    const key = nameKey(designation.name);
    const current = designationIndex.get(key);

    if (current === undefined) {
      designationIndex.set(key, designation.id);
    } else if (current !== designation.id) {
      designationIndex.set(key, null);
    }
  }

  const existingByCode = new Map<string, ExistingEmployeeRef>();
  const existingByEmail = new Map<string, ExistingEmployeeRef>();

  for (const employee of refs.employees) {
    const code = normalizeEmployeeCode(employee.code);

    if (!existingByCode.has(code)) {
      existingByCode.set(code, employee);
    }

    if (employee.officialEmail !== null) {
      const email = employee.officialEmail.trim().toLowerCase();

      if (!existingByEmail.has(email)) {
        existingByEmail.set(email, employee);
      }
    }
  }

  const usersByName = new Map<string, ExistingUserRef>();
  const usersByEmail = new Map<string, ExistingUserRef>();

  for (const user of refs.users) {
    const name = user.username.toLowerCase();

    if (!usersByName.has(name)) {
      usersByName.set(name, user);
    }

    if (user.email !== null) {
      const email = user.email.trim().toLowerCase();

      if (!usersByEmail.has(email)) {
        usersByEmail.set(email, user);
      }
    }
  }

  const fileCodes = new Map<string, number>();
  const fileEmails = new Map<string, number>();

  return rows.map((row) => {
    const issues: EmployeeImportIssue[] = [];
    const add = (
      issueCode: EmployeeImportIssueCode,
      ref: { refCode?: string; refText?: string; refRow?: number } = {},
    ): void => {
      issues.push({
        code: issueCode,
        severity: EMPLOYEE_IMPORT_WARNING_CODES.includes(issueCode) ? 'warning' : 'error',
        refCode: ref.refCode ?? null,
        refText: ref.refText ?? null,
        refRow: ref.refRow ?? null,
      });
    };

    // Employee Code: first copy in the file is kept, later copies are red (OQ-152, OQ-155).
    const code = normalizeEmployeeCode(row.code);
    let codeUsable = false;

    if (code === '') {
      add('CODE_REQUIRED');
    } else if (code.length > EMPLOYEE_IMPORT_CODE_MAX) {
      add('CODE_TOO_LONG');
    } else if (!EMPLOYEE_CODE_PATTERN.test(code)) {
      add('CODE_INVALID');
    } else {
      const existing = existingByCode.get(code);
      const firstRow = fileCodes.get(code);

      if (existing !== undefined) {
        add('DUPLICATE_EXISTING', { refCode: existing.code, refText: existing.fullName });
      } else if (firstRow !== undefined) {
        add('DUPLICATE_IN_FILE', { refRow: firstRow });
      } else {
        fileCodes.set(code, row.rowNumber);
        codeUsable = true;
      }
    }

    // The username is the Employee Code (OQ-159); only checked when users are created.
    if (options.createUsers && codeUsable) {
      const user = usersByName.get(code.toLowerCase());

      if (user !== undefined) {
        add('USERNAME_TAKEN', { refCode: user.username });
      }
    }

    const fullName = normalizeText(row.fullName);

    if (fullName === '') {
      add('FULL_NAME_REQUIRED');
    } else if (fullName.length > EMPLOYEE_IMPORT_FULL_NAME_MAX) {
      add('FULL_NAME_TOO_LONG');
    }

    // Designation: a pick wins while it is still active; else a match on the file's spelling (OQ-156).
    const designationText = normalizeText(row.designationText);
    let designationId: string | null = null;

    if (row.designationId !== null) {
      if (activeDesignationIds.has(row.designationId)) {
        designationId = row.designationId;
      } else {
        add('DESIGNATION_NOT_MATCHED');
      }
    } else if (designationText !== '') {
      designationId = designationIndex.get(nameKey(designationText)) ?? null;

      if (designationId === null) {
        add('DESIGNATION_NOT_MATCHED');
      }
    }

    // Date of joining: blank = none; unreadable = red; later than today = yellow (OQ-157, OQ-164).
    let dateOfJoining = row.dateOfJoining.trim();

    if (dateOfJoining !== '') {
      const iso = parseJoiningDate(dateOfJoining);

      if (iso === null) {
        add('DATE_OF_JOINING_INVALID');
      } else {
        dateOfJoining = isoToDayFirst(iso);

        if (iso > options.today) {
          add('DATE_OF_JOINING_IN_FUTURE');
        }
      }
    }

    // Email: placeholders are blank (OQ-163); one valid address on the company domain (OQ-158).
    let officialEmail = '';
    const emailText = row.officialEmail.trim();

    if (emailText !== '' && !isEmailPlaceholder(emailText)) {
      const email = normalizeImportEmail(emailText);

      if (email === null) {
        officialEmail = emailText;
        add('EMAIL_INVALID');
      } else {
        officialEmail = email;

        if (refs.emailDomain === null) {
          add('EMAIL_NO_COMPANY_DOMAIN');
        } else if (!emailMatchesDomain(email, refs.emailDomain)) {
          add('EMAIL_DOMAIN_MISMATCH');
        }

        const existing = existingByEmail.get(email);
        const firstRow = fileEmails.get(email);

        if (existing !== undefined) {
          add('EMAIL_DUPLICATE_EXISTING', { refCode: existing.code, refText: existing.fullName });
        } else if (firstRow !== undefined) {
          add('EMAIL_DUPLICATE_IN_FILE', { refRow: firstRow });
        } else {
          fileEmails.set(email, row.rowNumber);
        }

        if (options.createUsers) {
          const user = usersByEmail.get(email);

          if (user !== undefined) {
            add('USER_EMAIL_TAKEN', { refCode: user.username });
          }
        }
      }
    }

    const status = issues.some((issue) => issue.severity === 'error')
      ? 'ERROR'
      : issues.length > 0
        ? 'WARNING'
        : 'READY';

    return {
      rowNumber: row.rowNumber,
      code,
      fullName,
      designationText,
      designationId,
      dateOfJoining,
      officialEmail,
      status,
      issues,
    };
  });
}

function unmatchedDesignations(
  rows: readonly EmployeeImportRowResult[],
): EmployeeImportUnmatched[] {
  const counts = new Map<string, number>();

  for (const row of rows) {
    if (
      row.designationText !== '' &&
      row.issues.some((issue) => issue.code === 'DESIGNATION_NOT_MATCHED')
    ) {
      counts.set(row.designationText, (counts.get(row.designationText) ?? 0) + 1);
    }
  }

  return [...counts.entries()]
    .map(([text, count]) => ({ text, rows: count }))
    .sort((a, b) => b.rows - a.rows || a.text.localeCompare(b.text));
}

export function summariseEmployeeRows(
  rows: EmployeeImportRowResult[],
): EmployeeImportCheckResponse {
  return {
    rows,
    summary: {
      total: rows.length,
      ready: rows.filter((row) => row.status === 'READY').length,
      warning: rows.filter((row) => row.status === 'WARNING').length,
      error: rows.filter((row) => row.status === 'ERROR').length,
    },
    unmatchedDesignations: unmatchedDesignations(rows),
  };
}
