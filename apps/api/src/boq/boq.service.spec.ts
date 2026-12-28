import { jest } from '@jest/globals';
import { AuditService } from '../audit/audit.service';
import { codeOf, globalAccess, scopedAccess, TransactionRecorder } from '../masters/test-harness';
import type { PrismaService } from '../prisma/prisma.service';
import type { BoqApprovalsService } from './boq-approvals.service';
import { BoqService } from './boq.service';

const ACTOR = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const COMPANY_ID = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const PROJECT_ID = '11111111-1111-4111-8111-111111111111';
const REVISION_ID = '22222222-2222-4222-8222-222222222222';
const NODE_ID = '33333333-3333-4333-8333-333333333333';
const ITEM_ID = '44444444-4444-4444-8444-444444444444';
const LINE_ID = '55555555-5555-4555-8555-555555555555';

const decimal = (value: string) => ({ toFixed: () => value });

function lineRow(overrides: Record<string, unknown> = {}) {
  return {
    id: LINE_ID,
    wbsNodeId: NODE_ID,
    itemId: ITEM_ID,
    quantity: decimal('2.000'),
    rate: decimal('10.0000'),
    amount: decimal('20.00'),
    remarks: null,
    wbsNode: { code: 'A.01' },
    item: {
      id: ITEM_ID,
      code: 'ITM-000001',
      description: 'Cement',
      size: null,
      unit: { code: 'BAG', decimalPlaces: 0 },
    },
    ...overrides,
  };
}

function revisionRow(overrides: Record<string, unknown> = {}) {
  return {
    id: REVISION_ID,
    projectId: PROJECT_ID,
    revisionNo: 0,
    status: 'DRAFT',
    subtotal: decimal('20.00'),
    remarks: null,
    approvalWorkflowId: null,
    approvalCycle: 0,
    submittedAt: null,
    submittedById: null,
    submittedBy: null,
    approvedAt: null,
    createdAt: new Date('2026-01-01T00:00:00Z'),
    updatedAt: new Date('2026-01-01T00:00:00Z'),
    project: { id: PROJECT_ID, code: 'TDV', companyId: COMPANY_ID, isActive: true },
    lines: [lineRow()],
    ...overrides,
  };
}

const PLAN = { workflowId: 'w', cycleNo: 1, levels: [], changes: [], finished: false, stepId: 's' };

function setup(revision = revisionRow()) {
  const recorder = new TransactionRecorder();
  const tx = {
    $executeRaw: jest.fn(async () => 1),
    boqRevision: {
      findFirst: jest.fn(),
      findUniqueOrThrow: jest.fn(),
      create: recorder.write('boqRevision.create', () => ({ id: REVISION_ID })),
      updateMany: recorder.write('boqRevision.updateMany', () => ({ count: 1 })),
    },
    boqLine: {
      create: recorder.write('boqLine.create', () => lineRow()),
      update: recorder.write('boqLine.update', () => lineRow()),
      delete: recorder.write('boqLine.delete'),
      createMany: recorder.write('boqLine.createMany'),
      findMany: jest.fn(async () => [{ amount: decimal('20.00') }, { amount: decimal('0.05') }]),
    },
    wbsNode: { findFirst: jest.fn() },
    item: { findUnique: jest.fn() },
    auditEvent: { create: recorder.write('auditEvent.create') },
  };
  const prisma = {
    project: { findUnique: jest.fn() },
    boqRevision: { findUnique: jest.fn(), findMany: jest.fn() },
    wbsNode: { findMany: jest.fn(async () => []) },
    $transaction: jest.fn(recorder.run(tx)),
  };
  const approvals = {
    planSubmit: jest.fn(async () => PLAN),
    writeSubmit: jest.fn(),
    planApprove: jest.fn(async () => PLAN),
    writeApprove: jest.fn(),
    planReject: jest.fn(async () => PLAN),
    writeReject: jest.fn(),
    isOnRoute: jest.fn(async () => false),
  };

  prisma.project.findUnique.mockResolvedValue({
    id: PROJECT_ID,
    companyId: COMPANY_ID,
    isActive: true,
  } as never);
  prisma.boqRevision.findUnique.mockResolvedValue(revision as never);
  tx.boqRevision.findUniqueOrThrow.mockResolvedValue(revision as never);
  tx.boqRevision.findFirst.mockResolvedValue(null as never);
  tx.wbsNode.findFirst.mockResolvedValue({ isActive: true, children: [] } as never);
  tx.item.findUnique.mockResolvedValue({
    status: 'APPROVED',
    isActive: true,
    unit: { decimalPlaces: 2 },
  } as never);

  const service = new BoqService(
    prisma as unknown as PrismaService,
    new AuditService(),
    approvals as unknown as BoqApprovalsService,
  );

  return { prisma, tx, recorder, approvals, service };
}

