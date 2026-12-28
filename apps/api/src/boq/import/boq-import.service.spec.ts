import { jest } from '@jest/globals';
import { BOQ_IMPORT_MAX_ROWS, type BoqImportRowInput } from '@uie/contracts';
import type { AuditService } from '../../audit/audit.service';
import type { SheetData } from '../../items/import/import-sheet';
import { codeOf, scopedAccess } from '../../masters/test-harness';
import type { PrismaService } from '../../prisma/prisma.service';
import { checkBoqRows, type BoqImportContext } from './boq-import-matching';
import { BoqImportService } from './boq-import.service';

const COMPANY_ID = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const PROJECT_ID = '11111111-1111-4111-8111-111111111111';
const REVISION_ID = '22222222-2222-4222-8222-222222222222';
const ACTOR = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';

const HEADER = ['WBS Code', 'Item Code', 'Quantity', 'Rate', 'Remarks'];

const node = (id: string, code: string, parentId: string | null = null, isActive = true) => ({
  id,
  parentId,
  code,
  name: `Element ${code}`,
  isActive,
});

const item = (id: string, code: string, overrides: Record<string, unknown> = {}) => ({
  id,
  code,
  description: `Item ${code}`,
  status: 'APPROVED',
  isActive: true,
  unit: { code: 'BAG', decimalPlaces: 1 },
  ...overrides,
});

const CONTEXT: BoqImportContext = {
  nodes: [node('a', 'A'), node('a1', 'A.01', 'a'), node('a2', 'A.02', 'a', false), node('b', 'B')],
  items: [
    item('i1', 'ITM-000001'),
    item('i2', 'ITM-000002'),
    item('i3', 'ITM-000003', { status: 'DRAFT' }),
    item('i4', 'ITM-000004', { isActive: false }),
  ],
  lines: [{ wbsNodeId: 'b', itemId: 'i1' }],
};

function row(rowNumber: number, overrides: Partial<BoqImportRowInput> = {}): BoqImportRowInput {
  return {
    rowNumber,
    wbsCode: 'A.01',
    itemCode: 'ITM-000001',
    quantity: '2',
    rate: '10',
    remarks: '',
    ...overrides,
  };
}

function sheet(dataRows: string[][]): SheetData[] {
  return [
    {
      name: 'Sheet1',
      rows: [
        { rowNumber: 1, cells: HEADER },
        ...dataRows.map((cells, index) => ({ rowNumber: index + 2, cells })),
      ],
    },
  ];
}

const codes = (rows: ReturnType<typeof checkBoqRows>) =>
  rows.map((checked) => checked.result.issues.map((issue) => issue.code));

interface Existing {
  /** Status of the open revision; null = none. */
  open?: string | null;
  /** The project has a revision (approved) but no open one. */
  approvedOnly?: boolean;
}

function setup(existing: Existing = {}) {
  const open = existing.open === undefined ? null : existing.open;
  const created: Record<string, unknown>[] = [];
  const decimal = (value: string) => ({ toFixed: () => value });
  const revision = () => ({
    id: REVISION_ID,
    revisionNo: 0,
    status: open ?? 'DRAFT',
    subtotal: decimal('0.00'),
    remarks: null,
    approvalCycle: 0,
    project: { code: 'TDV', companyId: COMPANY_ID },
    lines: created.map((data) => ({
      id: data.id,
      amount: decimal(String(data.amount)),
      quantity: decimal(String(data.quantity)),
      rate: decimal(String(data.rate)),
      remarks: data.remarks,
      wbsNode: { code: 'A.01' },
      item: { code: 'ITM-000001' },
    })),
  });
  const tx = {
    $executeRaw: jest.fn(async () => 1),
    wbsNode: { findMany: jest.fn(async () => CONTEXT.nodes) },
    item: { findMany: jest.fn(async () => CONTEXT.items) },
    boqRevision: {
      findFirst: jest.fn(async (args: { where: { status?: unknown }; select: object }) => {
        if (args.where.status === undefined) {
          return existing.approvedOnly === true ? { id: 'approved' } : null;
        }

        return open === null ? null : { id: REVISION_ID, status: open, lines: [] };
      }),
      findUniqueOrThrow: jest.fn(async () => revision()),
      create: jest.fn(async (_args: unknown) => ({ id: REVISION_ID })),
      updateMany: jest.fn(async (_args: { data: unknown }) => ({ count: 1 })),
    },
    boqLine: {
      createMany: jest.fn(async (args: { data: Record<string, unknown>[] }) => {
        created.push(...args.data);

        return { count: args.data.length };
      }),
    },
  };
  const prisma = {
    ...tx,
    project: {
      findUnique: jest.fn(async () => ({
        id: PROJECT_ID,
        companyId: COMPANY_ID,
        isActive: true,
      })),
    },
    $transaction: jest.fn(async (fn: (client: typeof tx) => Promise<unknown>, _options?: unknown) =>
      fn(tx),
    ),
  };
  const audit = { recordMany: jest.fn(async (_tx: unknown, _events: unknown[]) => undefined) };

  return {
    tx,
    audit,
    service: new BoqImportService(
      prisma as unknown as PrismaService,
      audit as unknown as AuditService,
    ),
  };
}

