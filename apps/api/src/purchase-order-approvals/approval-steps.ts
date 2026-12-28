import type { Prisma } from '@prisma/client';
import {
  ADMINISTRATOR_ROLE_CODE,
  type ApprovalRoleSummary,
  type ApprovalRouteNextLevel,
  type ApprovalRouteStepResponse,
} from '@uie/contracts';
import {
  candidatesFor,
  type AdvanceResult,
  type Holder,
  type HoldersByLevel,
  type RouteLevel,
  type StepChange,
} from './approval-route';
import { routeError } from './purchase-order-approval-errors';

// Approval-step helpers shared by the purchase order and BoQ approval routes (PD-054, PD-057).

export type Tx = Prisma.TransactionClient;

export const stepInclude = {
  role: { select: { id: true, code: true, name: true } },
  approver: { select: { id: true, displayName: true } },
} satisfies Prisma.ApprovalStepInclude;

export type StepRow = Prisma.ApprovalStepGetPayload<{ include: typeof stepInclude }>;

export function unwrap(result: AdvanceResult): { changes: StepChange[]; finished: boolean } {
  if (!result.ok) {
    throw routeError(result.problem.code, result.problem.message);
  }

  return { changes: result.changes, finished: result.finished };
}

export function levelOfStep(step: StepRow): RouteLevel {
  return {
    levelNo: step.levelNo,
    roleId: step.roleId,
    roleCode: step.role.code,
    roleName: step.role.name,
    minAmount: step.minAmount.toFixed(2),
    makerCountsAsApproved: false,
  };
}

export function nextLevelOf(
  level: RouteLevel,
  holders: HoldersByLevel,
  makerId: string,
): ApprovalRouteNextLevel {
  return {
    levelNo: level.levelNo,
    role: { id: level.roleId, code: level.roleCode, name: level.roleName },
    candidates: candidatesFor(level, holders, makerId),
  };
}

/** The role a level is checked against: the routed role once the Administrator routed it (OQ-119). */
export function effectiveRoleId(step: { roleId: string; routedRoleId: string | null }): string {
  return step.routedRoleId ?? step.roleId;
}

export function stepValues(change: StepChange, actorId: string, now: Date) {
  if (change.status === 'PENDING') {
    return {
      status: 'PENDING' as const,
      approverId: change.approverId,
      assignedAt: now,
      assignedById: actorId,
    };
  }

  if (change.status === 'ON_HOLD') {
    return {
      status: 'ON_HOLD' as const,
      approverId: null,
      assignedAt: null,
      assignedById: null,
    };
  }

  return {
    status: 'APPROVED' as const,
    approverId: change.approverId,
    decision: change.decision ?? ('APPROVED' as const),
    decidedAt: now,
    decidedById: change.approverId,
  };
}

export function toStepResponse(
  step: StepRow,
  routedRoles: ReadonlyMap<string, ApprovalRoleSummary>,
): ApprovalRouteStepResponse {
  return {
    levelNo: step.levelNo,
    role: step.role,
    minAmount: step.minAmount.toFixed(2),
    status: step.status,
    approver: step.approver,
    decision: step.decision,
    decidedAt: step.decidedAt?.toISOString() ?? null,
    remarks: step.remarks,
    routedRole: step.routedRoleId === null ? null : (routedRoles.get(step.routedRoleId) ?? null),
    routeReason: step.routeReason,
  };
}

export function previewStep(level: RouteLevel): ApprovalRouteStepResponse {
  return {
    levelNo: level.levelNo,
    role: { id: level.roleId, code: level.roleCode, name: level.roleName },
    minAmount: level.minAmount,
    status: 'WAITING',
    approver: null,
    decision: null,
    decidedAt: null,
    remarks: null,
    routedRole: null,
    routeReason: null,
  };
}

/** Approvers already recorded as Approved in the loaded cycle (OQ-100 b). */
export function approverIdsOf(steps: readonly StepRow[]): string[] {
  return steps.flatMap((row) =>
    row.status === 'APPROVED' && row.approverId !== null ? [row.approverId] : [],
  );
}

/**
 * Active holders of a role on GLOBAL / the project's company / the project, never site-only: the same
 * rule as AccessService.findUsersWithRoleCovering, but read through `db` so a transaction sees its own
 * role changes (OQ-99, OQ-117).
 */
export async function holdersWithin(
  db: Tx,
  roleId: string,
  companyId: string,
  projectId: string,
): Promise<Holder[]> {
  const rows = await db.userRole.findMany({
    where: {
      roleId,
      role: { isActive: true },
      user: { isActive: true },
      OR: [
        { scopeType: 'GLOBAL' },
        { scopeType: 'COMPANY', companyId },
        { scopeType: 'PROJECT', projectId },
      ],
    },
    select: { user: { select: { id: true, displayName: true } } },
    orderBy: { user: { username: 'asc' } },
  });
  const found = new Map<string, Holder>();

  for (const row of rows) {
    found.set(row.user.id, { id: row.user.id, displayName: row.user.displayName });
  }

  return [...found.values()];
}

/** Active users holding the Administrator role (OQ-118). */
export async function administratorIds(db: Tx): Promise<string[]> {
  const rows = await db.user.findMany({
    where: {
      isActive: true,
      roles: {
        some: { scopeType: 'GLOBAL', role: { code: ADMINISTRATOR_ROLE_CODE, isActive: true } },
      },
    },
    select: { id: true },
  });

  return rows.map((row) => row.id);
}
