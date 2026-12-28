import { jest } from '@jest/globals';
import { AuditService } from '../audit/audit.service';
import { codeOf, globalAccess, scopedAccess, TransactionRecorder } from '../masters/test-harness';
import type { PrismaService } from '../prisma/prisma.service';
import { WbsTemplatesService } from './wbs-templates.service';

const ACTOR = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const TEMPLATE_ID = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';
const COMPANY_ID = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';

function templateRow(overrides: Record<string, unknown> = {}) {
  return {
    id: TEMPLATE_ID,
    code: 'WBT-0003',
    name: 'Tunnel works',
    isActive: true,
    createdAt: new Date('2026-01-01T00:00:00Z'),
    updatedAt: new Date('2026-01-01T00:00:00Z'),
    createdById: ACTOR,
    updatedById: ACTOR,
    ...overrides,
  };
}

function setup(lastNumber: number | null = 2) {
  const recorder = new TransactionRecorder();
  const tx = {
    $executeRaw: jest.fn(async () => 0),
    $queryRaw: jest.fn(async () => [{ last: lastNumber }]),
    wbsTemplate: {
      create: recorder.write('wbsTemplate.create', () => templateRow()),
      update: recorder.write('wbsTemplate.update', () => templateRow()),
    },
    auditEvent: { create: recorder.write('auditEvent.create') },
  };
  const prisma = {
    wbsTemplate: { findUnique: jest.fn(), findMany: jest.fn(), count: jest.fn() },
    $transaction: jest.fn(recorder.run(tx)),
  };

  const service = new WbsTemplatesService(prisma as unknown as PrismaService, new AuditService());

  return { prisma, tx, recorder, service };
}

function createdData(tx: ReturnType<typeof setup>['tx']): Record<string, unknown> {
  return (tx.wbsTemplate.create.mock.calls[0] as [{ data: Record<string, unknown> }])[0].data;
}

describe('WbsTemplatesService.create', () => {
  it('gives the next code after the last saved one', async () => {
    const { tx, service } = setup(2);

    await service.create({ name: 'Tunnel works' }, ACTOR, globalAccess());

    expect(createdData(tx)).toMatchObject({ code: 'WBT-0003', name: 'Tunnel works' });
  });

  it('starts at WBT-0001 and writes the audit row in the same transaction', async () => {
    const { prisma, tx, recorder, service } = setup(null);

    await service.create({ name: 'Tunnel works' }, ACTOR, globalAccess());

    expect(createdData(tx)).toMatchObject({ code: 'WBT-0001' });
    expect(prisma.$transaction).toHaveBeenCalledTimes(1);
    expect(recorder.tables()).toEqual(['wbsTemplate.create', 'auditEvent.create']);
    expect(recorder.audit()).toEqual([
      expect.objectContaining({ action: 'CREATE', entityType: 'WbsTemplate' }),
    ]);
  });

  it('refuses manage from a company-scoped assignment (GLOBAL only)', async () => {
    const { tx, service } = setup();
    const access = scopedAccess('COMPANY', { companyId: COMPANY_ID }, [
      'planning.wbsTemplates.manage',
    ]);

    await expect(codeOf(service.create({ name: 'X' }, ACTOR, access))).resolves.toBe('FORBIDDEN');
    expect(tx.$executeRaw).not.toHaveBeenCalled();
  });

  it('lets view from any scope read a template, without manage', async () => {
    const { prisma, service } = setup();
    prisma.wbsTemplate.findUnique.mockResolvedValue(templateRow());
    const access = scopedAccess('COMPANY', { companyId: COMPANY_ID }, [
      'planning.wbsTemplates.view',
    ]);

    await expect(service.get(TEMPLATE_ID, access)).resolves.toMatchObject({ canManage: false });
  });
});

describe('WbsTemplatesService.update, deactivate and reactivate', () => {
  it('renames and audits UPDATE; the code is never written', async () => {
    const { prisma, tx, recorder, service } = setup();
    prisma.wbsTemplate.findUnique.mockResolvedValue(templateRow());

    await service.update(TEMPLATE_ID, { name: 'Road works' }, ACTOR, globalAccess());

    const data = (tx.wbsTemplate.update.mock.calls[0] as [{ data: Record<string, unknown> }])[0]
      .data;

    expect(data).not.toHaveProperty('code');
    expect(recorder.audit()).toEqual([expect.objectContaining({ action: 'UPDATE' })]);
  });

  it('writes nothing when the name is unchanged', async () => {
    const { prisma, recorder, service } = setup();
    prisma.wbsTemplate.findUnique.mockResolvedValue(templateRow());

    await service.update(TEMPLATE_ID, { name: 'Tunnel works' }, ACTOR, globalAccess());

    expect(recorder.committed).toEqual([]);
  });

  it('records DEACTIVATE and REACTIVATE', async () => {
    const { prisma, tx, recorder, service } = setup();
    prisma.wbsTemplate.findUnique.mockResolvedValue(templateRow());
    tx.wbsTemplate.update.mockImplementation(async () => templateRow({ isActive: false }));

    await service.deactivate(TEMPLATE_ID, ACTOR, globalAccess());

    expect(recorder.audit()).toEqual([expect.objectContaining({ action: 'DEACTIVATE' })]);

    prisma.wbsTemplate.findUnique.mockResolvedValue(templateRow({ isActive: false }));
    tx.wbsTemplate.update.mockImplementation(async () => templateRow());

    await service.reactivate(TEMPLATE_ID, ACTOR, globalAccess());

    expect(recorder.audit()).toEqual([
      expect.anything(),
      expect.objectContaining({ action: 'REACTIVATE' }),
    ]);
  });

  it('answers NOT_FOUND for an unknown template', async () => {
    const { prisma, service } = setup();
    prisma.wbsTemplate.findUnique.mockResolvedValue(null);

    await expect(codeOf(service.deactivate(TEMPLATE_ID, ACTOR, globalAccess()))).resolves.toBe(
      'NOT_FOUND',
    );
  });
});
