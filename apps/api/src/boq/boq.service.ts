import { Injectable } from '@nestjs/common';
import type { BoqRevisionStatus, Prisma } from '@prisma/client';
import {
  EDITABLE_BOQ_STATUSES,
  OPEN_BOQ_STATUSES,
  type AddBoqLineRequest,
  type ApprovalRouteResponse,
  type ApproveBoqRequest,
  type BoqRevisionResponse,
  type CreateBoqDraftRequest,
  type IndentItemOptionsQuery,
  type IndentItemOptionsResponse,
  type ProjectBoqResponse,
  type ReassignApproverRequest,
  type RejectBoqRequest,
  type RouteToHigherRoleRequest,
  type SubmitBoqRequest,
  type UpdateBoqLineRequest,
  type WbsProjectOptionsResponse,
  type WbsTreeResponse,
} from '@uie/contracts';
import type { AccessContext } from '../access/access-context';
import { AuditService } from '../audit/audit.service';
import { codeLabel } from '../auth/auth.mapper';
import { parentInactive } from '../masters/hierarchy-errors';
import { isUniqueViolation, notFound, sameSnapshot } from '../masters/master-helpers';
import {
  assertManageable,
  assertVisible,
  canManage,
  canSee,
  forbidden,
  idFilter,
  type EntityPermissions,
} from '../masters/scope';
import { PrismaService } from '../prisma/prisma.service';
import type { Tx } from '../purchase-order-approvals/approval-steps';
import { isAdministrator } from '../purchase-orders/purchase-order-rules';
import { formatScaled, toScaled } from '../quotations/quotation-math';
import { lockTree } from '../wbs/wbs-nodes.service';
import { inTreeOrder, toWbsNodeResponse } from '../wbs/wbs.mapper';
import { BoqApprovalsService } from './boq-approvals.service';
import {
  duplicateBoqLine,
  emptyBoq,
  invalidBoqItem,
  invalidBoqLines,
  invalidBoqStatus,
  invalidWbsNode,
  openBoqRevisionExists,
} from './boq-errors';
import { amountPaise, MAX_PAISE, money, sumPaise } from './boq-math';
import {
  boqRevisionInclude,
  toBoqAuditSnapshot,
  toBoqLineAuditSnapshot,
  toBoqRevisionResponse,
  type BoqRevisionWithDetails,
} from './boq.mapper';

/** Checked against the project (and its company). */
export const BOQ_PERMISSIONS: EntityPermissions = {
  view: 'planning.boq.view',
  manage: 'planning.boq.manage',
};

const ENTITY = 'BoQ';
const ITEM_OPTION_LIMIT = 50;
const NOT_EDITABLE = 'Lines can be changed only while the BoQ is a draft or rejected.';
const NOT_AWAITING = 'This BoQ is not waiting for approval.';
const CHANGED_BY_SOMEONE_ELSE = 'This BoQ was changed by someone else. Reload and try again.';

type LineInput = AddBoqLineRequest;

function targetOf(project: { id: string; companyId: string }) {
  return { projectId: project.id, companyId: project.companyId };
}

