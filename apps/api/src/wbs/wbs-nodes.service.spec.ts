import { jest } from '@jest/globals';
import { CreateWbsNodeRequest, UpdateWbsNodeRequest } from '@uie/contracts';
import { AuditService } from '../audit/audit.service';
import { codeOf, globalAccess, scopedAccess, TransactionRecorder } from '../masters/test-harness';
import type { PrismaService } from '../prisma/prisma.service';
import { WbsNodesService } from './wbs-nodes.service';
import { inTreeOrder } from './wbs.mapper';

const ACTOR = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const COMPANY_ID = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const PROJECT_ID = '11111111-1111-4111-8111-111111111111';
const TEMPLATE_ID = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';
const NODE_ID = '22222222-2222-4222-8222-222222222222';
const PARENT_ID = '33333333-3333-4333-8333-333333333333';

const PROJECT = { projectId: PROJECT_ID };

function nodeRow(overrides: Record<string, unknown> = {}) {
  return {
    id: NODE_ID,
    templateId: null as string | null,
    projectId: PROJECT_ID as string | null,
    parentId: null as string | null,
    code: 'UIE-01',
    name: 'Tunnel',
    level: 1,
    accountHead: null,
    costType: null,
    classification: null,
    sortOrder: 0,
    isActive: true,
    createdAt: new Date('2026-01-01T00:00:00Z'),
    updatedAt: new Date('2026-01-01T00:00:00Z'),
    createdById: ACTOR,
    updatedById: ACTOR,
    ...overrides,
  };
}

/** Request as the validation pipe delivers it. */
function newNode(overrides: Record<string, unknown> = {}) {
  return CreateWbsNodeRequest.parse({ code: 'uie-02', name: 'Lining', ...overrides });
}

function setup() {
  const recorder = new TransactionRecorder();
  const tx = {
    $executeRaw: jest.fn(async () => 0),
    wbsNode: {
      findFirst: jest.fn(),
      findMany: jest.fn(),
      count: jest.fn(),
      create: recorder.write('wbsNode.create', () => nodeRow()),
      update: recorder.write('wbsNode.update', () => nodeRow()),
      createMany: recorder.write('wbsNode.createMany'),
    },
    auditEvent: {
      create: recorder.write('auditEvent.create'),
      createMany: recorder.write('auditEvent.createMany'),
    },
  };
  const prisma = {
    project: { findUnique: jest.fn() },
    wbsTemplate: { findUnique: jest.fn() },
    wbsNode: { findMany: jest.fn() },
    $transaction: jest.fn(recorder.run(tx)),
  };
  prisma.project.findUnique.mockResolvedValue({
    id: PROJECT_ID,
    companyId: COMPANY_ID,
    isActive: true,
  });
  prisma.wbsTemplate.findUnique.mockResolvedValue({
    id: TEMPLATE_ID,
    code: 'WBT-0001',
    isActive: true,
  });
  tx.wbsNode.findFirst.mockResolvedValue(null);
  tx.wbsNode.count.mockResolvedValue(0);

  const service = new WbsNodesService(prisma as unknown as PrismaService, new AuditService());

  return { prisma, tx, recorder, service };
}

function createdData(tx: ReturnType<typeof setup>['tx']): Record<string, unknown> {
  return (tx.wbsNode.create.mock.calls[0] as [{ data: Record<string, unknown> }])[0].data;
}

describe('WBS node request', () => {
  it('uppercases the code and rejects spaces and over 40 characters', () => {
    expect(newNode().code).toBe('UIE-02');
    expect(CreateWbsNodeRequest.safeParse({ code: 'A B', name: 'x' }).success).toBe(false);
    expect(CreateWbsNodeRequest.safeParse({ code: 'A'.repeat(41), name: 'x' }).success).toBe(false);
  });

  it('limits the classification texts to 200 characters', () => {
    const long = 'x'.repeat(201);

    expect(
      CreateWbsNodeRequest.safeParse({ code: 'A', name: 'x', accountHead: long }).success,
    ).toBe(false);
  });
});

