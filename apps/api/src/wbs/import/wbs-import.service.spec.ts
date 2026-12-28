import { jest } from '@jest/globals';
import { WBS_IMPORT_MAX_ROWS, WbsImportCheckRequest, type WbsImportRowInput } from '@uie/contracts';
import type { AuditService } from '../../audit/audit.service';
import type { SheetData } from '../../items/import/import-sheet';
import { codeOf, globalAccess, scopedAccess } from '../../masters/test-harness';
import type { PrismaService } from '../../prisma/prisma.service';
import { WbsNodesService } from '../wbs-nodes.service';
import { checkWbsRows, summariseWbsRows } from './wbs-import-matching';
import { WbsImportService } from './wbs-import.service';

const COMPANY_ID = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const PROJECT_ID = '11111111-1111-4111-8111-111111111111';
const TEMPLATE_ID = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';
const ACTOR = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';

const HEADER = [
  'ERP WBS Code',
  'Parent WBS Code',
  'WBS Level',
  'Element Name / Execution Description',
  'Account Head / Ledger Group',
  'Cost Type Category',
  'Indian Statutory / Schedule Classification',
];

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

function row(
  rowNumber: number,
  code: string,
  parentCode = '',
  overrides: Partial<WbsImportRowInput> = {},
): WbsImportRowInput {
  return {
    rowNumber,
    code,
    parentCode,
    levelText: '',
    name: `Element ${code}`,
    accountHead: '',
    costType: '',
    classification: '',
    ...overrides,
  };
}

interface Existing {
  nodes?: number;
  projectActive?: boolean;
}

function setup(existing: Existing = {}) {
  const tx = {
    $executeRaw: jest.fn(async () => 1),
    wbsNode: {
      count: jest.fn(async (_args: unknown) => existing.nodes ?? 0),
      createMany: jest.fn(async (_args: { data: unknown[] }) => ({ count: 0 })),
    },
  };
  const prisma = {
    ...tx,
    project: {
      findUnique: jest.fn(async () => ({
        id: PROJECT_ID,
        companyId: COMPANY_ID,
        isActive: existing.projectActive ?? true,
      })),
    },
    wbsTemplate: { findUnique: jest.fn(async () => ({ id: TEMPLATE_ID, isActive: true })) },
    $transaction: jest.fn(async (fn: (client: typeof tx) => Promise<unknown>, _options?: unknown) =>
      fn(tx),
    ),
  };
  const audit = { recordMany: jest.fn(async (_tx: unknown, _events: unknown[]) => undefined) };
  const nodes = new WbsNodesService(
    prisma as unknown as PrismaService,
    audit as unknown as AuditService,
  );

  return {
    prisma,
    tx,
    audit,
    service: new WbsImportService(
      prisma as unknown as PrismaService,
      audit as unknown as AuditService,
      nodes,
    ),
  };
}

const MANAGER = () => scopedAccess('PROJECT', { projectId: PROJECT_ID }, ['planning.wbs.manage']);
const VIEWER = () => scopedAccess('PROJECT', { projectId: PROJECT_ID }, ['planning.wbs.view']);
const TARGET = { projectId: PROJECT_ID };

function createdRows(tx: ReturnType<typeof setup>['tx']): Record<string, unknown>[] {
  return (tx.wbsNode.createMany.mock.calls[0]?.[0].data ?? []) as Record<string, unknown>[];
}

const codes = (issues: readonly { code: string }[] | undefined) =>
  (issues ?? []).map((issue) => issue.code);

describe('WBS import request', () => {
  it('needs exactly one of templateId and projectId', () => {
    const rows = [row(2, 'A')];

    expect(WbsImportCheckRequest.safeParse({ rows }).success).toBe(false);
    expect(
      WbsImportCheckRequest.safeParse({ ...TARGET, templateId: TEMPLATE_ID, rows }).success,
    ).toBe(false);
    expect(WbsImportCheckRequest.safeParse({ ...TARGET, rows }).success).toBe(true);
  });
});