const MANAGER = () => scopedAccess('PROJECT', { projectId: PROJECT_ID }, ['planning.boq.manage']);
const VIEWER = () => scopedAccess('PROJECT', { projectId: PROJECT_ID }, ['planning.boq.view']);
const TARGET = { projectId: PROJECT_ID };

describe('checkBoqRows', () => {
  it('reddens unknown, inactive and non-leaf WBS codes', () => {
    const checked = checkBoqRows(
      [
        row(2, { wbsCode: 'a.01' }),
        row(3, { wbsCode: '' }),
        row(4, { wbsCode: 'X' }),
        row(5, { wbsCode: 'A.02' }),
        row(6, { wbsCode: 'A' }),
      ],
      CONTEXT,
    );

    expect(codes(checked)).toEqual([
      [],
      ['WBS_REQUIRED'],
      ['WBS_NOT_FOUND'],
      ['WBS_INACTIVE'],
      ['WBS_NOT_LEAF'],
    ]);
  });

  it('reddens unknown, unapproved and inactive items', () => {
    const checked = checkBoqRows(
      [
        row(2, { itemCode: '' }),
        row(3, { itemCode: 'NOPE' }),
        row(4, { itemCode: 'ITM-000003' }),
        row(5, { itemCode: 'ITM-000004' }),
      ],
      CONTEXT,
    );

    expect(codes(checked)).toEqual([
      ['ITEM_REQUIRED'],
      ['ITEM_NOT_FOUND'],
      ['ITEM_NOT_APPROVED'],
      ['ITEM_INACTIVE'],
    ]);
  });

  it('reddens missing, invalid and non-positive numbers', () => {
    const checked = checkBoqRows(
      [
        row(2, { quantity: '' }),
        row(3, { quantity: '1,000', wbsCode: 'B', itemCode: 'ITM-000002' }),
        row(4, { quantity: '0' }),
        row(5, { quantity: '-1' }),
        row(6, { quantity: '1.25' }),
        row(7, { rate: '-5' }),
        row(8, { rate: '1.00001' }),
      ],
      { ...CONTEXT, lines: [] },
    );

    expect(codes(checked).map((list) => list[0])).toEqual([
      'QUANTITY_REQUIRED',
      'QUANTITY_INVALID',
      'QUANTITY_NOT_POSITIVE',
      'QUANTITY_NOT_POSITIVE',
      'QUANTITY_DECIMALS',
      'RATE_INVALID',
      'RATE_INVALID',
    ]);
    expect(checked.every((r) => r.result.status === 'ERROR' && r.record === null)).toBe(true);
  });

  it('warns on a blank rate and saves it as 0', () => {
    const [checked] = checkBoqRows([row(2, { rate: '' })], CONTEXT);

    expect(checked?.result.status).toBe('WARNING');
    expect(checked?.record).toMatchObject({ rate: '0', amount: '0.00' });
  });

  it('reddens a repeated WBS + item, in the file or already in the draft', () => {
    const checked = checkBoqRows(
      [row(2), row(3, { itemCode: 'itm-000001' }), row(4, { wbsCode: 'B' })],
      CONTEXT,
    );

    expect(codes(checked)).toEqual([[], ['DUPLICATE_IN_FILE'], ['ALREADY_IN_DRAFT']]);
    expect(checked[1]?.result.issues[0]?.refRow).toBe(2);
  });

  it('rounds the amount half-up to paisa', () => {
    const [checked] = checkBoqRows([row(2, { quantity: '1.5', rate: '0.0333' })], CONTEXT);

    expect(checked?.record?.amount).toBe('0.05');
  });
});