const NEW_LINE = {
  wbsNodeId: NODE_ID,
  itemId: '66666666-6666-4666-8666-666666666666',
  quantity: '1.5',
  rate: '0.0333',
  remarks: null,
};

function dataOf(mock: { mock: { calls: unknown[][] } }, call = 0): Record<string, unknown> {
  return (mock.mock.calls[call] as [{ data: Record<string, unknown> }])[0].data;
}

const statusChanges = (tx: ReturnType<typeof setup>['tx']) =>
  tx.boqRevision.updateMany.mock.calls.map((_, index) => dataOf(tx.boqRevision.updateMany, index));

describe('BoqService.createDraft', () => {
  it('starts at revision 0 and audits it in the same transaction', async () => {
    const { tx, recorder, service } = setup();

    await service.createDraft(PROJECT_ID, { remarks: null }, ACTOR, globalAccess());

    expect(dataOf(tx.boqRevision.create)).toMatchObject({ revisionNo: 0, subtotal: '0.00' });
    expect(tx.boqLine.createMany).not.toHaveBeenCalled();
    expect(recorder.tables()).toEqual(['boqRevision.create', 'auditEvent.create']);
  });

  it('copies the approved revision and its lines into the next number', async () => {
    const { tx, service } = setup();
    tx.boqRevision.findFirst
      .mockResolvedValueOnce(null as never)
      .mockResolvedValueOnce(revisionRow({ status: 'APPROVED' }) as never)
      .mockResolvedValueOnce({ revisionNo: 0 } as never);

    await service.createDraft(PROJECT_ID, { remarks: null }, ACTOR, globalAccess());

    expect(dataOf(tx.boqRevision.create)).toMatchObject({ revisionNo: 1, subtotal: '20.00' });
    expect(dataOf(tx.boqLine.createMany)).toEqual([
      expect.objectContaining({
        revisionId: REVISION_ID,
        itemId: ITEM_ID,
        quantity: '2.000',
        amount: '20.00',
      }),
    ]);
  });

  it('refuses a second open revision', async () => {
    const { tx, service } = setup();
    tx.boqRevision.findFirst.mockResolvedValueOnce({ id: 'open' } as never);

    await expect(
      codeOf(service.createDraft(PROJECT_ID, { remarks: null }, ACTOR, globalAccess())),
    ).resolves.toBe('BOQ_OPEN_REVISION');
  });

  it('gives view-only users FORBIDDEN and outsiders NOT_FOUND', async () => {
    const { service } = setup();
    const viewer = scopedAccess('PROJECT', { projectId: PROJECT_ID }, ['planning.boq.view']);
    const outsider = scopedAccess('PROJECT', { projectId: NODE_ID }, ['planning.boq.manage']);
    const create = (access: typeof viewer) =>
      codeOf(service.createDraft(PROJECT_ID, { remarks: null }, ACTOR, access));

    await expect(create(viewer)).resolves.toBe('FORBIDDEN');
    await expect(create(outsider)).resolves.toBe('NOT_FOUND');
  });
});