describe('WbsNodesService.add', () => {
  it('adds a level 1 element without a parent and audits it', async () => {
    const { tx, recorder, service } = setup();

    await service.add(PROJECT, newNode(), ACTOR, globalAccess());

    expect(createdData(tx)).toMatchObject({ projectId: PROJECT_ID, parentId: null, level: 1 });
    expect(recorder.tables()).toEqual(['wbsNode.create', 'auditEvent.create']);
    expect(recorder.audit()).toEqual([
      expect.objectContaining({ entityType: 'WbsNode', companyId: COMPANY_ID }),
    ]);
  });

  it('takes the level from the parent', async () => {
    const { tx, service } = setup();
    tx.wbsNode.findFirst.mockResolvedValueOnce(nodeRow({ id: PARENT_ID, level: 3 }));

    await service.add(PROJECT, newNode({ parentId: PARENT_ID }), ACTOR, globalAccess());

    expect(createdData(tx)).toMatchObject({ parentId: PARENT_ID, level: 4 });
  });

  it('refuses a fifth level', async () => {
    const { tx, recorder, service } = setup();
    tx.wbsNode.findFirst.mockResolvedValueOnce(nodeRow({ id: PARENT_ID, level: 4 }));

    await expect(
      codeOf(service.add(PROJECT, newNode({ parentId: PARENT_ID }), ACTOR, globalAccess())),
    ).resolves.toBe('WBS_MAX_LEVEL');
    expect(recorder.committed).toEqual([]);
  });

  it('refuses a parent that is not in the same tree', async () => {
    const { tx, service } = setup();

    await expect(
      codeOf(service.add(PROJECT, newNode({ parentId: PARENT_ID }), ACTOR, globalAccess())),
    ).resolves.toBe('INVALID_WBS_PARENT');
    expect(tx.wbsNode.findFirst).toHaveBeenCalledWith({
      where: { projectId: PROJECT_ID, id: PARENT_ID },
    });
  });

  it('refuses an inactive parent and an inactive project', async () => {
    const { prisma, tx, service } = setup();
    tx.wbsNode.findFirst.mockResolvedValueOnce(nodeRow({ id: PARENT_ID, isActive: false }));

    await expect(
      codeOf(service.add(PROJECT, newNode({ parentId: PARENT_ID }), ACTOR, globalAccess())),
    ).resolves.toBe('PARENT_INACTIVE');

    prisma.project.findUnique.mockResolvedValue({
      id: PROJECT_ID,
      companyId: COMPANY_ID,
      isActive: false,
    });

    await expect(codeOf(service.add(PROJECT, newNode(), ACTOR, globalAccess()))).resolves.toBe(
      'PARENT_INACTIVE',
    );
  });

  it('refuses a code already used in the tree', async () => {
    const { tx, service } = setup();
    tx.wbsNode.findFirst.mockResolvedValueOnce({ id: 'other' });

    await expect(codeOf(service.add(PROJECT, newNode(), ACTOR, globalAccess()))).resolves.toBe(
      'DUPLICATE_CODE',
    );
  });

  it('adds to a template with no company on the audit row', async () => {
    const { tx, recorder, service } = setup();

    await service.add({ templateId: TEMPLATE_ID }, newNode(), ACTOR, globalAccess());

    expect(createdData(tx)).toMatchObject({ templateId: TEMPLATE_ID });
    expect(createdData(tx)).not.toHaveProperty('projectId');
    expect(recorder.audit()).toEqual([expect.objectContaining({ companyId: null })]);
  });
});