describe('BoqImportService.preview', () => {
  it('refuses a view-only user before reading the file', async () => {
    const { service } = setup();
    const load = jest.fn(async () => sheet([]));

    await expect(codeOf(service.preview(TARGET, VIEWER(), load))).resolves.toBe('FORBIDDEN');
    expect(load).not.toHaveBeenCalled();
  });

  it('refuses a submitted BoQ, and an approved one without a new revision', async () => {
    const submitted = setup({ open: 'SUBMITTED' });
    const approved = setup({ approvedOnly: true });
    const load = async () => sheet([]);

    await expect(codeOf(submitted.service.preview(TARGET, MANAGER(), load))).resolves.toBe(
      'INVALID_STATUS',
    );
    await expect(codeOf(approved.service.preview(TARGET, MANAGER(), load))).resolves.toBe(
      'INVALID_STATUS',
    );
  });

  it('reports a missing header, no rows and too many rows', async () => {
    const { service } = setup();
    const noQuantity = async (): Promise<SheetData[]> => [
      { name: 'Sheet1', rows: [{ rowNumber: 1, cells: ['WBS Code', 'Item Code'] }] },
    ];
    const many = Array.from({ length: BOQ_IMPORT_MAX_ROWS + 1 }, () => ['A', 'B', '1']);

    await expect(codeOf(service.preview(TARGET, MANAGER(), noQuantity))).resolves.toBe(
      'IMPORT_HEADER_NOT_FOUND',
    );
    await expect(codeOf(service.preview(TARGET, MANAGER(), async () => sheet([])))).resolves.toBe(
      'IMPORT_NO_ROWS',
    );
    await expect(codeOf(service.preview(TARGET, MANAGER(), async () => sheet(many)))).resolves.toBe(
      'IMPORT_TOO_MANY_ROWS',
    );
  });

  it('matches the five headings and returns checked rows with a summary', async () => {
    const { service } = setup();
    const result = await service.preview(TARGET, MANAGER(), async () =>
      sheet([['a.01', 'itm-000001', '2', '10', 'first floor']]),
    );

    expect(result).toMatchObject({ sheetName: 'Sheet1', headerRowNumber: 1 });
    expect(result.rows[0]).toMatchObject({
      wbsCode: 'A.01',
      itemCode: 'ITM-000001',
      unitCode: 'BAG',
      remarks: 'first floor',
      status: 'READY',
    });
    expect(result.summary).toEqual({ total: 1, ready: 1, warning: 0, error: 0 });
  });
});

describe('BoqImportService.commit', () => {
  it('creates revision 0, skips red rows, re-totals and audits in one transaction', async () => {
    const { service, tx, audit } = setup();
    const result = await service.commit(
      { ...TARGET, rows: [row(2), row(3, { itemCode: 'NOPE' })] },
      ACTOR,
      MANAGER(),
    );

    expect(result).toMatchObject({ imported: 1, skipped: 1 });
    expect(tx.boqRevision.create).toHaveBeenCalledTimes(1);
    expect(tx.boqRevision.updateMany.mock.calls[0]?.[0].data).toMatchObject({ subtotal: '20.00' });
    expect(tx.$executeRaw).toHaveBeenCalledTimes(1);
    expect(audit.recordMany).toHaveBeenCalledWith(tx, [
      expect.objectContaining({ action: 'CREATE', entityType: 'BoqRevision' }),
      expect.objectContaining({
        action: 'UPDATE',
        companyId: COMPANY_ID,
        after: expect.objectContaining({ subtotal: '20.00' }),
      }),
    ]);
  });

  it('imports into the existing draft without creating one', async () => {
    const { service, tx } = setup({ open: 'DRAFT' });

    await service.commit({ ...TARGET, rows: [row(2)] }, ACTOR, MANAGER());

    expect(tx.boqRevision.create).not.toHaveBeenCalled();
    expect(tx.boqLine.createMany).toHaveBeenCalledTimes(1);
  });

  it('refuses a BoQ submitted meanwhile', async () => {
    const { service, tx } = setup({ open: 'SUBMITTED' });

    await expect(
      codeOf(service.commit({ ...TARGET, rows: [row(2)] }, ACTOR, MANAGER())),
    ).resolves.toBe('INVALID_STATUS');
    expect(tx.boqLine.createMany).not.toHaveBeenCalled();
  });

  it('writes nothing when every row is red', async () => {
    const { service, tx, audit } = setup();
    const result = await service.commit(
      { ...TARGET, rows: [row(2, { quantity: '' })] },
      ACTOR,
      MANAGER(),
    );

    expect(result).toMatchObject({ imported: 0, skipped: 1 });
    expect(tx.boqRevision.create).not.toHaveBeenCalled();
    expect(audit.recordMany).not.toHaveBeenCalled();
  });
});
