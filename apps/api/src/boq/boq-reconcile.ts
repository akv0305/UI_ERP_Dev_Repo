import type { AuditService } from '../audit/audit.service';
import { reconcileStep, type ReconcileAction } from '../purchase-order-approvals/approval-route';
import {
  administratorIds,
  effectiveRoleId,
  holdersWithin,
  stepInclude,
  type StepRow,
  type Tx,
} from '../purchase-order-approvals/approval-steps';

interface BoqRef {
  id: string;
  submittedById: string | null;
  project: { companyId: string };
}

/**
 * Called inside a user or role save, next to the purchase order re-check: open levels of submitted
 * BoQ revisions against the holders that transaction sees (OQ-99, OQ-117).
 */
export async function reconcileBoqSteps(
  tx: Tx,
  audit: AuditService,
  actorId: string,
  scope: { userId?: string; roleId?: string },
): Promise<void> {
  const steps = await tx.approvalStep.findMany({
    where: {
      boqRevisionId: { not: null },
      OR: [
        { status: 'ON_HOLD' },
        {
          status: 'PENDING',
          ...(scope.userId === undefined ? {} : { approverId: scope.userId }),
          ...(scope.roleId === undefined
            ? {}
            : { OR: [{ roleId: scope.roleId }, { routedRoleId: scope.roleId }] }),
        },
      ],
    },
    orderBy: [{ boqRevisionId: 'asc' }, { levelNo: 'asc' }],
    include: stepInclude,
  });

  if (steps.length === 0) {
    return;
  }

  const revisions = await tx.boqRevision.findMany({
    where: {
      id: { in: [...new Set(steps.map((row) => row.boqRevisionId as string))] },
      status: 'SUBMITTED',
    },
    select: {
      id: true,
      projectId: true,
      approvalCycle: true,
      submittedById: true,
      project: { select: { companyId: true } },
    },
  });
  const byId = new Map(revisions.map((row) => [row.id, row]));

  for (const step of steps) {
    const boq = byId.get(step.boqRevisionId as string);

    if (boq === undefined || boq.approvalCycle !== step.cycleNo) {
      continue;
    }

    const holders = await holdersWithin(
      tx,
      effectiveRoleId(step),
      boq.project.companyId,
      boq.projectId,
    );
    const action = reconcileStep(
      { status: step.status === 'ON_HOLD' ? 'ON_HOLD' : 'PENDING', approverId: step.approverId },
      holders,
      boq.submittedById ?? '',
    );
    const approverName =
      action.kind === 'ASSIGN'
        ? (holders.find((holder) => holder.id === action.approverId)?.displayName ?? null)
        : null;

    await apply(tx, audit, boq, step, action, approverName, actorId);
  }
}

async function apply(
  tx: Tx,
  audit: AuditService,
  boq: BoqRef,
  step: StepRow,
  action: ReconcileAction,
  approverName: string | null,
  actorId: string,
): Promise<void> {
  if (action.kind === 'KEEP' || action.kind === 'WAIT') {
    return;
  }

  const assign = action.kind === 'ASSIGN';
  const result = await tx.approvalStep.updateMany({
    where: { id: step.id, status: step.status, approverId: step.approverId },
    data: assign
      ? {
          status: 'PENDING',
          approverId: action.approverId,
          assignedAt: new Date(),
          assignedById: actorId,
        }
      : { status: 'ON_HOLD', approverId: null, assignedAt: null, assignedById: null },
  });

  if (result.count === 0) {
    return;
  }

  const notices = assign
    ? [{ userId: action.approverId, kind: 'APPROVAL_PENDING' as const }]
    : [
        { userId: boq.submittedById, kind: 'APPROVAL_ON_HOLD' as const },
        ...(await administratorIds(tx)).map((userId) => ({
          userId,
          kind: 'APPROVER_NEEDED' as const,
        })),
      ];

  for (const notice of notices) {
    if (notice.userId !== null && notice.userId !== actorId) {
      await tx.notification.create({
        data: {
          userId: notice.userId,
          kind: notice.kind,
          boqRevisionId: boq.id,
          approvalStepId: step.id,
        },
      });
    }
  }

  await audit.record(tx, {
    actorUserId: actorId,
    action: 'UPDATE',
    entityType: 'BoqRevision',
    entityId: boq.id,
    companyId: boq.project.companyId,
    before: {
      approvalLevel: {
        level: step.levelNo,
        status: step.status,
        approver: step.approver?.displayName ?? null,
      },
    },
    after: {
      approvalLevel: {
        level: step.levelNo,
        status: assign ? 'PENDING' : 'ON_HOLD',
        approver: approverName,
      },
    },
  });
}
