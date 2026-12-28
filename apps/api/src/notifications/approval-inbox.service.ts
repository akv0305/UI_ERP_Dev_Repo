import { Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import type {
  ApprovalInboxBoqItem,
  ApprovalInboxItem,
  ApprovalInboxResponse,
} from '@uie/contracts';
import { PrismaService } from '../prisma/prisma.service';

const inboxInclude = {
  role: { select: { id: true, code: true, name: true } },
  purchaseOrder: {
    select: {
      id: true,
      number: true,
      revisionNo: true,
      approvalCycle: true,
      subtotal: true,
      grandTotal: true,
      submittedAt: true,
      project: { select: { code: true } },
      vendor: { select: { legalName: true } },
      submittedBy: { select: { id: true, displayName: true } },
    },
  },
  boqRevision: {
    select: {
      id: true,
      revisionNo: true,
      approvalCycle: true,
      projectId: true,
      subtotal: true,
      submittedAt: true,
      project: { select: { code: true } },
      submittedBy: { select: { id: true, displayName: true } },
    },
  },
} satisfies Prisma.ApprovalStepInclude;

type InboxRow = Prisma.ApprovalStepGetPayload<{ include: typeof inboxInclude }>;

/** A step belongs to a purchase order or a BoQ revision (DB CHECK). */
type PurchaseOrderStepRow = InboxRow & { purchaseOrder: NonNullable<InboxRow['purchaseOrder']> };
type BoqStepRow = InboxRow & { boqRevision: NonNullable<InboxRow['boqRevision']> };

/** Only the document's current cycle counts (older cycles are closed on Reject / Cancel). */
export function currentCycleOnly(rows: readonly InboxRow[]): InboxRow[] {
  return rows.filter(
    (row) => row.cycleNo === (row.purchaseOrder ?? row.boqRevision)?.approvalCycle,
  );
}

function stepFields(row: InboxRow) {
  return {
    levelNo: row.levelNo,
    role: row.role,
    routed: row.routedRoleId !== null,
    status: row.status === 'ON_HOLD' ? ('ON_HOLD' as const) : ('PENDING' as const),
    assignedAt: row.assignedAt?.toISOString() ?? null,
  };
}

function toItem(row: PurchaseOrderStepRow): ApprovalInboxItem {
  const po = row.purchaseOrder;

  return {
    purchaseOrder: {
      id: po.id,
      number: po.number,
      revisionNo: po.revisionNo,
      projectCode: po.project.code,
      vendorName: po.vendor.legalName,
      subtotal: po.subtotal.toFixed(2),
      grandTotal: po.grandTotal.toFixed(2),
      submittedAt: po.submittedAt?.toISOString() ?? null,
      submittedBy: po.submittedBy,
    },
    ...stepFields(row),
  };
}

function toBoqItem(row: BoqStepRow): ApprovalInboxBoqItem {
  const boq = row.boqRevision;

  return {
    boq: {
      id: boq.id,
      revisionNo: boq.revisionNo,
      projectId: boq.projectId,
      projectCode: boq.project.code,
      subtotal: boq.subtotal.toFixed(2),
      submittedAt: boq.submittedAt?.toISOString() ?? null,
      submittedBy: boq.submittedBy,
    },
    ...stepFields(row),
  };
}

function purchaseOrderItems(rows: readonly InboxRow[]): ApprovalInboxItem[] {
  return currentCycleOnly(rows)
    .filter((row): row is PurchaseOrderStepRow => Boolean(row.purchaseOrder))
    .map(toItem);
}

function boqItems(rows: readonly InboxRow[]): ApprovalInboxBoqItem[] {
  return currentCycleOnly(rows)
    .filter((row): row is BoqStepRow => Boolean(row.boqRevision))
    .map(toBoqItem);
}

/** Steps of documents still waiting for approval. */
const AWAITING_DOCUMENT: Prisma.ApprovalStepWhereInput[] = [
  { purchaseOrder: { status: 'SUBMITTED' } },
  { boqRevision: { status: 'SUBMITTED' } },
];

/** Home "Waiting for my approval" and, for an Administrator, "Levels on hold" (OQ-118, OQ-131). */
@Injectable()
export class ApprovalInboxService {
  constructor(private readonly prisma: PrismaService) {}

  async inbox(userId: string, isAdministrator: boolean): Promise<ApprovalInboxResponse> {
    const [mine, held] = await Promise.all([
      this.prisma.approvalStep.findMany({
        where: { status: 'PENDING', approverId: userId, OR: AWAITING_DOCUMENT },
        orderBy: { assignedAt: 'asc' },
        include: inboxInclude,
      }),
      isAdministrator
        ? this.prisma.approvalStep.findMany({
            where: { status: 'ON_HOLD', OR: AWAITING_DOCUMENT },
            orderBy: [
              { purchaseOrder: { submittedAt: 'asc' } },
              { boqRevision: { submittedAt: 'asc' } },
            ],
            include: inboxInclude,
          })
        : Promise.resolve(null),
    ]);

    return {
      awaitingMe: purchaseOrderItems(mine),
      onHold: held === null ? null : purchaseOrderItems(held),
      boqAwaitingMe: boqItems(mine),
      boqOnHold: held === null ? null : boqItems(held),
    };
  }
}