describe('WbsNodesService access', () => {
  it('lets a project-scoped manager write and reports canManage', async () => {
    const { prisma, service } = setup();
    prisma.wbsNode.findMany.mockResolvedValue([nodeRow()]);
    const access = scopedAccess('PROJECT', { projectId: PROJECT_ID }, ['planning.wbs.manage']);

    await expect(service.tree(PROJECT, access)).resolves.toMatchObject({ canManage: true });
    await expect(codeOf(service.add(PROJECT, newNode(), ACTOR, access))).resolves.toBeUndefined();
  });

  it('gives a view-only user FORBIDDEN and an out-of-scope user NOT_FOUND', async () => {
    const { service } = setup();
    const viewer = scopedAccess('PROJECT', { projectId: PROJECT_ID }, ['planning.wbs.view']);
    const outsider = scopedAccess('PROJECT', { projectId: PARENT_ID }, ['planning.wbs.manage']);

    await expect(codeOf(service.add(PROJECT, newNode(), ACTOR, viewer))).resolves.toBe('FORBIDDEN');
    await expect(codeOf(service.tree(PROJECT, outsider))).resolves.toBe('NOT_FOUND');
  });

  it('does not let project permissions change a template', async () => {
    const { service } = setup();
    const access = scopedAccess('PROJECT', { projectId: PROJECT_ID }, ['planning.wbs.manage']);

    await expect(
      codeOf(service.add({ templateId: TEMPLATE_ID }, newNode(), ACTOR, access)),
    ).resolves.toBe('FORBIDDEN');
  });
});

describe('WbsNodesService.update', () => {
  const changes = UpdateWbsNodeRequest.parse({ name: 'Tunnel works', sortOrder: 5 });

  it('writes text fields and sortOrder only', async () => {
    const { tx, recorder, service } = setup();
    tx.wbsNode.findFirst.mockResolvedValue(nodeRow());

    await service.update(PROJECT, NODE_ID, changes, ACTOR, globalAccess());

    const data = (tx.wbsNode.update.mock.calls[0] as [{ data: Record<string, unknown> }])[0].data;

    expect(data).toMatchObject({ name: 'Tunnel works', sortOrder: 5 });
    expect(data).not.toHaveProperty('code');
    expect(data).not.toHaveProperty('level');
    expect(data).not.toHaveProperty('parentId');
    expect(recorder.audit()).toEqual([expect.objectContaining({ action: 'UPDATE' })]);
  });

  it('refuses a different code', async () => {
    const { tx, service } = setup();
    tx.wbsNode.findFirst.mockResolvedValue(nodeRow());

    await expect(
      codeOf(service.update(PROJECT, NODE_ID, { ...changes, code: 'NEW' }, ACTOR, globalAccess())),
    ).resolves.toBe('CODE_IMMUTABLE');
  });

  it('writes nothing when nothing changes', async () => {
    const { tx, recorder, service } = setup();
    tx.wbsNode.findFirst.mockResolvedValue(nodeRow());

    await service.update(
      PROJECT,
      NODE_ID,
      UpdateWbsNodeRequest.parse({ name: 'Tunnel', sortOrder: 0 }),
      ACTOR,
      globalAccess(),
    );

    expect(recorder.committed).toEqual([]);
  });

  it('answers NOT_FOUND for an element of another tree', async () => {
    const { service } = setup();

    await expect(
      codeOf(service.update(PROJECT, NODE_ID, changes, ACTOR, globalAccess())),
    ).resolves.toBe('NOT_FOUND');
  });
});

describe('WbsNodesService.deactivate and reactivate', () => {
  it('refuses to deactivate while active children exist', async () => {
    const { tx, recorder, service } = setup();
    tx.wbsNode.findFirst.mockResolvedValue(nodeRow());
    tx.wbsNode.count.mockResolvedValue(1);

    await expect(codeOf(service.deactivate(PROJECT, NODE_ID, ACTOR, globalAccess()))).resolves.toBe(
      'HAS_ACTIVE_CHILDREN',
    );
    expect(recorder.committed).toEqual([]);
  });

  it('records DEACTIVATE for an element without active children', async () => {
    const { tx, recorder, service } = setup();
    tx.wbsNode.findFirst.mockResolvedValue(nodeRow());
    tx.wbsNode.update.mockImplementation(async () => nodeRow({ isActive: false }));

    await service.deactivate(PROJECT, NODE_ID, ACTOR, globalAccess());

    expect(recorder.audit()).toEqual([expect.objectContaining({ action: 'DEACTIVATE' })]);
  });

  it('refuses to reactivate while the parent is inactive', async () => {
    const { tx, service } = setup();
    tx.wbsNode.findFirst
      .mockResolvedValueOnce(nodeRow({ parentId: PARENT_ID, level: 2, isActive: false }))
      .mockResolvedValueOnce(nodeRow({ id: PARENT_ID, isActive: false }));

    await expect(codeOf(service.reactivate(PROJECT, NODE_ID, ACTOR, globalAccess()))).resolves.toBe(
      'PARENT_INACTIVE',
    );
  });

  it('records REACTIVATE when the parent is active', async () => {
    const { tx, recorder, service } = setup();
    tx.wbsNode.findFirst
      .mockResolvedValueOnce(nodeRow({ parentId: PARENT_ID, level: 2, isActive: false }))
      .mockResolvedValueOnce(nodeRow({ id: PARENT_ID }));

    await service.reactivate(PROJECT, NODE_ID, ACTOR, globalAccess());

    expect(recorder.audit()).toEqual([expect.objectContaining({ action: 'REACTIVATE' })]);
  });
});

