import { jest } from '@jest/globals';
import type { AccessService } from '../access/access.service';
import { AuditService } from '../audit/audit.service';
import { codeOf } from '../masters/test-harness';
import type { PrismaService } from '../prisma/prisma.service';
import type { Tx } from '../purchase-order-approvals/approval-steps';
import { BoqApprovalsService, type BoqSubject } from './boq-approvals.service';
import { reconcileBoqSteps } from './boq-reconcile';

const MAKER = 'maker';
const BOQ_ID = 'boq';
const PM = { id: 'pm', displayName: 'Asha' };
const PM2 = { id: 'pm2', displayName: 'Ravi' };
const VP = { id: 'vp', displayName: 'Meera' };

const amount = (value: string) => ({ toFixed: () => value });

function boq(overrides: Partial<BoqSubject> = {}): BoqSubject {
  return {
    id: BOQ_ID,
    projectId: 'project',
    project: { code: 'TDV', companyId: 'company' },
    status: 'DRAFT',
    subtotal: amount('150000.00'),
    approvalCycle: 0,
    approvalWorkflowId: null,
    submittedById: MAKER,
    ...overrides,
  };
}

function level(levelNo: number, code: string, minAmount: string, maker = false) {
  return {
    levelNo,
    roleId: `role-${code}`,
    role: { code, name: code },
    minAmount: amount(minAmount),
    makerCountsAsApproved: maker,
  };
}

const LADDER = [level(1, 'PM', '0.00'), level(2, 'VP', '200000.00')];

interface Options {
  levels?: unknown[] | null;
  holders?: Record<string, { id: string; displayName: string }[]>;
  steps?: unknown[];
}

function setup(options: Options = {}) {
  const levels = options.levels === undefined ? LADDER : options.levels;
  const holders = options.holders ?? { PM: [PM], VP: [VP] };
  const prisma = {
    approvalWorkflow: {
      findMany: jest.fn(async (_args: unknown) =>
        levels === null
          ? []
          : [{ id: 'wf', companyId: null, version: 1, amountBasis: 'NET_AMOUNT', levels }],
      ),
    },
    approvalStep: { findMany: jest.fn(async () => options.steps ?? []), count: jest.fn() },
  };
  const access = {
    findUsersWithRoleCovering: jest.fn(async (code: string) => holders[code] ?? []),
  };
  const tx = {
    approvalStep: {
      create: jest.fn(async (_args: unknown) => ({ id: 'step' })),
      update: jest.fn(async (_args: unknown) => ({ id: 'step' })),
      updateMany: jest.fn(async (_args: unknown) => ({ count: 1 })),
    },
    notification: { create: jest.fn(async (_args: unknown) => ({})) },
    user: { findMany: jest.fn(async () => [{ id: 'admin' }]) },
  };
  const service = new BoqApprovalsService(
    prisma as unknown as PrismaService,
    access as unknown as AccessService,
    new AuditService(),
  );

  return { prisma, tx, service, client: tx as unknown as Tx };
}

function stepRow(levelNo: number, code: string, status: string, approverId: string | null) {
  return {
    id: `step-${levelNo}`,
    boqRevisionId: BOQ_ID,
    cycleNo: 1,
    levelNo,
    roleId: `role-${code}`,
    routedRoleId: null,
    minAmount: amount(levelNo === 1 ? '0.00' : '200000.00'),
    status,
    approverId,
    role: { id: `role-${code}`, code, name: code },
    approver: approverId === null ? null : { id: approverId, displayName: approverId },
  };
}

const notices = (tx: ReturnType<typeof setup>['tx']) =>
  tx.notification.create.mock.calls.map((call) => {
    const { userId, kind } = (call[0] as { data: { userId: string; kind: string } }).data;

    return `${userId}:${kind}`;
  });

describe('BoqApprovalsService.planSubmit', () => {
  it('uses the BOQ workflow and refuses when there is none', async () => {
    const { prisma, service } = setup({ levels: null });

    await expect(codeOf(service.planSubmit(boq(), MAKER, null))).resolves.toBe(
      'NO_APPROVAL_WORKFLOW',
    );
    expect(prisma.approvalWorkflow.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: expect.objectContaining({ documentType: 'BOQ' }) }),
    );
  });

  it('is a single approval with a one-level ladder', async () => {
    const { tx, service, client } = setup({ levels: [level(1, 'PM', '0.00')] });
    const plan = await service.planSubmit(boq({ subtotal: amount('9000000.00') }), MAKER, null);

    await service.writeSubmit(client, BOQ_ID, plan, MAKER);

    expect(plan.finished).toBe(false);
    expect(plan.levels).toHaveLength(1);
    expect(tx.approvalStep.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          boqRevisionId: BOQ_ID,
          status: 'PENDING',
          approverId: PM.id,
        }),
      }),
    );
    expect(notices(tx)).toEqual(['pm:APPROVAL_PENDING']);
  });

  it('adds levels by the BoQ value', async () => {
    const { service } = setup();

    await expect(service.planSubmit(boq(), MAKER, null)).resolves.toMatchObject({
      levels: [expect.objectContaining({ levelNo: 1 })],
    });

    const large = await service.planSubmit(boq({ subtotal: amount('200000.01') }), MAKER, null);

    expect(large.levels).toHaveLength(2);
  });

  it('asks for a choice when several users hold the role, and refuses when none does', async () => {
    const several = setup({ holders: { PM: [PM, PM2] } });
    const none = setup({ holders: {} });

    await expect(codeOf(several.service.planSubmit(boq(), MAKER, null))).resolves.toBe(
      'APPROVER_REQUIRED',
    );
    await expect(codeOf(none.service.planSubmit(boq(), MAKER, null))).resolves.toBe('NO_APPROVER');
  });

  it('approves level 1 at Submit when the maker holds that role (OQ-98 b)', async () => {
    const { service } = setup({
      levels: [level(1, 'PM', '0.00', true)],
      holders: { PM: [{ id: MAKER, displayName: 'Maker' }] },
    });

    await expect(service.planSubmit(boq(), MAKER, null)).resolves.toMatchObject({
      finished: true,
      changes: [expect.objectContaining({ decision: 'MAKER_SUBMIT' })],
    });
  });
});

