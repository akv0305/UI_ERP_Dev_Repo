import { jest } from '@jest/globals';
import { CreateIndentRequest } from '@uie/contracts';
import type { AuditService } from '../audit/audit.service';
import { codeOf, globalAccess } from '../masters/test-harness';
import type { PrismaService } from '../prisma/prisma.service';
import { IndentsService } from './indents.service';

const ACTOR = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const COMPANY_ID = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const PROJECT_ID = '11111111-1111-4111-8111-111111111111';
const SITE_ID = '22222222-2222-4222-8222-222222222222';
const ITEM_ID = '44444444-4444-4444-8444-444444444444';
const NODE_ID = '33333333-3333-4333-8333-333333333333';

const scope = { id: PROJECT_ID, code: 'TDV', name: 'Test' };

/** Enough of a saved indent for the audit snapshot and the response. */
const saved = {
  id: 'indent',
  companyId: COMPANY_ID,
  projectId: PROJECT_ID,
  siteId: SITE_ID,
  status: 'DRAFT',
  number: null,
  company: { id: COMPANY_ID, code: 'C', legalName: 'Company' },
  project: scope,
  site: scope,
  store: null,
  indentDate: new Date('2026-01-01T00:00:00Z'),
  requiredByDate: null,
  createdAt: new Date('2026-01-01T00:00:00Z'),
  updatedAt: new Date('2026-01-01T00:00:00Z'),
  createdById: ACTOR,
  submittedById: null,
  submittedAt: null,
  decidedAt: null,
  cancelledAt: null,
  _count: { lines: 1 },
  lines: [],
};

function setup(approvedBoq: boolean) {
  const tx = {
    $executeRaw: jest.fn(async () => 1),
    boqRevision: { count: jest.fn(async () => (approvedBoq ? 1 : 0)) },
    wbsNode: { findMany: jest.fn(async () => [{ id: NODE_ID }]) },
    indent: { create: jest.fn(async (_args: unknown) => saved) },
  };
  const prisma = {
    site: {
      findUnique: jest.fn(async () => ({
        isActive: true,
        projectId: PROJECT_ID,
        project: { isActive: true, companyId: COMPANY_ID, company: { isActive: true } },
      })),
    },
    item: {
      findMany: jest.fn(async () => [
        {
          id: ITEM_ID,
          code: 'ITM-000001',
          status: 'APPROVED',
          isActive: true,
          unit: { decimalPlaces: 2 },
        },
      ]),
    },
    $transaction: jest.fn(async (work: (client: typeof tx) => Promise<unknown>) => work(tx)),
  };
  const audit = { record: jest.fn(async () => undefined) };
  const service = new IndentsService(
    prisma as unknown as PrismaService,
    audit as unknown as AuditService,
  );

  return { tx, service };
}

function request(wbsNodeId?: string) {
  return CreateIndentRequest.parse({
    projectId: PROJECT_ID,
    siteId: SITE_ID,
    indentDate: '2026-01-01',
    requestedBy: 'Store keeper',
    lines: [{ itemId: ITEM_ID, requiredQty: '2', wbsNodeId }],
  });
}

describe('IndentsService.create and the WBS element (W-6)', () => {
  it('refuses a line without an element once the BoQ is approved', async () => {
    const { tx, service } = setup(true);

    await expect(codeOf(service.create(request(), ACTOR, globalAccess()))).resolves.toBe(
      'WBS_REQUIRED',
    );
    expect(tx.indent.create).not.toHaveBeenCalled();
  });

  it('saves the chosen element on the line', async () => {
    const { tx, service } = setup(true);

    await service.create(request(NODE_ID), ACTOR, globalAccess());

    expect(tx.indent.create.mock.calls[0]?.[0]).toMatchObject({
      data: { lines: { create: [expect.objectContaining({ wbsNodeId: NODE_ID })] } },
    });
  });

  it('keeps the element optional without an approved BoQ', async () => {
    const { tx, service } = setup(false);

    await service.create(request(), ACTOR, globalAccess());

    expect(tx.indent.create).toHaveBeenCalledTimes(1);
  });
});