describe('checkWbsRows', () => {
  it('derives levels, even when a child stands above its parent', () => {
    const checked = checkWbsRows([row(2, 'a.01', 'A'), row(3, 'A', 'None', { levelText: '1' })]);

    expect(checked.map((r) => [r.code, r.level, r.status])).toEqual([
      ['A.01', 2, 'READY'],
      ['A', 1, 'READY'],
    ]);
  });

  it('reddens a missing parent and its whole subtree', () => {
    const checked = checkWbsRows([
      row(2, 'UIE-2026'),
      row(3, 'UIE.02', 'UIE'),
      row(4, 'UIE.02.01', 'UIE.02'),
      row(5, 'UIE.02.01.01', 'UIE.02.01'),
      row(6, 'UIE.01', 'UIE-2026'),
    ]);

    expect(checked.map((r) => r.status)).toEqual(['READY', 'ERROR', 'ERROR', 'ERROR', 'READY']);
    expect(codes(checked[1]?.issues)).toEqual(['PARENT_NOT_FOUND']);
    expect(codes(checked[2]?.issues)).toEqual(['PARENT_HAS_ERRORS']);
    expect(checked[3]?.issues).toEqual([
      expect.objectContaining({ code: 'PARENT_HAS_ERRORS', refRow: 4 }),
    ]);
    expect(summariseWbsRows(checked).unmatchedParents).toEqual([{ text: 'UIE', rows: 1 }]);
  });

  it('reddens missing, invalid, long and repeated codes (ignoring case)', () => {
    const checked = checkWbsRows([
      row(2, ''),
      row(3, 'A B'),
      row(4, 'X'.repeat(41)),
      row(5, 'A'),
      row(6, 'a'),
    ]);

    expect(checked.map((r) => codes(r.issues))).toEqual([
      ['CODE_REQUIRED'],
      ['CODE_INVALID'],
      ['CODE_TOO_LONG'],
      [],
      ['DUPLICATE_IN_FILE'],
    ]);
  });

  it('reddens a wrong level and a fifth level', () => {
    const checked = checkWbsRows([
      row(2, 'A', '', { levelText: '2' }),
      row(3, 'B'),
      row(4, 'B1', 'B'),
      row(5, 'B2', 'B1'),
      row(6, 'B3', 'B2'),
      row(7, 'B4', 'B3'),
    ]);

    expect(codes(checked[0]?.issues)).toEqual(['LEVEL_MISMATCH']);
    expect(checked[4]?.status).toBe('READY');
    expect(codes(checked[5]?.issues)).toEqual(['MAX_LEVEL']);
  });

  it("reddens rows that are each other's parent, and the rows below them", () => {
    const checked = checkWbsRows([row(2, 'A', 'B'), row(3, 'B', 'A'), row(4, 'C', 'A')]);

    expect(checked.every((r) => r.status === 'ERROR' && r.level === null)).toBe(true);
    expect(codes(checked[0]?.issues)).toContain('PARENT_CYCLE');
    expect(codes(checked[2]?.issues)).toEqual(['PARENT_HAS_ERRORS']);
  });

  it('needs a name, strips the leading "- " and limits every text to 200', () => {
    const long = 'x'.repeat(201);
    const checked = checkWbsRows([
      row(2, 'A', '', { name: '  - Tunnel works  ' }),
      row(3, 'B', '', { name: '- ' }),
      row(4, 'C', '', { name: long, accountHead: long, costType: long, classification: long }),
    ]);

    expect(checked[0]?.name).toBe('Tunnel works');
    expect(codes(checked[1]?.issues)).toEqual(['NAME_REQUIRED']);
    expect(codes(checked[2]?.issues)).toEqual([
      'NAME_TOO_LONG',
      'ACCOUNT_HEAD_TOO_LONG',
      'COST_TYPE_TOO_LONG',
      'CLASSIFICATION_TOO_LONG',
    ]);
  });
});