describe('WbsNodesService.copyTemplate', () => {
  const source = [
    nodeRow({ id: 'root', projectId: null, templateId: TEMPLATE_ID, code: 'R' }),
    nodeRow({
      id: 'child',
      projectId: null,
      templateId: TEMPLATE_ID,
      parentId: 'root',
      code: 'R.01',
      level: 2,
    }),
  ];

  function createdRows(tx: ReturnType<typeof setup>['tx']): Record<string, unknown>[] {
    return (tx.wbsNode.createMany.mock.calls[0] as [{ data: Record<string, unknown>[] }])[0].data;
  }

  it('copies active elements keeping the hierarchy, audited in one transaction', async () => {
    const { prisma, tx, recorder, service } = setup();
    tx.wbsNode.findMany
      .mockResolvedValueOnce(source)
      .mockResolvedValueOnce([nodeRow({ id: 'new-root', code: 'R' })]);

    await service.copyTemplate(PROJECT_ID, TEMPLATE_ID, ACTOR, globalAccess());

    const [root, child] = createdRows(tx);

    expect(tx.wbsNode.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { templateId: TEMPLATE_ID, isActive: true } }),
    );
    expect(root).toMatchObject({ projectId: PROJECT_ID, parentId: null, code: 'R', level: 1 });
    expect(child).toMatchObject({ parentId: root?.id, code: 'R.01', level: 2 });
    expect(root?.id).not.toBe('root');
    expect(root).not.toHaveProperty('templateId');
    expect(prisma.$transaction).toHaveBeenCalledTimes(1);
    expect(recorder.tables()).toEqual(['wbsNode.createMany', 'auditEvent.createMany']);
  });

  it('refuses a project that already has any element', async () => {
    const { tx, recorder, service } = setup();
    tx.wbsNode.count.mockResolvedValue(1);

    await expect(
      codeOf(service.copyTemplate(PROJECT_ID, TEMPLATE_ID, ACTOR, globalAccess())),
    ).resolves.toBe('WBS_NOT_EMPTY');
    expect(tx.wbsNode.count).toHaveBeenCalledWith({ where: { projectId: PROJECT_ID } });
    expect(recorder.committed).toEqual([]);
  });

  it('refuses an inactive template', async () => {
    const { prisma, service } = setup();
    prisma.wbsTemplate.findUnique.mockResolvedValue({ id: TEMPLATE_ID, isActive: false });

    await expect(
      codeOf(service.copyTemplate(PROJECT_ID, TEMPLATE_ID, ACTOR, globalAccess())),
    ).resolves.toBe('PARENT_INACTIVE');
  });

  it('needs template view as well as project manage', async () => {
    const { service } = setup();
    const access = scopedAccess('PROJECT', { projectId: PROJECT_ID }, ['planning.wbs.manage']);

    await expect(
      codeOf(service.copyTemplate(PROJECT_ID, TEMPLATE_ID, ACTOR, access)),
    ).resolves.toBe('FORBIDDEN');
  });
});

