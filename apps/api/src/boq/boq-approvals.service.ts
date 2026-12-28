import { Injectable } from '@nestjs/common';
import type { NotificationKind } from '@prisma/client';
import type {
  ApprovalAmountBasis,
  ApprovalRoleSummary,
  ApprovalRouteAdminActions,
  ApprovalRouteHigherRole,
  ApprovalRouteNextLevel,
  ApprovalRouteResponse,
  ReassignApproverRequest,
  RouteToHigherRoleRequest,
} from '@uie/contracts';
import { AccessService } from '../access/access.service';
import { AuditService } from '../audit/audit.service';
import { PrismaService } from '../prisma/prisma.service';
import {
  advance,
  applicableLevels,
  candidatesFor,
  planSubmit,
  routeAmount,
  type HoldersByLevel,
  type RouteLevel,
  type StepChange,
} from '../purchase-order-approvals/approval-route';
import {
  administratorIds,
  approverIdsOf,
  effectiveRoleId,
  holdersWithin,
  levelOfStep,
  nextLevelOf,
  previewStep,
  stepInclude,
  stepValues,
  toStepResponse,
  unwrap,
  type StepRow,
  type Tx,
} from '../purchase-order-approvals/approval-steps';
import { routeError } from '../purchase-order-approvals/purchase-order-approval-errors';
import {
  invalidBoqStatus,
  NO_BOQ_WORKFLOW_MESSAGE,
  noBoqApprovalWorkflow,
  notYourBoqStep,
} from './boq-errors';

/** What the approval rules read from a BoQ revision (BoqRevisionWithDetails fits). */
export interface BoqSubject {
  id: string;
  projectId: string;
  project: { code: string; companyId: string };
  status: string;
  subtotal: { toFixed(digits: number): string };
  approvalCycle: number;
  approvalWorkflowId: string | null;
  submittedById: string | null;
}

export interface BoqSubmitPlan {
  workflowId: string;
  cycleNo: number;
  levels: RouteLevel[];
  changes: StepChange[];
  finished: boolean;
}

export interface BoqDecisionPlan {
  stepId: string;
  cycleNo: number;
  changes: StepChange[];
  finished: boolean;
}

export interface BoqReassignPlan {
  stepId: string;
  levelNo: number;
  fromStatus: 'PENDING' | 'ON_HOLD';
  fromApproverId: string | null;
  fromApproverName: string | null;
  approverId: string;
  approverName: string;
  /** Kept as is on Reassign; set by Route to higher level. */
  routedRole: ApprovalRoleSummary | null;
  routeReason: string | null;
  remarks: string;
}

interface LoadedWorkflow {
  id: string;
  version: number;
  amountBasis: ApprovalAmountBasis;
  levels: RouteLevel[];
}

const ROUTE_CHANGED = 'This approval level was changed by someone else. Reload and try again.';
const NO_OPEN_LEVEL = 'This BoQ has no level waiting for an approver.';
const NOT_ON_HOLD = 'Only a level on hold can be routed to a higher role.';

/** A BoQ has no GST or charges, so both amount bases are its subtotal. */
function amountOf(basis: ApprovalAmountBasis, boq: BoqSubject): string {
  const subtotal = boq.subtotal.toFixed(2);

  return routeAmount(basis, { subtotal, grandTotal: subtotal });
}

/**
 * BoQ approval route (PD-057, W-5): the purchase order rules (PD-054, OQ-94..OQ-119) applied to a
 * BoQ revision, using the same route functions. Planned outside the transaction, written inside it.
 */