describe('WbsImportService.preview', () => {
  it('refuses a view-only user before reading the file', async () => {
    const { service } = setup();
    const load = jest.fn(async () => sheet([]));

    await expect(codeOf(service.preview(TARGET, VIEWER(), load))).resolves.toBe('FORBIDDEN');
    expect(load).not.toHaveBeenCalled();
  });

  it('refuses a template target to project permissions', async () => {
    const { service } = setup();
    const load = async () => sheet([]);

    await expect(
      codeOf(service.preview({ templateId: TEMPLATE_ID }, MANAGER(), load)),
    ).resolves.toBe('FORBIDDEN');
  });

  it('refuses a target that has elements, or is inactive', async () => {
    const full = setup({ nodes: 1 });
    const inactive = setup({ projectActive: false });
    const load = async () => sheet([]);

    await expect(codeOf(full.service.preview(TARGET, MANAGER(), load))).resolves.toBe(
      'WBS_NOT_EMPTY',
    );
    await expect(codeOf(inactive.service.preview(TARGET, MANAGER(), load))).resolves.toBe(
      'PARENT_INACTIVE',
    );
  });

  it('reports a missing header, no rows and too many rows', async () => {
    const { service } = setup();
    const noParentColumn = async (): Promise<SheetData[]> => [
      {
        name: 'Sheet1',
        rows: [{ rowNumber: 1, cells: ['ERP WBS Code', 'Element Name / Execution Description'] }],
      },
    ];
    const many = Array.from({ length: WBS_IMPORT_MAX_ROWS + 1 }, (_, i) => [`A${i}`, '', '', 'n']);

    await expect(codeOf(service.preview(TARGET, MANAGER(), noParentColumn))).resolves.toBe(
      'IMPORT_HEADER_NOT_FOUND',
    );
    await expect(codeOf(service.preview(TARGET, MANAGER(), async () => sheet([])))).resolves.toBe(
      'IMPORT_NO_ROWS',
    );
    await expect(codeOf(service.preview(TARGET, MANAGER(), async () => sheet(many)))).resolves.toBe(
      'IMPORT_TOO_MANY_ROWS',
    );
  });

  it('matches the seven headings and returns checked rows with a summary', async () => {
    const { service } = setup();
    const result = await service.preview(TARGET, MANAGER(), async () =>
      sheet([['a', 'None', '1', 'Works', 'Materials', 'Direct', 'Schedule III']]),
    );

    expect(result).toMatchObject({ sheetName: 'Sheet1', headerRowNumber: 1 });
    expect(result.rows[0]).toMatchObject({
      code: 'A',
      level: 1,
      name: 'Works',
      accountHead: 'Materials',
      costType: 'Direct',
      classification: 'Schedule III',
      status: 'READY',
    });
    expect(result.summary).toEqual({ total: 1, ready: 1, warning: 0, error: 0 });
  });
});

describe('WbsImportService.commit', () => {
  it('inserts parents first, keeps file order in sortOrder and skips red rows', async () => {
    const { service, tx, audit, prisma } = setup();
    const result = await service.commit(
      {
        ...TARGET,
        rows: [row(2, 'A.01', 'a'), row(3, 'A'), row(4, 'B', 'MISSING'), row(5, 'B.01', 'B')],
      },
      ACTOR,
      MANAGER(),
    );
    const [first, second] = createdRows(tx);

    expect(result).toMatchObject({ imported: 2, skipped: 2 });
    expect(result.rows.map((r) => r.code)).toEqual(['A.01', 'A', null, null]);
    expect(first).toMatchObject({ code: 'A', parentId: null, level: 1, sortOrder: 1 });
    expect(second).toMatchObject({
      code: 'A.01',
      parentId: first?.id,
      level: 2,
      sortOrder: 0,
      projectId: PROJECT_ID,
      templateId: null,
    });
    expect(prisma.$transaction).toHaveBeenCalledTimes(1);
    expect(tx.$executeRaw).toHaveBeenCalledTimes(1);
    expect(audit.recordMany).toHaveBeenCalledWith(
      tx,
      expect.arrayContaining([
        expect.objectContaining({ action: 'CREATE', entityType: 'WbsNode', companyId: COMPANY_ID }),
      ]),
    );
  });

  it('imports into a template', async () => {
    const { service, tx } = setup();

    await service.commit({ templateId: TEMPLATE_ID, rows: [row(2, 'A')] }, ACTOR, globalAccess());

    expect(createdRows(tx)[0]).toMatchObject({ templateId: TEMPLATE_ID, projectId: null });
  });

  it('refuses when an element was added meanwhile', async () => {
    const { service, tx } = setup();
    tx.wbsNode.count.mockResolvedValueOnce(0).mockResolvedValueOnce(1);

    await expect(
      codeOf(service.commit({ ...TARGET, rows: [row(2, 'A')] }, ACTOR, MANAGER())),
    ).resolves.toBe('WBS_NOT_EMPTY');
    expect(tx.wbsNode.createMany).not.toHaveBeenCalled();
  });

  it('writes nothing when every row is red', async () => {
    const { service, tx, audit } = setup();
    const result = await service.commit({ ...TARGET, rows: [row(2, '')] }, ACTOR, MANAGER());

    expect(result).toMatchObject({ imported: 0, skipped: 1 });
    expect(tx.wbsNode.createMany).not.toHaveBeenCalled();
    expect(audit.recordMany).not.toHaveBeenCalled();
  });
});
