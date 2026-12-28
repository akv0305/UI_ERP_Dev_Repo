import { randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import {
  BOQ_IMPORT_MAX_ROWS,
  EDITABLE_BOQ_STATUSES,
  OPEN_BOQ_STATUSES,
  type BoqImportCheckRequest,
  type BoqImportCheckResponse,
  type BoqImportCommitResponse,
  type BoqImportPreviewFields,
  type BoqImportPreviewResponse,
  type BoqImportRowInput,
} from '@uie/contracts';
import type { AccessContext } from '../../access/access-context';
import { AuditService, type AuditRecordInput } from '../../audit/audit.service';
import type { SheetData } from '../../items/import/import-sheet';
import { parentInactive } from '../../masters/hierarchy-errors';
import { isUniqueViolation, notFound } from '../../masters/master-helpers';
import { assertManageable } from '../../masters/scope';
import { PrismaService } from '../../prisma/prisma.service';
import { lockTree } from '../../wbs/wbs-nodes.service';
import { invalidBoqLines, invalidBoqStatus } from '../boq-errors';
import { MAX_PAISE, money, sumPaise } from '../boq-math';
import { boqRevisionInclude, toBoqAuditSnapshot } from '../boq.mapper';
import { BOQ_PERMISSIONS } from '../boq.service';
import { importHeaderNotFound, importNoRows, importTooManyRows } from './boq-import-errors';
import {
  boqCodeKey,
  checkBoqRows,
  summariseBoqRows,
  type BoqImportRecord,
} from './boq-import-matching';
import { extractBoqRows, findBoqHeader } from './boq-import-sheet';

/** Up to 2,000 lines and their audit rows go in one transaction (Prisma's default is 5 s). */
const IMPORT_TX_OPTIONS = { maxWait: 10_000, timeout: 60_000 };

const SUBMITTED_MESSAGE = 'This BoQ is waiting for approval, so nothing can be imported into it.';
const NEW_REVISION_MESSAGE = 'The BoQ is approved. Create a new revision, then import into it.';
const CHANGED_BY_SOMEONE_ELSE = 'This BoQ was changed by someone else. Reload and try again.';

type ImportClient = Pick<Prisma.TransactionClient, 'wbsNode' | 'item' | 'boqRevision'>;

interface ImportProject {
  id: string;
  companyId: string;
  isActive: boolean;
}

/** Preview, "check again" and import of BoQ lines from Excel (PD-057, PD-042). No file is stored. */
@Injectable()
export class BoqImportService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  /** The workbook is only read after the target checks, so `load` is passed in. */
  async preview(
    fields: BoqImportPreviewFields,
    access: AccessContext,
    load: () => Promise<readonly SheetData[]>,
  ): Promise<BoqImportPreviewResponse> {
    await this.requireProject(fields.projectId, access);
    await this.requireTarget(fields.projectId, this.prisma);

    const header = findBoqHeader(await load());

    if (header === null) {
      throw importHeaderNotFound();
    }

    const rows = extractBoqRows(header);

    if (rows.length === 0) {
      throw importNoRows();
    }

    if (rows.length > BOQ_IMPORT_MAX_ROWS) {
      throw importTooManyRows();
    }

    return {
      sheetName: header.sheet.name,
      headerRowNumber: header.headerRowNumber,
      ...summariseBoqRows(await this.checkRows(fields.projectId, rows, this.prisma)),
    };
  }

  async check(
    request: BoqImportCheckRequest,
    access: AccessContext,
  ): Promise<BoqImportCheckResponse> {
    await this.requireProject(request.projectId, access);
    await this.requireTarget(request.projectId, this.prisma);

    return summariseBoqRows(await this.checkRows(request.projectId, request.rows, this.prisma));
  }

  /**
   * Imports the grid into the draft (or rejected) revision, creating revision 0 when the project has
   * no BoQ. Every row is checked again under the tree lock; red rows are skipped. Lines, total and
   * Audit Log are written in one transaction.
   */
  async commit(
    request: BoqImportCheckRequest,
    actorId: string,
    access: AccessContext,
  ): Promise<BoqImportCommitResponse> {
    const project = await this.requireProject(request.projectId, access);

    try {
      return await this.prisma.$transaction(async (tx) => {
        await lockTree(tx, project.id);

        const target = await this.requireTarget(project.id, tx);
        const checked = await this.checkRows(project.id, request.rows, tx);
        const records = checked.flatMap((row) =>
          row.record === null ? [] : [{ id: randomUUID(), ...row.record }],
        );

        if (records.length > 0) {
          await this.write(tx, project, target, records, actorId);
        }

        return {
          imported: records.length,
          skipped: checked.length - records.length,
          rows: checked.map((row) => ({
            rowNumber: row.result.rowNumber,
            imported: row.record !== null,
            issues: row.result.issues,
          })),
        };
      }, IMPORT_TX_OPTIONS);
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw invalidBoqStatus(CHANGED_BY_SOMEONE_ELSE);
      }

      throw error;
    }
  }

  private async write(
    tx: Prisma.TransactionClient,
    project: ImportProject,
    target: string | null,
    records: readonly (BoqImportRecord & { id: string })[],
    actorId: string,
  ): Promise<void> {
    let revisionId = target;

    if (revisionId === null) {
      const created = await tx.boqRevision.create({
        data: {
          projectId: project.id,
          revisionNo: 0,
          subtotal: '0.00',
          createdById: actorId,
          updatedById: actorId,
        },
        select: { id: true },
      });

      revisionId = created.id;
    }

    const id = revisionId;
    const before = await tx.boqRevision.findUniqueOrThrow({
      where: { id },
      include: boqRevisionInclude,
    });
    const previous = before.lines.map((line) => line.amount.toFixed(2));
    const total = sumPaise([...previous, ...records.map((record) => record.amount)]);

    if (total >= MAX_PAISE) {
      throw invalidBoqLines('The BoQ total is too large.');
    }

    await tx.boqLine.createMany({
      data: records.map((record) => ({ ...record, revisionId: id })),
    });

    const result = await tx.boqRevision.updateMany({
      where: { id, status: { in: [...EDITABLE_BOQ_STATUSES] } },
      data: { subtotal: money(total), updatedById: actorId },
    });

    if (result.count === 0) {
      throw invalidBoqStatus(CHANGED_BY_SOMEONE_ELSE);
    }

    const after = await tx.boqRevision.findUniqueOrThrow({
      where: { id },
      include: boqRevisionInclude,
    });
    const events: AuditRecordInput[] = [];

    if (target === null) {
      events.push({
        actorUserId: actorId,
        action: 'CREATE',
        entityType: 'BoqRevision',
        entityId: id,
        companyId: project.companyId,
        before: null,
        after: toBoqAuditSnapshot(after),
      });
    }

    const name = toBoqAuditSnapshot(after).name;
    const byId = new Map(after.lines.map((line) => [line.id, line]));
    let running = sumPaise(previous);

    // One row per line, as a line added by hand, with the running total.
    for (const record of records) {
      const line = byId.get(record.id);
      const subtotal = money(running);

      running += sumPaise([record.amount]);
      events.push({
        actorUserId: actorId,
        action: 'UPDATE',
        entityType: 'BoqRevision',
        entityId: id,
        companyId: project.companyId,
        before: { name, subtotal, line: null },
        after: {
          name,
          subtotal: money(running),
          line: {
            wbsCode: line?.wbsNode.code,
            itemCode: line?.item.code,
            quantity: line?.quantity.toFixed(3),
            rate: line?.rate.toFixed(4),
            amount: line?.amount.toFixed(2),
            remarks: line?.remarks,
          },
        },
      });
    }

    await this.audit.recordMany(tx, events);
  }

  /** Manage permission on the project, and the project active. */
  private async requireProject(projectId: string, access: AccessContext): Promise<ImportProject> {
    const project = await this.prisma.project.findUnique({
      where: { id: projectId },
      select: { id: true, companyId: true, isActive: true },
    });

    if (project === null) {
      throw notFound('Project');
    }

    assertManageable(
      access,
      BOQ_PERMISSIONS,
      { projectId: project.id, companyId: project.companyId },
      'Project',
    );

    if (!project.isActive) {
      throw parentInactive('project');
    }

    return project;
  }

  /** The draft or rejected revision to import into; null when the project has no BoQ yet. */
  private async requireTarget(projectId: string, client: ImportClient): Promise<string | null> {
    const open = await client.boqRevision.findFirst({
      where: { projectId, status: { in: [...OPEN_BOQ_STATUSES] } },
      select: { id: true, status: true },
    });

    if (open !== null) {
      if (!EDITABLE_BOQ_STATUSES.includes(open.status)) {
        throw invalidBoqStatus(SUBMITTED_MESSAGE);
      }

      return open.id;
    }

    const any = await client.boqRevision.findFirst({
      where: { projectId },
      select: { id: true },
    });

    if (any !== null) {
      throw invalidBoqStatus(NEW_REVISION_MESSAGE);
    }

    return null;
  }

  private async checkRows(
    projectId: string,
    rows: readonly BoqImportRowInput[],
    client: ImportClient,
  ) {
    const codes = [...new Set(rows.map((row) => boqCodeKey(row.itemCode)).filter(Boolean))];
    const [nodes, items, open] = await Promise.all([
      client.wbsNode.findMany({
        where: { projectId },
        select: { id: true, parentId: true, code: true, name: true, isActive: true },
      }),
      client.item.findMany({
        where: { code: { in: codes } },
        select: {
          id: true,
          code: true,
          description: true,
          status: true,
          isActive: true,
          unit: { select: { code: true, decimalPlaces: true } },
        },
      }),
      client.boqRevision.findFirst({
        where: { projectId, status: { in: [...OPEN_BOQ_STATUSES] } },
        select: { lines: { select: { wbsNodeId: true, itemId: true } } },
      }),
    ]);

    return checkBoqRows(rows, { nodes, items, lines: open?.lines ?? [] });
  }
}