@Injectable()
export class BoqApprovalsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: AccessService,
    private readonly audit: AuditService,
  ) {}

  async planSubmit(
    boq: BoqSubject,
    makerId: string,
    chosenApproverId: string | null,
  ): Promise<BoqSubmitPlan> {
    const workflow = await this.currentWorkflow(boq.project.companyId);

    if (workflow === null) {
      throw noBoqApprovalWorkflow();
    }

    const levels = applicableLevels(workflow.levels, amountOf(workflow.amountBasis, boq));
    const holders = await this.holdersFor(levels, boq.projectId);
    const result = unwrap(
      planSubmit({ levels, holders, makerId, chosenApproverId, projectCode: boq.project.code }),
    );

    return { workflowId: workflow.id, cycleNo: boq.approvalCycle + 1, levels, ...result };
  }

  async writeSubmit(
    tx: Tx,
    boqRevisionId: string,
    plan: BoqSubmitPlan,
    actorId: string,
  ): Promise<void> {
    const now = new Date();

    for (const level of plan.levels) {
      const change = plan.changes.find((row) => row.levelNo === level.levelNo);
      const step = await tx.approvalStep.create({
        data: {
          boqRevisionId,
          cycleNo: plan.cycleNo,
          levelNo: level.levelNo,
          roleId: level.roleId,
          minAmount: level.minAmount,
          ...(change === undefined ? {} : stepValues(change, actorId, now)),
        },
        select: { id: true },
      });

      if (change?.status === 'PENDING') {
        await this.notify(
          tx,
          change.approverId,
          'APPROVAL_PENDING',
          boqRevisionId,
          step.id,
          actorId,
        );
      }
    }
  }

  async planApprove(
    boq: BoqSubject,
    actorId: string,
    chosenApproverId: string | null,
  ): Promise<BoqDecisionPlan> {
    const { step, steps } = await this.requireMyStep(boq, actorId);
    const remaining = steps.filter((row) => row.levelNo > step.levelNo).map(levelOfStep);
    const holders = await this.holdersFor(remaining, boq.projectId);
    const result = unwrap(
      advance({
        levels: remaining,
        holders,
        makerId: boq.submittedById ?? '',
        approvedByIds: [actorId, ...approverIdsOf(steps)],
        chosenApproverId,
        projectCode: boq.project.code,
        holdWhenNoApprover: true,
      }),
    );

    return { stepId: step.id, cycleNo: boq.approvalCycle, ...result };
  }

  async writeApprove(
    tx: Tx,
    boq: BoqSubject,
    plan: BoqDecisionPlan,
    actorId: string,
    remarks: string | null,
  ): Promise<void> {
    const now = new Date();

    // Close the current step first: only one step per revision may be open.
    await tx.approvalStep.update({
      where: { id: plan.stepId },
      data: {
        status: 'APPROVED',
        decision: 'APPROVED',
        decidedAt: now,
        decidedById: actorId,
        remarks,
      },
    });

    for (const change of plan.changes) {
      const step = await tx.approvalStep.update({
        where: {
          boqRevisionId_cycleNo_levelNo: {
            boqRevisionId: boq.id,
            cycleNo: plan.cycleNo,
            levelNo: change.levelNo,
          },
        },
        data: stepValues(change, actorId, now),
        select: { id: true },
      });

      if (change.status === 'PENDING') {
        await this.notify(tx, change.approverId, 'APPROVAL_PENDING', boq.id, step.id, actorId);
      }

      if (change.status === 'ON_HOLD') {
        await this.notify(tx, boq.submittedById, 'APPROVAL_ON_HOLD', boq.id, step.id, actorId);

        for (const adminId of await administratorIds(tx)) {
          await this.notify(tx, adminId, 'APPROVER_NEEDED', boq.id, step.id, actorId);
        }
      }
    }

    if (plan.finished) {
      await this.notify(tx, boq.submittedById, 'BOQ_APPROVED', boq.id, null, actorId);
    }
  }

  async planReject(boq: BoqSubject, actorId: string): Promise<BoqDecisionPlan> {
    const { step } = await this.requireMyStep(boq, actorId);

    return { stepId: step.id, cycleNo: boq.approvalCycle, changes: [], finished: false };
  }

  /** Back to the maker (OQ-95); later levels are not needed any more. */
  async writeReject(
    tx: Tx,
    boq: BoqSubject,
    plan: BoqDecisionPlan,
    actorId: string,
    remarks: string,
  ): Promise<void> {
    await tx.approvalStep.update({
      where: { id: plan.stepId },
      data: {
        status: 'REJECTED',
        decision: 'REJECTED',
        decidedAt: new Date(),
        decidedById: actorId,
        remarks,
      },
    });
    await tx.approvalStep.updateMany({
      where: { boqRevisionId: boq.id, cycleNo: plan.cycleNo, status: 'WAITING' },
      data: { status: 'CLOSED' },
    });
    await this.notify(tx, boq.submittedById, 'BOQ_REJECTED', boq.id, plan.stepId, actorId);
  }

  /** Assigned or past approver of the revision, in any cycle (OQ-103). */
  async isOnRoute(boqRevisionId: string, userId: string): Promise<boolean> {
    const count = await this.prisma.approvalStep.count({
      where: { boqRevisionId, approverId: userId },
    });

    return count > 0;
  }

  async route(
    boq: BoqSubject,
    viewerId: string,
    isAdministrator: boolean,
  ): Promise<ApprovalRouteResponse> {
    if (boq.status === 'DRAFT' || boq.status === 'REJECTED') {
      return this.preview(boq, viewerId);
    }

    const [steps, workflow] = await Promise.all([
      boq.approvalCycle === 0 ? Promise.resolve<StepRow[]>([]) : this.loadCycle(boq),
      boq.approvalWorkflowId === null
        ? Promise.resolve(null)
        : this.prisma.approvalWorkflow.findUnique({
            where: { id: boq.approvalWorkflowId },
            select: { id: true, version: true, amountBasis: true },
          }),
    ]);
    const routedRoles = await this.roleSummaries(steps.map((row) => row.routedRoleId));
    const current = steps.find((row) => row.status === 'PENDING');
    const open = steps.find((row) => row.status === 'PENDING' || row.status === 'ON_HOLD');
    const canDecide =
      boq.status === 'SUBMITTED' && current !== undefined && current.approverId === viewerId;
    let next: ApprovalRouteNextLevel | null = null;

    if (canDecide && current !== undefined) {
      const makerId = boq.submittedById ?? '';
      const remaining = steps.filter((row) => row.levelNo > current.levelNo).map(levelOfStep);
      const holders = await this.holdersFor(remaining, boq.projectId);
      // The first later level not held by the viewer or an earlier approver (OQ-100 b).
      const approved = new Set([viewerId, ...approverIdsOf(steps)]);
      const target = remaining.find(
        (level) =>
          !candidatesFor(level, holders, makerId).some((holder) => approved.has(holder.id)),
      );

      if (target !== undefined) {
        next = nextLevelOf(target, holders, makerId);
      }
    }

    const admin =
      isAdministrator && boq.status === 'SUBMITTED' && open !== undefined
        ? await this.adminActions(boq, open)
        : null;

    return {
      preview: false,
      workflow,
      amount: workflow === null ? null : amountOf(workflow.amountBasis, boq),
      cycleNo: boq.approvalCycle,
      steps: steps.map((row) => toStepResponse(row, routedRoles)),
      next,
      problem:
        open?.status === 'ON_HOLD'
          ? `Level ${open.levelNo} is on hold: nobody can approve it now. The administrator has been told.`
          : null,
      canDecide,
      admin,
    };
  }

  /** Administrator: another holder of the open level's role (OQ-97, OQ-119). */
  async planReassign(boq: BoqSubject, request: ReassignApproverRequest): Promise<BoqReassignPlan> {
    const open = await this.requireOpenStep(boq);
    const makerId = boq.submittedById ?? '';
    const holders = await holdersWithin(
      this.prisma,
      effectiveRoleId(open),
      boq.project.companyId,
      boq.projectId,
    );
    const chosen = holders.find(
      (holder) =>
        holder.id === request.approverId && holder.id !== makerId && holder.id !== open.approverId,
    );

    if (chosen === undefined) {
      throw routeError(
        'INVALID_APPROVER',
        `The chosen user cannot approve at level ${open.levelNo}.`,
      );
    }

    const routedRoles = await this.roleSummaries([open.routedRoleId]);
    const routedRole =
      open.routedRoleId === null ? null : (routedRoles.get(open.routedRoleId) ?? null);

    return {
      stepId: open.id,
      levelNo: open.levelNo,
      fromStatus: open.status === 'ON_HOLD' ? 'ON_HOLD' : 'PENDING',
      fromApproverId: open.approverId,
      fromApproverName: open.approver?.displayName ?? null,
      approverId: chosen.id,
      approverName: chosen.displayName,
      routedRole,
      routeReason: routedRole === null ? null : open.routeReason,
      remarks: request.remarks,
    };
  }

  /** Administrator, On hold level only: a role from a later level of the workflow (OQ-99, OQ-119). */
  async planRouteHigher(
    boq: BoqSubject,
    request: RouteToHigherRoleRequest,
  ): Promise<BoqReassignPlan> {
    const open = await this.requireOpenStep(boq);

    if (open.status !== 'ON_HOLD') {
      throw invalidBoqStatus(NOT_ON_HOLD);
    }

    const role = (await this.laterWorkflowRoles(boq, open.levelNo)).find(
      (row) => row.id === request.roleId,
    );

    if (role === undefined) {
      throw routeError(
        'INVALID_APPROVER',
        'Choose a role from a later level of this BoQ’s approval matrix.',
      );
    }

    const makerId = boq.submittedById ?? '';
    const holders = await holdersWithin(this.prisma, role.id, boq.project.companyId, boq.projectId);
    const chosen = holders.find(
      (holder) => holder.id === request.approverId && holder.id !== makerId,
    );

    if (chosen === undefined) {
      throw routeError(
        'INVALID_APPROVER',
        `The chosen user does not hold the ${role.name} role for this project.`,
      );
    }

    return {
      stepId: open.id,
      levelNo: open.levelNo,
      fromStatus: 'ON_HOLD',
      fromApproverId: open.approverId,
      fromApproverName: open.approver?.displayName ?? null,
      approverId: chosen.id,
      approverName: chosen.displayName,
      routedRole: role,
      routeReason: request.reason,
      remarks: request.reason,
    };
  }

  /** Writes a Reassign or Route-to-higher plan; refuses if the level changed since it was read. */
  async writeReassign(
    tx: Tx,
    boq: BoqSubject,
    plan: BoqReassignPlan,
    actorId: string,
  ): Promise<void> {
    const result = await tx.approvalStep.updateMany({
      where: { id: plan.stepId, status: plan.fromStatus, approverId: plan.fromApproverId },
      data: {
        status: 'PENDING',
        approverId: plan.approverId,
        assignedAt: new Date(),
        assignedById: actorId,
        routedRoleId: plan.routedRole?.id ?? null,
        routeReason: plan.routeReason,
      },
    });

    if (result.count === 0) {
      throw invalidBoqStatus(ROUTE_CHANGED);
    }

    await this.notify(tx, plan.approverId, 'APPROVAL_PENDING', boq.id, plan.stepId, actorId);
    await this.audit.record(tx, {
      actorUserId: actorId,
      action: 'UPDATE',
      entityType: 'BoqRevision',
      entityId: boq.id,
      companyId: boq.project.companyId,
      before: {
        approvalLevel: {
          level: plan.levelNo,
          status: plan.fromStatus,
          approver: plan.fromApproverName,
        },
      },
      after: {
        approvalLevel: {
          level: plan.levelNo,
          status: 'PENDING',
          approver: plan.approverName,
          routedRole: plan.routedRole?.code ?? null,
          routeReason: plan.routeReason,
          remarks: plan.remarks,
        },
      },
    });
  }

  /** Draft / Rejected: what Submit by the viewer would create now. */
  private async preview(boq: BoqSubject, viewerId: string): Promise<ApprovalRouteResponse> {
    const workflow = await this.currentWorkflow(boq.project.companyId);

    if (workflow === null) {
      return {
        preview: true,
        workflow: null,
        amount: null,
        cycleNo: boq.approvalCycle,
        steps: [],
        next: null,
        problem: NO_BOQ_WORKFLOW_MESSAGE,
        canDecide: false,
        admin: null,
      };
    }

    const amount = amountOf(workflow.amountBasis, boq);
    const levels = applicableLevels(workflow.levels, amount);
    const holders = await this.holdersFor(levels, boq.projectId);
    const result = planSubmit({
      levels,
      holders,
      makerId: viewerId,
      chosenApproverId: null,
      projectCode: boq.project.code,
    });
    let nextLevelNo: number | null = null;
    let problem: string | null = null;

    if (result.ok) {
      nextLevelNo = result.changes.find((row) => row.status === 'PENDING')?.levelNo ?? null;
    } else if (result.problem.code === 'APPROVER_REQUIRED') {
      nextLevelNo = result.problem.levelNo;
    } else {
      problem = result.problem.message;
    }

    const nextLevel = levels.find((row) => row.levelNo === nextLevelNo);

    return {
      preview: true,
      workflow: { id: workflow.id, version: workflow.version, amountBasis: workflow.amountBasis },
      amount,
      cycleNo: boq.approvalCycle,
      steps: levels.map(previewStep),
      next: nextLevel === undefined ? null : nextLevelOf(nextLevel, holders, viewerId),
      problem,
      canDecide: false,
      admin: null,
    };
  }

  private async adminActions(boq: BoqSubject, open: StepRow): Promise<ApprovalRouteAdminActions> {
    const makerId = boq.submittedById ?? '';
    const { companyId } = boq.project;
    const holders = await holdersWithin(
      this.prisma,
      effectiveRoleId(open),
      companyId,
      boq.projectId,
    );
    const higherRoles: ApprovalRouteHigherRole[] = [];

    if (open.status === 'ON_HOLD') {
      for (const role of await this.laterWorkflowRoles(boq, open.levelNo)) {
        const roleHolders = await holdersWithin(this.prisma, role.id, companyId, boq.projectId);

        higherRoles.push({
          role,
          candidates: roleHolders.filter((holder) => holder.id !== makerId),
        });
      }
    }

    return {
      levelNo: open.levelNo,
      status: open.status,
      candidates: holders.filter(
        (holder) => holder.id !== makerId && holder.id !== open.approverId,
      ),
      higherRoles,
    };
  }

  private async laterWorkflowRoles(
    boq: BoqSubject,
    levelNo: number,
  ): Promise<ApprovalRoleSummary[]> {
    if (boq.approvalWorkflowId === null) {
      return [];
    }

    const rows = await this.prisma.approvalWorkflowLevel.findMany({
      where: {
        workflowId: boq.approvalWorkflowId,
        levelNo: { gt: levelNo },
        role: { isActive: true },
      },
      orderBy: { levelNo: 'asc' },
      select: { role: { select: { id: true, code: true, name: true } } },
    });

    return rows.map((row) => row.role);
  }

  private async roleSummaries(
    ids: readonly (string | null)[],
  ): Promise<Map<string, ApprovalRoleSummary>> {
    const wanted = [...new Set(ids.filter((id): id is string => id !== null))];

    if (wanted.length === 0) {
      return new Map();
    }

    const rows = await this.prisma.role.findMany({
      where: { id: { in: wanted } },
      select: { id: true, code: true, name: true },
    });

    return new Map(rows.map((row) => [row.id, row]));
  }

  private async currentWorkflow(companyId: string): Promise<LoadedWorkflow | null> {
    const rows = await this.prisma.approvalWorkflow.findMany({
      where: {
        documentType: 'BOQ',
        isCurrent: true,
        OR: [{ companyId }, { companyId: null }],
      },
      include: {
        levels: {
          orderBy: { levelNo: 'asc' },
          include: { role: { select: { code: true, name: true } } },
        },
      },
    });
    // A company override wins over the all-companies version (CQ-130).
    const row =
      rows.find((item) => item.companyId === companyId) ??
      rows.find((item) => item.companyId === null);

    if (row === undefined) {
      return null;
    }

    return {
      id: row.id,
      version: row.version,
      amountBasis: row.amountBasis,
      levels: row.levels.map((item) => ({
        levelNo: item.levelNo,
        roleId: item.roleId,
        roleCode: item.role.code,
        roleName: item.role.name,
        minAmount: item.minAmount.toFixed(2),
        makerCountsAsApproved: item.makerCountsAsApproved,
      })),
    };
  }

  /** Holders on GLOBAL / the project's company / the project, never site-only (OQ-103, OQ-110). */
  private async holdersFor(
    levels: readonly RouteLevel[],
    projectId: string,
  ): Promise<HoldersByLevel> {
    const lists = await Promise.all(
      levels.map((level) => this.access.findUsersWithRoleCovering(level.roleCode, projectId)),
    );

    return new Map(
      levels.map((level, index) => [
        level.levelNo,
        (lists[index] ?? []).map((user) => ({ id: user.id, displayName: user.displayName })),
      ]),
    );
  }

  private loadCycle(boq: BoqSubject): Promise<StepRow[]> {
    return this.prisma.approvalStep.findMany({
      where: { boqRevisionId: boq.id, cycleNo: boq.approvalCycle },
      orderBy: { levelNo: 'asc' },
      include: stepInclude,
    });
  }

  private async requireMyStep(
    boq: BoqSubject,
    actorId: string,
  ): Promise<{ step: StepRow; steps: StepRow[] }> {
    const steps = await this.loadCycle(boq);
    const step = steps.find((row) => row.status === 'PENDING');

    if (boq.status !== 'SUBMITTED' || step === undefined || step.approverId !== actorId) {
      throw notYourBoqStep();
    }

    return { step, steps };
  }

  private async requireOpenStep(boq: BoqSubject): Promise<StepRow> {
    const steps = await this.loadCycle(boq);
    const open = steps.find((row) => row.status === 'PENDING' || row.status === 'ON_HOLD');

    if (open === undefined) {
      throw invalidBoqStatus(NO_OPEN_LEVEL);
    }

    return open;
  }

  private async notify(
    tx: Tx,
    userId: string | null,
    kind: NotificationKind,
    boqRevisionId: string,
    approvalStepId: string | null,
    actorId: string,
  ): Promise<void> {
    if (userId === null || userId === actorId) {
      return;
    }

    await tx.notification.create({ data: { userId, kind, boqRevisionId, approvalStepId } });
  }
}
