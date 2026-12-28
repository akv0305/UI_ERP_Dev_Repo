import { randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import {
  WBS_IMPORT_MAX_ROWS,
  type WbsImportCheckRequest,
  type WbsImportCheckResponse,
  type WbsImportCommitResponse,
  type WbsImportPreviewFields,
  type WbsImportPreviewResponse,
} from '@uie/contracts';
import type { AccessContext } from '../../access/access-context';
import { AuditService, type AuditRecordInput } from '../../audit/audit.service';
import type { SheetData } from '../../items/import/import-sheet';
import { parentInactive } from '../../masters/hierarchy-errors';
import { PrismaService } from '../../prisma/prisma.service';
import { guardWbsCode, wbsNotEmpty } from '../wbs-errors';
import { lockTree, WbsNodesService, type WbsOwner, type WbsOwnerRef } from '../wbs-nodes.service';
import { toWbsNodeAuditSnapshot } from '../wbs.mapper';
import { importHeaderNotFound, importNoRows, importTooManyRows } from './wbs-import-errors';
import { checkWbsRows, summariseWbsRows, wbsCodeKey } from './wbs-import-matching';
import { extractWbsRows, findWbsHeader } from './wbs-import-sheet';

/** Up to 2,000 elements and their audit rows go in one transaction (Prisma's default is 5 s). */
const IMPORT_TX_OPTIONS = { maxWait: 10_000, timeout: 60_000 };

type NodesClient = Pick<Prisma.TransactionClient, 'wbsNode'>;

function refOf(target: { templateId?: string; projectId?: string }): WbsOwnerRef {
  return target.templateId !== undefined
    ? { templateId: target.templateId }
    : { projectId: target.projectId as string };
}

function orNull(value: string): string | null {
  return value === '' ? null : value;
}

/** Preview, "check again" and import of a WBS from Excel (PD-057, PD-042). No file is ever stored. */
@Injectable()
export class WbsImportService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly nodes: WbsNodesService,
  ) {}

  /** The workbook is only read after the target checks, so `load` is passed in. */
  async preview(
    fields: WbsImportPreviewFields,
    access: AccessContext,
    load: () => Promise<readonly SheetData[]>,
  ): Promise<WbsImportPreviewResponse> {
    await this.requireEmptyTarget(refOf(fields), access);

    const header = findWbsHeader(await load());

    if (header === null) {
      throw importHeaderNotFound();
    }

    const rows = extractWbsRows(header);

    if (rows.length === 0) {
      throw importNoRows();
    }

    if (rows.length > WBS_IMPORT_MAX_ROWS) {
      throw importTooManyRows();
    }

    return {
      sheetName: header.sheet.name,
      headerRowNumber: header.headerRowNumber,
      ...summariseWbsRows(checkWbsRows(rows)),
    };
  }

  async check(
    request: WbsImportCheckRequest,
    access: AccessContext,
  ): Promise<WbsImportCheckResponse> {
    await this.requireEmptyTarget(refOf(request), access);

    return summariseWbsRows(checkWbsRows(request.rows));
  }

  /**
   * Imports the grid. Every row is checked again, and the target must still be empty under the tree
   * lock. Red rows are skipped; the rest are inserted parents first, sortOrder = file order, each
   * with its own Audit Log entry, all in one transaction.
   */
  async commit(
    request: WbsImportCheckRequest,
    actorId: string,
    access: AccessContext,
  ): Promise<WbsImportCommitResponse> {
    const owner = await this.requireEmptyTarget(refOf(request), access);

    return guardWbsCode(() =>
      this.prisma.$transaction(async (tx) => {
        await lockTree(tx, owner.id);
        await this.assertEmpty(owner, tx);

        const checked = checkWbsRows(request.rows);
        const importable = checked.filter((row) => row.status !== 'ERROR');
        const ids = new Map(importable.map((row) => [row.code, randomUUID()]));
        const records = importable
          .map((row, index) => ({
            id: ids.get(row.code) as string,
            templateId: null,
            projectId: null,
            ...owner.key,
            // A row under a red or missing parent is red itself, so the parent is always here.
            parentId: row.level === 1 ? null : (ids.get(wbsCodeKey(row.parentCode)) as string),
            code: row.code,
            name: row.name,
            level: row.level as number,
            accountHead: orNull(row.accountHead),
            costType: orNull(row.costType),
            classification: orNull(row.classification),
            sortOrder: index,
            isActive: true,
          }))
          .sort((a, b) => a.level - b.level || a.sortOrder - b.sortOrder);

        if (records.length > 0) {
          await tx.wbsNode.createMany({
            data: records.map((record): Prisma.WbsNodeCreateManyInput => ({
              ...record,
              createdById: actorId,
              updatedById: actorId,
            })),
          });

          await this.audit.recordMany(
            tx,
            records.map((record): AuditRecordInput => ({
              actorUserId: actorId,
              action: 'CREATE',
              entityType: 'WbsNode',
              entityId: record.id,
              companyId: owner.companyId,
              before: null,
              after: toWbsNodeAuditSnapshot(record),
            })),
          );
        }

        return {
          imported: records.length,
          skipped: checked.length - records.length,
          rows: checked.map((row) => ({
            rowNumber: row.rowNumber,
            code: row.status === 'ERROR' ? null : row.code,
            issues: row.issues,
          })),
        };
      }, IMPORT_TX_OPTIONS),
    );
  }

  /** Manage permission of the target, target active, and no WBS element yet (active or not). */
  private async requireEmptyTarget(ref: WbsOwnerRef, access: AccessContext): Promise<WbsOwner> {
    const owner = await this.nodes.requireOwner(ref, access, 'manage');

    if (!owner.isActive) {
      throw parentInactive(owner.kind);
    }

    await this.assertEmpty(owner, this.prisma);

    return owner;
  }

  private async assertEmpty(owner: WbsOwner, client: NodesClient): Promise<void> {
    if ((await client.wbsNode.count({ where: owner.key })) > 0) {
      throw wbsNotEmpty();
    }
  }
}