describe('BoqService lines', () => {
  it('computes the amount and re-totals the revision on the server', async () => {
    const { tx, recorder, service } = setup();

    await service.addLine(REVISION_ID, NEW_LINE, ACTOR, globalAccess());

    expect(dataOf(tx.boqLine.create)).toMatchObject({ amount: '0.05' });
    expect(statusChanges(tx)).toEqual([{ subtotal: '20.05', updatedById: ACTOR }]);
    expect(recorder.audit()).toEqual([
      expect.objectContaining({ entityType: 'BoqRevision', companyId: COMPANY_ID }),
    ]);
  });

  it('allows changes on a rejected revision but not on a submitted or approved one', async () => {
    for (const status of ['SUBMITTED', 'APPROVED', 'SUPERSEDED']) {
      const { service } = setup(revisionRow({ status }));

      await expect(
        codeOf(service.addLine(REVISION_ID, NEW_LINE, ACTOR, globalAccess())),
      ).resolves.toBe('INVALID_STATUS');
    }

    const { service } = setup(revisionRow({ status: 'REJECTED' }));

    await expect(
      codeOf(service.addLine(REVISION_ID, NEW_LINE, ACTOR, globalAccess())),
    ).resolves.toBeUndefined();
  });

  it('needs an active leaf element of the project', async () => {
    const bad = [
      null,
      { isActive: false, children: [] },
      { isActive: true, children: [{ id: 'x' }] },
    ];

    for (const node of bad) {
      const { tx, service } = setup();
      tx.wbsNode.findFirst.mockResolvedValue(node as never);

      await expect(
        codeOf(service.addLine(REVISION_ID, NEW_LINE, ACTOR, globalAccess())),
      ).resolves.toBe('INVALID_WBS_NODE');
      expect(tx.wbsNode.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({ where: { id: NODE_ID, projectId: PROJECT_ID } }),
      );
    }
  });

  it('needs an approved, active item and respects its unit decimals', async () => {
    const { tx, service } = setup();
    const add = () => codeOf(service.addLine(REVISION_ID, NEW_LINE, ACTOR, globalAccess()));

    tx.item.findUnique.mockResolvedValueOnce({ status: 'DRAFT', isActive: true } as never);
    await expect(add()).resolves.toBe('INVALID_ITEM');

    tx.item.findUnique.mockResolvedValueOnce({ status: 'APPROVED', isActive: false } as never);
    await expect(add()).resolves.toBe('INVALID_ITEM');

    tx.item.findUnique.mockResolvedValueOnce({
      status: 'APPROVED',
      isActive: true,
      unit: { decimalPlaces: 0 },
    } as never);
    await expect(add()).resolves.toBe('INVALID_LINES');
  });

  it('refuses the same element and item twice', async () => {
    const { service } = setup();

    await expect(
      codeOf(service.addLine(REVISION_ID, { ...NEW_LINE, itemId: ITEM_ID }, ACTOR, globalAccess())),
    ).resolves.toBe('DUPLICATE_BOQ_LINE');
  });

  it('writes nothing when an edit changes nothing', async () => {
    const { recorder, service } = setup();

    await service.updateLine(
      REVISION_ID,
      LINE_ID,
      { wbsNodeId: NODE_ID, itemId: ITEM_ID, quantity: '2', rate: '10', remarks: null },
      ACTOR,
      globalAccess(),
    );

    expect(recorder.committed).toEqual([]);
  });

  it('removes a line from a draft and audits it', async () => {
    const { recorder, service } = setup();

    await service.removeLine(REVISION_ID, LINE_ID, ACTOR, globalAccess());

    expect(recorder.tables()).toEqual([
      'boqLine.delete',
      'boqRevision.updateMany',
      'auditEvent.create',
    ]);
  });
});

