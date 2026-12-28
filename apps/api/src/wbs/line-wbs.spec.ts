import { jest } from '@jest/globals';
import { budgetLineOf, budgetStatusOf, type BudgetFigures } from '@uie/contracts';
import { indentInvalidWbs, indentWbsRequired } from '../indents/indent-errors';
import { codeOf } from '../masters/test-harness';
import { assertLineWbs, assertProjectHasSite, budgetFor, wbsLeafOptions } from './line-wbs';

const PROJECT_ID = '11111111-1111-4111-8111-111111111111';
const DOCUMENT_ID = '22222222-2222-4222-8222-222222222222';
const ITEM_ID = '44444444-4444-4444-8444-444444444444';
const ERRORS = { required: indentWbsRequired, invalid: indentInvalidWbs };

const decimal = (value: string) => ({ toFixed: () => value });
type Client = Parameters<typeof budgetFor>[0];

function setup(approved: boolean, leaves: string[] = ['leaf']) {
  const client = {
    $executeRaw: jest.fn(async () => 1),
    boqRevision: {
      count: jest.fn(async () => (approved ? 1 : 0)),
      findFirst: jest.fn(async (): Promise<unknown> => null),
    },
    wbsNode: {
      findMany: jest.fn(async (_args: unknown): Promise<unknown[]> => leaves.map((id) => ({ id }))),
    },
    indentLine: { findMany: jest.fn(async (_args: unknown): Promise<unknown[]> => []) },
    purchaseOrderLine: { findMany: jest.fn(async (_args: unknown): Promise<unknown[]> => []) },
    site: { count: jest.fn(async () => 0) },
  };

  return { client, db: client as unknown as Client };
}

const check = (db: Client, ids: (string | null)[]) =>
  assertLineWbs(
    db,
    PROJECT_ID,
    ids.map((wbsNodeId) => ({ wbsNodeId })),
    ERRORS,
  );

describe('assertLineWbs', () => {
  it('needs an element on every line once the project has an approved BoQ', async () => {
    const { db } = setup(true);

    await expect(codeOf(check(db, ['leaf', null]))).resolves.toBe('WBS_REQUIRED');
    await expect(check(db, ['leaf', 'leaf'])).resolves.toBeUndefined();
  });

  it('leaves the element optional without an approved BoQ', async () => {
    const { client, db } = setup(false);

    await expect(check(db, [null])).resolves.toBeUndefined();
    expect(client.wbsNode.findMany).not.toHaveBeenCalled();
    expect(client.$executeRaw).not.toHaveBeenCalled();
  });

  it('accepts only an active leaf of the project, under the tree lock', async () => {
    const { client, db } = setup(false);

    await expect(codeOf(check(db, ['parent-or-foreign']))).resolves.toBe('INVALID_WBS_NODE');
    expect(client.$executeRaw).toHaveBeenCalledTimes(1);
    expect(client.wbsNode.findMany).toHaveBeenCalledWith({
      where: {
        id: { in: ['parent-or-foreign'] },
        projectId: PROJECT_ID,
        isActive: true,
        children: { none: { isActive: true } },
      },
      select: { id: true },
    });
  });
});

describe('wbsLeafOptions', () => {
  it('lists active elements without an active child and says whether one is required', async () => {
    const node = (id: string, parentId: string | null, isActive = true) => ({
      id,
      parentId,
      code: id.toUpperCase(),
      name: id,
      sortOrder: 0,
      isActive,
    });
    const { client, db } = setup(true);
    client.wbsNode.findMany.mockResolvedValue([
      node('a', null),
      node('a1', 'a'),
      node('b', null),
      node('b1', 'b', false),
    ]);

    const result = await wbsLeafOptions(db, PROJECT_ID);

    expect(result.required).toBe(true);
    expect(result.items.map((item) => item.id)).toEqual(['a1', 'b']);
  });

  it('is refused for a project without one of the caller’s sites', async () => {
    const { db } = setup(true);

    await expect(codeOf(assertProjectHasSite(db, PROJECT_ID, ['other']))).resolves.toBe(
      'NOT_FOUND',
    );
  });
});