/** Material BoQ of a project (G-15, PD-057): revisions, lines and approval. */
@Injectable()
export class BoqService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly approvals: BoqApprovalsService,
  ) {}

  /** Active projects (of active companies) whose BoQ the user may view or manage. */
  async projectOptions(access: AccessContext): Promise<WbsProjectOptionsResponse> {
    const covered = await access.accessibleProjectIds([
      BOQ_PERMISSIONS.view,
      BOQ_PERMISSIONS.manage,
    ]);
    const projects = await this.prisma.project.findMany({
      where: { id: idFilter(covered), isActive: true, company: { isActive: true } },
      orderBy: [{ code: 'asc' }, { id: 'asc' }],
      select: { id: true, code: true, name: true, companyId: true },
    });

    return {
      items: projects.map((project) => ({
        id: project.id,
        label: codeLabel(project.code, project.name),
        companyId: project.companyId,
      })),
    };
  }

  /** Approved, active items for the line picker, as for indents (OQ-38). */
  async itemOptions(query: IndentItemOptionsQuery): Promise<IndentItemOptionsResponse> {
    const where: Prisma.ItemWhereInput = { status: 'APPROVED', isActive: true };

    if (query.search !== undefined && query.search.length > 0) {
      where.OR = [
        { code: { contains: query.search, mode: 'insensitive' } },
        { description: { contains: query.search, mode: 'insensitive' } },
        { size: { contains: query.search, mode: 'insensitive' } },
      ];
    }

    const items = await this.prisma.item.findMany({
      where,
      orderBy: [{ code: 'asc' }, { id: 'asc' }],
      take: ITEM_OPTION_LIMIT,
      select: {
        id: true,
        code: true,
        description: true,
        size: true,
        unit: { select: { code: true, decimalPlaces: true } },
      },
    });

    return {
      items: items.map((item) => ({
        id: item.id,
        label: codeLabel(
          item.code,
          item.size === null ? item.description : `${item.description}, ${item.size}`,
        ),
        unitCode: item.unit.code,
        decimalPlaces: item.unit.decimalPlaces,
      })),
    };
  }

  /** The WBS of a project for the BoQ screen, under the BoQ permissions. */
  async wbsTree(projectId: string, access: AccessContext): Promise<WbsTreeResponse> {
    const project = await this.requireProject(projectId);

    assertVisible(access, BOQ_PERMISSIONS, targetOf(project), 'Project');

    const nodes = await this.prisma.wbsNode.findMany({ where: { projectId } });

    return {
      items: inTreeOrder(nodes).map(toWbsNodeResponse),
      canManage: canManage(access, BOQ_PERMISSIONS, targetOf(project)),
    };
  }

  /** The latest approved revision and the open one. */
  async forProject(projectId: string, access: AccessContext): Promise<ProjectBoqResponse> {
    const project = await this.requireProject(projectId);

    assertVisible(access, BOQ_PERMISSIONS, targetOf(project), 'Project');

    const [revisions, nodes] = await Promise.all([
      this.prisma.boqRevision.findMany({
        where: { projectId, status: { in: ['APPROVED', ...OPEN_BOQ_STATUSES] } },
        include: boqRevisionInclude,
      }),
      this.prisma.wbsNode.findMany({ where: { projectId } }),
    ]);
    const approved = revisions.find((row) => row.status === 'APPROVED');
    const open = revisions.find((row) => row.status !== 'APPROVED');

    return {
      approved: approved === undefined ? null : toBoqRevisionResponse(approved, nodes),
      open: open === undefined ? null : toBoqRevisionResponse(open, nodes),
      canManage: canManage(access, BOQ_PERMISSIONS, targetOf(project)),
    };
  }

  /** Any revision; an assigned or past approver may open it without BoQ view permission (OQ-103). */
  async get(id: string, access: AccessContext, viewerId: string): Promise<BoqRevisionResponse> {
    return this.respond(await this.requireVisible(id, access, viewerId));
  }

  /** Revision 0, or a copy of the latest approved revision with its lines (W-5). */
  async createDraft(
    projectId: string,
    request: CreateBoqDraftRequest,
    actorId: string,
    access: AccessContext,
  ): Promise<BoqRevisionResponse> {
    const project = await this.requireProject(projectId);

    assertManageable(access, BOQ_PERMISSIONS, targetOf(project), 'Project');

    if (!project.isActive) {
      throw parentInactive('project');
    }

    const created = await this.guardOpenRevision(() =>
      this.prisma.$transaction(async (tx) => {
        await lockTree(tx, projectId);

        const open = await tx.boqRevision.findFirst({
          where: { projectId, status: { in: [...OPEN_BOQ_STATUSES] } },
          select: { id: true },
        });

        if (open !== null) {
          throw openBoqRevisionExists();
        }

        const approved = await tx.boqRevision.findFirst({
          where: { projectId, status: 'APPROVED' },
          include: { lines: true },
        });
        const last = await tx.boqRevision.findFirst({
          where: { projectId },
          orderBy: { revisionNo: 'desc' },
          select: { revisionNo: true },
        });
        const { id } = await tx.boqRevision.create({
          data: {
            projectId,
            revisionNo: last === null ? 0 : last.revisionNo + 1,
            subtotal: approved?.subtotal.toFixed(2) ?? '0.00',
            remarks: request.remarks,
            createdById: actorId,
            updatedById: actorId,
          },
          select: { id: true },
        });

        if (approved !== null && approved.lines.length > 0) {
          await tx.boqLine.createMany({
            data: approved.lines.map((line) => ({
              revisionId: id,
              wbsNodeId: line.wbsNodeId,
              itemId: line.itemId,
              quantity: line.quantity.toFixed(3),
              rate: line.rate.toFixed(4),
              amount: line.amount.toFixed(2),
              remarks: line.remarks,
            })),
          });
        }

        const revision = await this.load(tx, id);

        await this.audit.record(tx, {
          actorUserId: actorId,
          action: 'CREATE',
          entityType: 'BoqRevision',
          entityId: id,
          companyId: project.companyId,
          before: null,
          after: toBoqAuditSnapshot(revision),
        });

        return revision;
      }),
    );

    return this.respond(created);
  }

  async addLine(
    revisionId: string,
    request: AddBoqLineRequest,
    actorId: string,
    access: AccessContext,
  ): Promise<BoqRevisionResponse> {
    return this.changeLines(revisionId, actorId, access, async (tx, revision) => {
      const amount = await this.checkLine(tx, revision, request);
      const line = await tx.boqLine.create({
        data: { revisionId, ...request, amount },
        include: boqRevisionInclude.lines.include,
      });

      return { before: null, after: toBoqLineAuditSnapshot(line) };
    });
  }

  async updateLine(
    revisionId: string,
    lineId: string,
    request: UpdateBoqLineRequest,
    actorId: string,
    access: AccessContext,
  ): Promise<BoqRevisionResponse> {
    return this.changeLines(revisionId, actorId, access, async (tx, revision) => {
      const existing = this.requireLine(revision, lineId);
      const amount = await this.checkLine(tx, revision, request, lineId);
      const before = toBoqLineAuditSnapshot(existing);

      if (
        existing.wbsNodeId === request.wbsNodeId &&
        existing.itemId === request.itemId &&
        sameSnapshot(before, {
          ...before,
          quantity: fixed(request.quantity, 3),
          rate: fixed(request.rate, 4),
          amount,
          remarks: request.remarks,
        })
      ) {
        return null;
      }

      const line = await tx.boqLine.update({
        where: { id: lineId },
        data: { ...request, amount },
        include: boqRevisionInclude.lines.include,
      });

      return { before, after: toBoqLineAuditSnapshot(line) };
    });
  }

  /** A line of a draft is removed outright: it is not a master and nothing refers to it. */
  async removeLine(
    revisionId: string,
    lineId: string,
    actorId: string,
    access: AccessContext,
  ): Promise<BoqRevisionResponse> {
    return this.changeLines(revisionId, actorId, access, async (tx, revision) => {
      const existing = this.requireLine(revision, lineId);

      await tx.boqLine.delete({ where: { id: lineId } });

      return { before: toBoqLineAuditSnapshot(existing), after: null };
    });
  }

  async submit(
    id: string,
    request: SubmitBoqRequest,
    actorId: string,
    access: AccessContext,
  ): Promise<BoqRevisionResponse> {
    const existing = await this.requireVisible(id, access);

    assertManageable(access, BOQ_PERMISSIONS, targetOf(existing.project), ENTITY);
    this.assertStatus(
      existing,
      EDITABLE_BOQ_STATUSES,
      'Only a draft or rejected BoQ can be submitted.',
    );

    if (!existing.project.isActive) {
      throw parentInactive('project');
    }

    if (existing.lines.length === 0) {
      throw emptyBoq();
    }

    const plan = await this.approvals.planSubmit(existing, actorId, request.nextApproverId);

    return this.transition(
      existing,
      EDITABLE_BOQ_STATUSES,
      actorId,
      async (tx) => {
        const now = new Date();

        if (plan.finished) {
          await this.supersedeApproved(tx, existing, actorId);
        }

        return {
          status: plan.finished ? ('APPROVED' as const) : ('SUBMITTED' as const),
          approvalWorkflowId: plan.workflowId,
          approvalCycle: plan.cycleNo,
          approvedAt: plan.finished ? now : null,
          submittedAt: now,
          submittedById: actorId,
        };
      },
      (tx) => this.approvals.writeSubmit(tx, existing.id, plan, actorId),
    );
  }

  /** Authority comes from being the assigned approver, not a permission (OQ-92, OQ-103). */
  async approve(
    id: string,
    request: ApproveBoqRequest,
    actorId: string,
    access: AccessContext,
  ): Promise<BoqRevisionResponse> {
    const existing = await this.requireVisible(id, access, actorId);

    this.assertStatus(existing, ['SUBMITTED'], NOT_AWAITING);

    const plan = await this.approvals.planApprove(existing, actorId, request.nextApproverId);

    return this.transition(
      existing,
      ['SUBMITTED'],
      actorId,
      async (tx) => {
        if (!plan.finished) {
          return {};
        }

        await this.supersedeApproved(tx, existing, actorId);

        return { status: 'APPROVED' as const, approvedAt: new Date() };
      },
      (tx) => this.approvals.writeApprove(tx, existing, plan, actorId, request.remarks),
    );
  }

  async reject(
    id: string,
    request: RejectBoqRequest,
    actorId: string,
    access: AccessContext,
  ): Promise<BoqRevisionResponse> {
    const existing = await this.requireVisible(id, access, actorId);

    this.assertStatus(existing, ['SUBMITTED'], NOT_AWAITING);

    const plan = await this.approvals.planReject(existing, actorId);

    return this.transition(
      existing,
      ['SUBMITTED'],
      actorId,
      () => Promise.resolve({ status: 'REJECTED' as const }),
      (tx) => this.approvals.writeReject(tx, existing, plan, actorId, request.remarks),
    );
  }

  /** Administrator only: another holder takes the open level (OQ-97, OQ-118, OQ-119). */
  async reassignApprover(
    id: string,
    request: ReassignApproverRequest,
    actorId: string,
    access: AccessContext,
  ): Promise<BoqRevisionResponse> {
    const existing = await this.requireAdministered(id, access);
    const plan = await this.approvals.planReassign(existing, request);

    return this.transition(
      existing,
      ['SUBMITTED'],
      actorId,
      () => Promise.resolve({}),
      (tx) => this.approvals.writeReassign(tx, existing, plan, actorId),
    );
  }

  /** Administrator only, On hold level: route to a higher role with a reason (OQ-99, OQ-119). */
  async routeToHigherRole(
    id: string,
    request: RouteToHigherRoleRequest,
    actorId: string,
    access: AccessContext,
  ): Promise<BoqRevisionResponse> {
    const existing = await this.requireAdministered(id, access);
    const plan = await this.approvals.planRouteHigher(existing, request);

    return this.transition(
      existing,
      ['SUBMITTED'],
      actorId,
      () => Promise.resolve({}),
      (tx) => this.approvals.writeReassign(tx, existing, plan, actorId),
    );
  }

  async approvalRoute(
    id: string,
    access: AccessContext,
    viewerId: string,
  ): Promise<ApprovalRouteResponse> {
    const existing = await this.requireVisible(id, access, viewerId);

    return this.approvals.route(existing, viewerId, isAdministrator(access));
  }

  private async requireAdministered(
    id: string,
    access: AccessContext,
  ): Promise<BoqRevisionWithDetails> {
    const existing = await this.requireVisible(id, access);

    if (!isAdministrator(access)) {
      throw forbidden();
    }

    this.assertStatus(existing, ['SUBMITTED'], NOT_AWAITING);

    return existing;
  }

  /** Runs one line change on a draft or rejected revision, re-totals it and audits it. */
  private async changeLines(
    revisionId: string,
    actorId: string,
    access: AccessContext,
    change: (
      tx: Tx,
      revision: BoqRevisionWithDetails,
    ) => Promise<{
      before: Record<string, unknown> | null;
      after: Record<string, unknown> | null;
    } | null>,
  ): Promise<BoqRevisionResponse> {
    const visible = await this.requireVisible(revisionId, access);

    assertManageable(access, BOQ_PERMISSIONS, targetOf(visible.project), ENTITY);

    const updated = await this.prisma.$transaction(async (tx) => {
      // The WBS tree lock: no element can gain a child or be deactivated while a line is saved.
      await lockTree(tx, visible.projectId);

      const revision = await this.load(tx, revisionId);

      this.assertStatus(revision, EDITABLE_BOQ_STATUSES, NOT_EDITABLE);

      const line = await change(tx, revision);

      if (line === null) {
        return revision;
      }

      const amounts = await tx.boqLine.findMany({
        where: { revisionId },
        select: { amount: true },
      });
      const total = sumPaise(amounts.map((row) => row.amount.toFixed(2)));

      if (total >= MAX_PAISE) {
        throw invalidBoqLines('The BoQ total is too large.');
      }

      const subtotal = money(total);
      const result = await tx.boqRevision.updateMany({
        where: { id: revisionId, status: { in: [...EDITABLE_BOQ_STATUSES] } },
        data: { subtotal, updatedById: actorId },
      });

      if (result.count === 0) {
        throw invalidBoqStatus(CHANGED_BY_SOMEONE_ELSE);
      }

      await this.audit.record(tx, {
        actorUserId: actorId,
        action: 'UPDATE',
        entityType: 'BoqRevision',
        entityId: revisionId,
        companyId: revision.project.companyId,
        before: {
          name: toBoqAuditSnapshot(revision).name,
          subtotal: revision.subtotal.toFixed(2),
          line: line.before,
        },
        after: { name: toBoqAuditSnapshot(revision).name, subtotal, line: line.after },
      });

      return this.load(tx, revisionId);
    });

    return this.respond(updated);
  }

  /** Line rules (W-3): active leaf of this project, approved active item, not twice. */
  private async checkLine(
    tx: Tx,
    revision: BoqRevisionWithDetails,
    line: LineInput,
    lineId?: string,
  ): Promise<string> {
    const node = await tx.wbsNode.findFirst({
      where: { id: line.wbsNodeId, projectId: revision.projectId },
      select: { isActive: true, children: { where: { isActive: true }, select: { id: true } } },
    });

    if (node === null || !node.isActive || node.children.length > 0) {
      throw invalidWbsNode();
    }

    const item = await tx.item.findUnique({
      where: { id: line.itemId },
      select: { status: true, isActive: true, unit: { select: { decimalPlaces: true } } },
    });

    if (item === null || item.status !== 'APPROVED' || !item.isActive) {
      throw invalidBoqItem();
    }

    const fraction = (line.quantity.split('.')[1] ?? '').replace(/0+$/, '');

    if (fraction.length > item.unit.decimalPlaces) {
      throw invalidBoqLines(
        `The quantity of this item's unit allows ${item.unit.decimalPlaces} decimals.`,
      );
    }

    const same = revision.lines.some(
      (row) => row.id !== lineId && row.wbsNodeId === line.wbsNodeId && row.itemId === line.itemId,
    );

    if (same) {
      throw duplicateBoqLine();
    }

    const amount = amountPaise(line.quantity, line.rate);

    if (amount >= MAX_PAISE) {
      throw invalidBoqLines('The line amount is too large.');
    }

    return money(amount);
  }

  private requireLine(revision: BoqRevisionWithDetails, lineId: string) {
    const line = revision.lines.find((row) => row.id === lineId);

    if (line === undefined) {
      throw notFound('BoQ line');
    }

    return line;
  }

  /** The old approved revision becomes SUPERSEDED first: only one may be approved (W-5). */
  private async supersedeApproved(
    tx: Tx,
    incoming: BoqRevisionWithDetails,
    actorId: string,
  ): Promise<void> {
    const previous = await tx.boqRevision.findFirst({
      where: { projectId: incoming.projectId, status: 'APPROVED' },
      include: boqRevisionInclude,
    });

    if (previous === null) {
      return;
    }

    await tx.boqRevision.updateMany({
      where: { id: previous.id, status: 'APPROVED' },
      data: { status: 'SUPERSEDED', updatedById: actorId },
    });
    await this.audit.record(tx, {
      actorUserId: actorId,
      action: 'UPDATE',
      entityType: 'BoqRevision',
      entityId: previous.id,
      companyId: previous.project.companyId,
      before: toBoqAuditSnapshot(previous),
      after: toBoqAuditSnapshot({ ...previous, status: 'SUPERSEDED' }),
    });
  }

  /** Status change guarded against a concurrent save, with its audit row. */
  private async transition(
    existing: BoqRevisionWithDetails,
    allowed: readonly BoqRevisionStatus[],
    actorId: string,
    data: (tx: Tx) => Promise<Prisma.BoqRevisionUncheckedUpdateManyInput>,
    after: (tx: Tx) => Promise<void>,
  ): Promise<BoqRevisionResponse> {
    const updated = await this.prisma.$transaction(async (tx) => {
      const values = await data(tx);
      const result = await tx.boqRevision.updateMany({
        where: { id: existing.id, status: { in: [...allowed] }, updatedAt: existing.updatedAt },
        data: { ...values, updatedById: actorId },
      });

      if (result.count === 0) {
        throw invalidBoqStatus(CHANGED_BY_SOMEONE_ELSE);
      }

      await after(tx);

      const revision = await this.load(tx, existing.id);

      await this.audit.record(tx, {
        actorUserId: actorId,
        action: 'UPDATE',
        entityType: 'BoqRevision',
        entityId: revision.id,
        companyId: revision.project.companyId,
        before: toBoqAuditSnapshot(existing),
        after: toBoqAuditSnapshot(revision),
      });

      return revision;
    });

    return this.respond(updated);
  }

  private load(tx: Tx, id: string): Promise<BoqRevisionWithDetails> {
    return tx.boqRevision.findUniqueOrThrow({ where: { id }, include: boqRevisionInclude });
  }

  private async respond(revision: BoqRevisionWithDetails): Promise<BoqRevisionResponse> {
    const nodes = await this.prisma.wbsNode.findMany({
      where: { projectId: revision.projectId },
    });

    return toBoqRevisionResponse(revision, nodes);
  }

  private async requireProject(projectId: string) {
    const project = await this.prisma.project.findUnique({
      where: { id: projectId },
      select: { id: true, companyId: true, isActive: true },
    });

    if (project === null) {
      throw notFound('Project');
    }

    return project;
  }

  /** Out-of-scope revisions do not exist as far as the caller can tell: 404, never 403. */
  private async requireVisible(
    id: string,
    access: AccessContext,
    viewerId?: string,
  ): Promise<BoqRevisionWithDetails> {
    const revision = await this.prisma.boqRevision.findUnique({
      where: { id },
      include: boqRevisionInclude,
    });

    if (revision === null) {
      throw notFound(ENTITY);
    }

    if (canSee(access, BOQ_PERMISSIONS, targetOf(revision.project))) {
      return revision;
    }

    if (viewerId !== undefined && (await this.approvals.isOnRoute(revision.id, viewerId))) {
      return revision;
    }

    throw notFound(ENTITY);
  }

  private assertStatus(
    revision: BoqRevisionWithDetails,
    allowed: readonly BoqRevisionStatus[],
    message: string,
  ): void {
    if (!allowed.includes(revision.status)) {
      throw invalidBoqStatus(message);
    }
  }

  /** A concurrent create can still hit the one-open-revision partial unique index. */
  private async guardOpenRevision<T>(work: () => Promise<T>): Promise<T> {
    try {
      return await work();
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw openBoqRevisionExists();
      }

      throw error;
    }
  }
}

/** "5" -> "5.000", as a stored decimal prints, so an unchanged line is recognised. */
function fixed(value: string, places: number): string {
  return formatScaled(toScaled(value, places), places);
}