describe('BoqApprovalsService approve and reject', () => {
  const submitted = boq({ status: 'SUBMITTED', approvalCycle: 1 });
  const steps = [stepRow(1, 'PM', 'PENDING', PM.id), stepRow(2, 'VP', 'WAITING', null)];

  it('moves to the next level and tells its approver', async () => {
    const { tx, service, client } = setup({ steps });
    const plan = await service.planApprove(submitted, PM.id, null);

    await service.writeApprove(client, submitted, plan, PM.id, null);

    expect(plan.finished).toBe(false);
    expect(notices(tx)).toEqual(['vp:APPROVAL_PENDING']);
    expect(tx.approvalStep.update).toHaveBeenLastCalledWith(
      expect.objectContaining({
        where: {
          boqRevisionId_cycleNo_levelNo: { boqRevisionId: BOQ_ID, cycleNo: 1, levelNo: 2 },
        },
      }),
    );
  });

  it('records the same person once for a later level (OQ-100 b)', async () => {
    const { tx, service, client } = setup({ steps, holders: { PM: [PM], VP: [PM, VP] } });
    const plan = await service.planApprove(submitted, PM.id, null);

    await service.writeApprove(client, submitted, plan, PM.id, null);

    expect(plan).toMatchObject({
      finished: true,
      changes: [expect.objectContaining({ decision: 'SAME_APPROVER' })],
    });
    expect(notices(tx)).toEqual(['maker:BOQ_APPROVED']);
  });

  it('puts a level without a holder On hold and tells maker and administrator', async () => {
    const { tx, service, client } = setup({ steps, holders: { PM: [PM] } });
    const plan = await service.planApprove(submitted, PM.id, null);

    await service.writeApprove(client, submitted, plan, PM.id, null);

    expect(notices(tx)).toEqual(['maker:APPROVAL_ON_HOLD', 'admin:APPROVER_NEEDED']);
  });

  it('refuses anyone but the current approver', async () => {
    const { service } = setup({ steps });

    await expect(codeOf(service.planApprove(submitted, VP.id, null))).resolves.toBe(
      'NOT_YOUR_STEP',
    );
    await expect(codeOf(service.planReject(submitted, MAKER))).resolves.toBe('NOT_YOUR_STEP');
  });

  it('closes later levels on reject', async () => {
    const { tx, service, client } = setup({ steps });
    const plan = await service.planReject(submitted, PM.id);

    await service.writeReject(client, submitted, plan, PM.id, 'Rates');

    expect(tx.approvalStep.updateMany).toHaveBeenCalledWith({
      where: { boqRevisionId: BOQ_ID, cycleNo: 1, status: 'WAITING' },
      data: { status: 'CLOSED' },
    });
    expect(notices(tx)).toEqual(['maker:BOQ_REJECTED']);
  });

  it('restarts at level 1 in a new cycle on resubmit', async () => {
    const { service } = setup();
    const plan = await service.planSubmit(
      boq({ status: 'REJECTED', approvalCycle: 1 }),
      MAKER,
      null,
    );

    expect(plan.cycleNo).toBe(2);
    expect(plan.changes[0]).toMatchObject({ levelNo: 1, status: 'PENDING' });
  });
});

describe('reconcileBoqSteps (OQ-99, OQ-117)', () => {
  function reconcileTx(holderIds: string[]) {
    return {
      approvalStep: {
        findMany: jest.fn(async (_args: unknown) => [stepRow(1, 'PM', 'PENDING', PM.id)]),
        updateMany: jest.fn(async (_args: unknown) => ({ count: 1 })),
      },
      boqRevision: {
        findMany: jest.fn(async () => [
          {
            id: BOQ_ID,
            projectId: 'project',
            approvalCycle: 1,
            submittedById: MAKER,
            project: { companyId: 'company' },
          },
        ]),
      },
      userRole: {
        findMany: jest.fn(async () => holderIds.map((id) => ({ user: { id, displayName: id } }))),
      },
      user: { findMany: jest.fn(async () => [{ id: 'admin' }]) },
      notification: { create: jest.fn(async (_args: unknown) => ({})) },
      auditEvent: { create: jest.fn(async (_args: unknown) => ({})) },
    };
  }

  const run = (tx: ReturnType<typeof reconcileTx>) =>
    reconcileBoqSteps(tx as unknown as Tx, new AuditService(), 'actor', { userId: PM.id });

  it('assigns the only new holder', async () => {
    const tx = reconcileTx([PM2.id]);

    await run(tx);

    expect(tx.approvalStep.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ status: 'PENDING', approverId: PM2.id }),
      }),
    );
    expect(tx.auditEvent.create).toHaveBeenCalledTimes(1);
  });

  it('holds the level when nobody is left', async () => {
    const tx = reconcileTx([]);

    await run(tx);

    expect(tx.approvalStep.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ status: 'ON_HOLD' }) }),
    );
    expect(tx.notification.create).toHaveBeenCalledTimes(2);
  });

  it('leaves a level with its approver', async () => {
    const tx = reconcileTx([PM.id]);

    await run(tx);

    expect(tx.approvalStep.updateMany).not.toHaveBeenCalled();
  });
});
