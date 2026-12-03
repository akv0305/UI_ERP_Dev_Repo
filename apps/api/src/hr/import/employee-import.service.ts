import { randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import {
  EMPLOYEE_IMPORT_MAX_ROWS,
  EMPLOYEE_NO_DIGITS,
  EMPLOYEE_NO_PREFIX,
  PasswordPolicy,
  formatMasterCode,
  type EmployeeImportCheckRequest,
  type EmployeeImportCheckResponse,
  type EmployeeImportCommitRequest,
  type EmployeeImportCommitResponse,
  type EmployeeImportPreviewFields,
  type EmployeeImportPreviewResponse,
} from '@uie/contracts';
import type { AccessContext } from '../../access/access-context';
import { AuditService, type AuditRecordInput } from '../../audit/audit.service';
import { PasswordService } from '../../auth/password.service';
import type { SheetData } from '../../items/import/import-sheet';
import { EMPLOYEE_SERIES, lockSeries, nextNumber } from '../../masters/code-series';
import { toDateOnly } from '../../masters/master-helpers';
import { canManage } from '../../masters/scope';
import { PrismaService } from '../../prisma/prisma.service';
import { EMPLOYEE_PERMISSIONS } from '../employees.service';
import { todayIst } from '../hr-dates';
import { guardEmployeeUnique, guardUserUnique, invalidCompany } from '../hr-errors';
import { parseJoiningDate } from './employee-import-dates';
import {
  importHeaderNotFound,
  importNoRows,
  importTooManyRows,
  temporaryPasswordInvalid,
} from './employee-import-errors';
import {
  checkEmployeeRows,
  summariseEmployeeRows,
  type EmployeeImportRefs,
} from './employee-import-matching';
import { extractEmployeeRows, findEmployeeHeader } from './employee-import-sheet';

/** Up to 2,000 employees (and users) go in one transaction, so it gets more time than Prisma's default 5 s. */
const IMPORT_TX_OPTIONS = { maxWait: 10_000, timeout: 60_000 };

type RefsClient = Pick<Prisma.TransactionClient, 'designation' | 'employee' | 'user'>;

interface ImportCompany {
  id: string;
  code: string;
  isActive: boolean;
  emailDomain: string | null;
}

function orNull(value: string): string | null {
  return value === '' ? null : value;
}

/** Preview, "check again" and import of employees from Excel (PD-056, PD-042). No file is ever stored. */
@Injectable()
export class EmployeeImportService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly passwords: PasswordService,
  ) {}

  /** The workbook is only read after the company check, so `load` is passed in. */
  async preview(
    fields: EmployeeImportPreviewFields,
    access: AccessContext,
    load: () => Promise<readonly SheetData[]>,
  ): Promise<EmployeeImportPreviewResponse> {
    const company = await this.requireCompany(fields.companyId, access);
    const header = findEmployeeHeader(await load());

    if (header === null) {
      throw importHeaderNotFound();
    }

    const rows = extractEmployeeRows(header);

    if (rows.length === 0) {
      throw importNoRows();
    }

    if (rows.length > EMPLOYEE_IMPORT_MAX_ROWS) {
      throw importTooManyRows();
    }

    const refs = await this.loadRefs(company, fields.createUsers);

    return {
      sheetName: header.sheet.name,
      headerRowNumber: header.headerRowNumber,
      ...summariseEmployeeRows(
        checkEmployeeRows(rows, refs, { createUsers: fields.createUsers, today: todayIst() }),
      ),
    };
  }

  async check(
    request: EmployeeImportCheckRequest,
    access: AccessContext,
  ): Promise<EmployeeImportCheckResponse> {
    const company = await this.requireCompany(request.companyId, access);
    const refs = await this.loadRefs(company, request.createUsers);

    return summariseEmployeeRows(
      checkEmployeeRows(request.rows, refs, {
        createUsers: request.createUsers,
        today: todayIst(),
      }),
    );
  }

  /**
   * Imports the grid. Every row is checked again inside the transaction, under the Employee No.
   * lock, so a duplicate saved meanwhile is still caught. Red rows are skipped; the rest get
   * gap-free Employee Nos in file order, each with its own Audit Log entry. With createUsers each
   * of them also gets a sign-in user (username = code, no roles, password change forced, OQ-159).
   */
  async commit(
    request: EmployeeImportCommitRequest,
    actorId: string,
    access: AccessContext,
  ): Promise<EmployeeImportCommitResponse> {
    const company = await this.requireCompany(request.companyId, access);
    const passwordHash = request.createUsers
      ? await this.hashTemporaryPassword(request.temporaryPassword)
      : null;

    return this.prisma.$transaction(async (tx) => {
      await lockSeries(tx, EMPLOYEE_SERIES);

      const refs = await this.loadRefs(company, request.createUsers, tx);
      const checked = checkEmployeeRows(request.rows, refs, {
        createUsers: request.createUsers,
        today: todayIst(),
      });
      const first = await nextNumber(tx, EMPLOYEE_SERIES);
      const records = checked
        .filter((row) => row.status !== 'ERROR')
        .map((row, index) => ({
          row,
          id: randomUUID(),
          userId: passwordHash === null ? null : randomUUID(),
          employeeNo: formatMasterCode(EMPLOYEE_NO_PREFIX, EMPLOYEE_NO_DIGITS, first + index),
          dateOfJoining: row.dateOfJoining === '' ? null : parseJoiningDate(row.dateOfJoining),
        }));
      const userData = records.flatMap(({ row, userId }): Prisma.UserCreateManyInput[] =>
        userId === null || passwordHash === null
          ? []
          : [
              {
                id: userId,
                username: row.code,
                displayName: row.fullName,
                email: orNull(row.officialEmail),
                passwordHash,
                isActive: true,
                mustChangePassword: true,
                createdById: actorId,
                updatedById: actorId,
              },
            ],
      );

      if (records.length > 0) {
        const designationNames = new Map(
          refs.designations.map((designation) => [designation.id, designation.name]),
        );

        if (userData.length > 0) {
          await guardUserUnique(() => tx.user.createMany({ data: userData }));
        }

        await guardEmployeeUnique(() =>
          tx.employee.createMany({
            data: records.map(
              ({ row, id, userId, employeeNo, dateOfJoining }): Prisma.EmployeeCreateManyInput => ({
                id,
                employeeNo,
                code: row.code,
                fullName: row.fullName,
                companyId: company.id,
                designationId: row.designationId,
                dateOfJoining: toDateOnly(dateOfJoining),
                officialEmail: orNull(row.officialEmail),
                userId,
                createdById: actorId,
                updatedById: actorId,
              }),
            ),
          }),
        );

        await this.audit.recordMany(
          tx,
          records.map(({ row, id, userId, employeeNo, dateOfJoining }): AuditRecordInput => ({
            actorUserId: actorId,
            action: 'CREATE',
            entityType: 'Employee',
            entityId: id,
            companyId: company.id,
            before: null,
            after: {
              employeeNo,
              code: row.code,
              fullName: row.fullName,
              company: company.code,
              designation:
                row.designationId === null
                  ? null
                  : (designationNames.get(row.designationId) ?? null),
              workLocationType: null,
              project: null,
              site: null,
              dateOfJoining,
              dateOfLeaving: null,
              officialEmail: orNull(row.officialEmail),
              mobile: null,
              user: userId === null ? null : row.code,
              isActive: true,
            },
          })),
        );

        if (userData.length > 0) {
          await this.audit.recordMany(
            tx,
            records.flatMap(({ row, userId }): AuditRecordInput[] =>
              userId === null
                ? []
                : [
                    {
                      actorUserId: actorId,
                      action: 'CREATE',
                      entityType: 'User',
                      entityId: userId,
                      before: null,
                      after: {
                        username: row.code,
                        email: orNull(row.officialEmail),
                        displayName: row.fullName,
                        isActive: true,
                        mustChangePassword: true,
                        assignments: [],
                      },
                    },
                  ],
            ),
          );
        }
      }

      const byRow = new Map(records.map((record) => [record.row.rowNumber, record]));

      return {
        imported: records.length,
        skipped: checked.length - records.length,
        usersCreated: userData.length,
        firstEmployeeNo: records[0]?.employeeNo ?? null,
        lastEmployeeNo: records[records.length - 1]?.employeeNo ?? null,
        rows: checked.map((row) => {
          const record = byRow.get(row.rowNumber);

          return {
            rowNumber: row.rowNumber,
            employeeNo: record?.employeeNo ?? null,
            code: record === undefined ? null : row.code,
            userCreated: record !== undefined && record.userId !== null,
            issues: row.issues,
          };
        }),
      };
    }, IMPORT_TX_OPTIONS);
  }

  /** Not found, inactive or not managed by the user: one answer, so existence is not revealed (as create). */
  private async requireCompany(companyId: string, access: AccessContext): Promise<ImportCompany> {
    const company = await this.prisma.company.findUnique({
      where: { id: companyId },
      select: { id: true, code: true, isActive: true, emailDomain: true },
    });

    if (
      company === null ||
      !company.isActive ||
      !canManage(access, EMPLOYEE_PERMISSIONS, { companyId: company.id })
    ) {
      throw invalidCompany();
    }

    return company;
  }

  /** The policy of every password (PD-029); one hash is shared by all users of the import. */
  private async hashTemporaryPassword(temporaryPassword: string | undefined): Promise<string> {
    const parsed = PasswordPolicy.safeParse(temporaryPassword ?? '');

    if (!parsed.success) {
      throw temporaryPasswordInvalid(parsed.error.issues);
    }

    return this.passwords.hash(parsed.data);
  }

  /**
   * Active designations are the valid picks; every employee (any company, any status) counts for
   * duplicate codes and emails. Users are only read when users are created (OQ-159).
   */
  private async loadRefs(
    company: ImportCompany,
    createUsers: boolean,
    client: RefsClient = this.prisma,
  ): Promise<EmployeeImportRefs> {
    const [designations, employees, users] = await Promise.all([
      client.designation.findMany({
        where: { isActive: true },
        select: { id: true, name: true },
      }),
      client.employee.findMany({
        select: { code: true, fullName: true, officialEmail: true },
      }),
      createUsers
        ? client.user.findMany({ select: { username: true, email: true } })
        : Promise.resolve([]),
    ]);

    return { emailDomain: company.emailDomain, designations, employees, users };
  }
}