describe('BoqService approval', () => {
  const submit = (service: BoqService) =>
    service.submit(REVISION_ID, { nextApproverId: null }, ACTOR, globalAccess());
  const approve = (service: BoqService) =>
    service.approve(REVISION_ID, { remarks: null, nextApproverId: null }, ACTOR, globalAccess());
  const oldApproved = revisionRow({ id: 'old', status: 'APPROVED' });

  it('refuses to submit a revision without lines', async () => {
    const { service } = setup(revisionRow({ lines: [] }));

    await expect(codeOf(submit(service))).resolves.toBe('BOQ_EMPTY');
  });

  it('submits and writes the route in the same transaction', async () => {
    const { tx, approvals, service } = setup();

    await submit(service);

    expect(statusChanges(tx)).toEqual([
      expect.objectContaining({ status: 'SUBMITTED', approvalCycle: 1, submittedById: ACTOR }),
    ]);
    expect(approvals.writeSubmit).toHaveBeenCalledWith(tx, REVISION_ID, PLAN, ACTOR);
  });

  it('keeps the old approved revision while levels remain', async () => {
    const { tx, service } = setup(revisionRow({ status: 'SUBMITTED' }));

    await approve(service);

    expect(tx.boqRevision.findFirst).not.toHaveBeenCalled();
    expect(statusChanges(tx)).toEqual([{ updatedById: ACTOR }]);
  });

  it('supersedes the old revision before approving the new one, in one transaction', async () => {
    const { prisma, tx, approvals, recorder, service } = setup(
      revisionRow({ status: 'SUBMITTED' }),
    );
    approvals.planApprove.mockResolvedValue({ ...PLAN, finished: true } as never);
    tx.boqRevision.findFirst.mockResolvedValue(oldApproved as never);

    await approve(service);

    expect(prisma.$transaction).toHaveBeenCalledTimes(1);
    expect(statusChanges(tx)).toEqual([
      expect.objectContaining({ status: 'SUPERSEDED' }),
      expect.objectContaining({ status: 'APPROVED' }),
    ]);
    expect(recorder.audit().map((event) => event.entityId)).toEqual(['old', REVISION_ID]);
  });

  it('supersedes at Submit when the maker completes the ladder', async () => {
    const { tx, approvals, service } = setup();
    approvals.planSubmit.mockResolvedValue({ ...PLAN, finished: true } as never);
    tx.boqRevision.findFirst.mockResolvedValue(oldApproved as never);

    await submit(service);

    expect(statusChanges(tx).map((data) => data.status)).toEqual(['SUPERSEDED', 'APPROVED']);
  });

  it('rejects back to the maker without touching the approved revision', async () => {
    const { tx, approvals, service } = setup(revisionRow({ status: 'SUBMITTED' }));

    await service.reject(REVISION_ID, { remarks: 'Rates' }, ACTOR, globalAccess());

    expect(statusChanges(tx)).toEqual([{ status: 'REJECTED', updatedById: ACTOR }]);
    expect(approvals.writeReject).toHaveBeenCalledWith(tx, expect.anything(), PLAN, ACTOR, 'Rates');
  });

  it('lets an approver on the route open the revision without BoQ permission', async () => {
    const { approvals, service } = setup();
    const none = scopedAccess('PROJECT', { projectId: NODE_ID }, []);

    await expect(codeOf(service.get(REVISION_ID, none, ACTOR))).resolves.toBe('NOT_FOUND');

    approvals.isOnRoute.mockResolvedValue(true as never);

    await expect(service.get(REVISION_ID, none, ACTOR)).resolves.toMatchObject({
      id: REVISION_ID,
    });
  });

  it('keeps reassigning to Administrators', async () => {
    const { service } = setup(revisionRow({ status: 'SUBMITTED' }));
    const manager = scopedAccess('PROJECT', { projectId: PROJECT_ID }, ['planning.boq.manage']);

    await expect(
      codeOf(
        service.reassignApprover(REVISION_ID, { approverId: ACTOR, remarks: 'x' }, ACTOR, manager),
      ),
    ).resolves.toBe('FORBIDDEN');
  });
});

describe('BoqService lookups', () => {
  const viewer = () => scopedAccess('PROJECT', { projectId: PROJECT_ID }, ['planning.boq.view']);

  it('gives the WBS of a project to a BoQ viewer, without manage rights', async () => {
    const { prisma, service } = setup();

    await expect(service.wbsTree(PROJECT_ID, viewer())).resolves.toEqual({
      items: [],
      canManage: false,
    });
    expect(prisma.wbsNode.findMany).toHaveBeenCalledWith({ where: { projectId: PROJECT_ID } });
  });

  it('hides the WBS of a project outside the BoQ scope', async () => {
    const { prisma, service } = setup();
    const other = scopedAccess('PROJECT', { projectId: COMPANY_ID }, ['planning.boq.view']);

    await expect(codeOf(service.wbsTree(PROJECT_ID, other))).resolves.toBe('NOT_FOUND');
    expect(prisma.wbsNode.findMany).not.toHaveBeenCalled();
  });
});