describe('budgetFor', () => {
  const line = { wbsNodeId: 'leaf', itemId: ITEM_ID };
  const row = { wbsNodeId: 'leaf', itemId: ITEM_ID };

  it('has nothing to compare without an element or an approved BoQ', async () => {
    const { client, db } = setup(false);

    await expect(budgetFor(db, PROJECT_ID, [{ ...line, wbsNodeId: null }])).resolves.toEqual({
      hasApprovedBoq: false,
      items: [],
    });
    expect(client.boqRevision.findFirst).not.toHaveBeenCalled();
    await expect(budgetFor(db, PROJECT_ID, [line])).resolves.toEqual({
      hasApprovedBoq: false,
      items: [],
    });
  });

  it('sums BoQ, indented (approved quantity once set) and ordered, without the document', async () => {
    const { client, db } = setup(true);
    client.boqRevision.findFirst.mockResolvedValue({
      lines: [{ ...row, quantity: decimal('100.000'), amount: decimal('5000.00') }],
    });
    client.indentLine.findMany.mockResolvedValue([
      { ...row, requiredQty: decimal('30.000'), approvedQty: decimal('20.000') },
      { ...row, requiredQty: decimal('5.500'), approvedQty: null },
    ]);
    client.purchaseOrderLine.findMany.mockResolvedValue([
      { ...row, quantity: decimal('10.000'), taxableAmount: decimal('480.25') },
      { ...row, quantity: decimal('2.000'), taxableAmount: decimal('100.10') },
    ]);

    const result = await budgetFor(db, PROJECT_ID, [line, line], DOCUMENT_ID);

    expect(result.items).toEqual([
      {
        ...line,
        boqQuantity: '100.000',
        boqAmount: '5000.00',
        indentedQuantity: '25.500',
        orderedQuantity: '12.000',
        orderedAmount: '580.35',
      },
    ]);
    expect(client.indentLine.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          OR: [line],
          indent: {
            projectId: PROJECT_ID,
            status: { not: 'CANCELLED' },
            id: { not: DOCUMENT_ID },
          },
        },
      }),
    );
    expect(client.purchaseOrderLine.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          OR: [line],
          purchaseOrder: { projectId: PROJECT_ID, status: 'APPROVED', id: { not: DOCUMENT_ID } },
        },
      }),
    );
  });
});

describe('budget warning figures', () => {
  const figures: BudgetFigures = {
    wbsNodeId: DOCUMENT_ID,
    itemId: ITEM_ID,
    boqQuantity: '100.000',
    boqAmount: '5000.00',
    indentedQuantity: '90.000',
    orderedQuantity: '50.000',
    orderedAmount: '4000.00',
  };

  it('measures an indent by quantity against the indented total', () => {
    expect(budgetStatusOf(figures, '10', null)).toEqual({
      balanceQuantity: '0.000',
      balanceAmount: null,
      overBudget: false,
    });
    expect(budgetStatusOf(figures, '10.001', null)).toMatchObject({
      balanceQuantity: '-0.001',
      overBudget: true,
    });
  });

  it('flags a purchase order over the amount even within the quantity', () => {
    expect(budgetStatusOf(figures, '10', '1000.01')).toEqual({
      balanceQuantity: '40.000',
      balanceAmount: '-0.01',
      overBudget: true,
    });
  });

  it('adds up every line of the document on the same element and item', () => {
    const order = { wbsNodeId: DOCUMENT_ID, itemId: ITEM_ID, quantity: '30', amount: '100.00' };

    expect(budgetLineOf([figures], [order, order], order)).toMatchObject({
      balanceQuantity: '-10.000',
      overBudget: true,
    });
    expect(budgetLineOf([], [order], order)).toBeNull();
  });

  it('treats an item missing from the BoQ as a budget of 0', () => {
    const none = { ...figures, boqQuantity: '0.000', indentedQuantity: '0.000' };

    expect(budgetStatusOf(none, '1', null).overBudget).toBe(true);
  });
});