describe('inTreeOrder', () => {
  it('lists depth first, siblings by sortOrder then code', () => {
    const nodes = [
      nodeRow({ id: 'b', code: 'B' }),
      nodeRow({ id: 'a2', parentId: 'a', code: 'A.10', level: 2 }),
      nodeRow({ id: 'a', code: 'A' }),
      nodeRow({ id: 'a1', parentId: 'a', code: 'A.2', level: 2 }),
      nodeRow({ id: 'first', code: 'Z', sortOrder: -1 }),
    ];

    expect(inTreeOrder(nodes).map((node) => node.id)).toEqual(['first', 'a', 'a1', 'a2', 'b']);
  });
});

describe('WbsNodesService.projectOptions', () => {
  it('lists active projects within the WBS access of the user', async () => {
    const { prisma, service } = setup();
    const findMany = jest.fn(async () => [
      { id: PROJECT_ID, code: 'P1', name: 'Metro', companyId: COMPANY_ID },
    ]);
    Object.assign(prisma.project, { findMany });
    const access = scopedAccess('PROJECT', { projectId: PROJECT_ID }, ['planning.wbs.view']);

    const result = await service.projectOptions(access);

    expect(result.items).toEqual([expect.objectContaining({ id: PROJECT_ID })]);
    expect(findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: { in: [PROJECT_ID] }, isActive: true, company: { isActive: true } },
      }),
    );
  });
});

describe('WbsNodesService BoQ in-use checks (PD-057 W-3)', () => {
  const IN_USE = { where: expect.objectContaining({ boqLines: expect.anything() }) };

  /** No active children; `used` elements have lines of a revision that is not superseded. */
  function withLines() {
    const context = setup();
    context.tx.wbsNode.count.mockImplementation(async (args: unknown) =>
      'boqLines' in (args as { where: object }).where ? 1 : 0,
    );

    return context;
  }

  it('refuses to deactivate an element with BoQ lines', async () => {
    const { tx, recorder, service } = withLines();
    tx.wbsNode.findFirst.mockResolvedValue(nodeRow());

    await expect(codeOf(service.deactivate(PROJECT, NODE_ID, ACTOR, globalAccess()))).resolves.toBe(
      'WBS_IN_USE',
    );
    expect(tx.wbsNode.count).toHaveBeenLastCalledWith(IN_USE);
    expect(recorder.committed).toEqual([]);
  });

  it('refuses a child under an element with BoQ lines', async () => {
    const { tx, service } = withLines();
    tx.wbsNode.findFirst.mockResolvedValueOnce(nodeRow({ id: PARENT_ID }));

    await expect(
      codeOf(service.add(PROJECT, newNode({ parentId: PARENT_ID }), ACTOR, globalAccess())),
    ).resolves.toBe('WBS_IN_USE');
  });

  it('refuses to reactivate a child once the parent has BoQ lines', async () => {
    const { tx, service } = withLines();
    tx.wbsNode.findFirst
      .mockResolvedValueOnce(nodeRow({ parentId: PARENT_ID, level: 2, isActive: false }))
      .mockResolvedValueOnce(nodeRow({ id: PARENT_ID }));

    await expect(codeOf(service.reactivate(PROJECT, NODE_ID, ACTOR, globalAccess()))).resolves.toBe(
      'WBS_IN_USE',
    );
  });
});

describe('WbsNodesService.deactivate with purchase documents', () => {
  it('refuses an element used by lines of open indents or purchase orders', async () => {
    const { tx, recorder, service } = setup();
    tx.wbsNode.findFirst.mockResolvedValue(nodeRow());
    // Active children, BoQ lines, then document lines.
    tx.wbsNode.count.mockResolvedValueOnce(0).mockResolvedValueOnce(0).mockResolvedValueOnce(1);

    await expect(codeOf(service.deactivate(PROJECT, NODE_ID, ACTOR, globalAccess()))).resolves.toBe(
      'WBS_IN_USE',
    );
    expect(recorder.committed).toEqual([]);
    expect(tx.wbsNode.count).toHaveBeenLastCalledWith({
      where: {
        id: NODE_ID,
        OR: [
          { indentLines: { some: { indent: { status: { not: 'CANCELLED' } } } } },
          {
            purchaseOrderLines: {
              some: { purchaseOrder: { status: { notIn: ['CANCELLED', 'SUPERSEDED'] } } },
            },
          },
        ],
      },
    });
  });
});
