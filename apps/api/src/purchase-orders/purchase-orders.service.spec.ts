import { jest } from '@jest/globals';
import { CreatePurchaseOrderRequest } from '@uie/contracts';
import type { AuditService } from '../audit/audit.service';
import { codeOf, globalAccess } from '../masters/test-harness';
import type { PrismaService } from '../prisma/prisma.service';
import type { PurchaseOrderApprovalsService } from '../purchase-order-approvals/purchase-order-approvals.service';
import { PurchaseOrdersService } from './purchase-orders.service';

const ACTOR = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const COMPANY_ID = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const PROJECT_ID = '11111111-1111-4111-8111-111111111111';
const SITE_ID = '22222222-2222-4222-8222-222222222222';
const ITEM_ID = '44444444-4444-4444-8444-444444444444';
const VENDOR_ID = '55555555-5555-4555-8555-555555555555';
const COMPARISON_ID = '66666666-6666-4666-8666-666666666666';
const COMPARISON_LINE_ID = '77777777-7777-4777-8777-777777777777';
const INDENT_NODE = '33333333-3333-4333-8333-333333333333';
const OTHER_NODE = '88888888-8888-4888-8888-888888888888';

const decimal = { toFixed: () => '0.00' };
const date = new Date('2026-01-01T00:00:00Z');
const scope = { id: PROJECT_ID, code: 'TDV', name: 'Test' };

/** Enough of a saved purchase order for the audit snapshot and the response. */
const saved = {
  id: 'po',
  companyId: COMPANY_ID,
  projectId: PROJECT_ID,
  siteId: SITE_ID,
  status: 'DRAFT',
  number: null,
  company: { id: COMPANY_ID, code: 'C', legalName: 'Company' },
  project: scope,
  site: scope,
  store: null,
  comparison: null,
  vendor: { id: VENDOR_ID, code: 'V', legalName: 'Vendor' },
  vendorGst: null,
  vendorContact: null,
  billingGst: { gstin: 'GSTIN' },
  poDate: date,
  vendorQuoteDate: null,
  deliveryDate: null,
  createdAt: date,
  updatedAt: date,
  submittedAt: null,
  cancelledAt: null,
  approvedAt: null,
  approvalCycle: 0,
  subtotal: decimal,
  chargesAmount: decimal,
  cgstTotal: decimal,
  sgstTotal: decimal,
  igstTotal: decimal,
  taxTotal: decimal,
  grandTotal: decimal,
  _count: { lines: 1 },
  lines: [],
  charges: [],
  terms: [],
  approvalSteps: [],
};

function setup() {
  const tx = {
    $executeRaw: jest.fn(async () => 1),
    boqRevision: { count: jest.fn(async () => 1) },
    wbsNode: { findMany: jest.fn(async () => []) },
    purchaseOrder: { create: jest.fn(async (_args: unknown) => saved) },
  };
  const prisma = {
    comparison: {
      findUnique: jest.fn(async () => ({
        id: COMPARISON_ID,
        status: 'FINALISED',
        comparisonDate: date,
        companyId: COMPANY_ID,
        projectId: PROJECT_ID,
        siteId: SITE_ID,
        lines: [
          {
            id: COMPARISON_LINE_ID,
            selectedVendorId: VENDOR_ID,
            enquiryLine: { itemId: ITEM_ID, indentLine: { wbsNodeId: INDENT_NODE } },
          },
        ],
      })),
    },
    site: {
      findUnique: jest.fn(async () => ({
        id: SITE_ID,
        isActive: true,
        projectId: PROJECT_ID,
        project: { companyId: COMPANY_ID, isActive: true },
      })),
    },
    vendor: {
      findUnique: jest.fn(async () => ({
        id: VENDOR_ID,
        code: 'V',
        status: 'APPROVED',
        isActive: true,
        gstRegistrations: [],
        contacts: [],
      })),
    },
    project: {
      findUnique: jest.fn(async () => ({
        code: 'TDV',
        billingGst: { id: 'gst', stateId: 's36', isActive: true },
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
    purchaseOrder: { count: jest.fn(async () => 0) },
    $transaction: jest.fn(async (work: (client: typeof tx) => Promise<unknown>) => work(tx)),
  };
  const audit = { record: jest.fn(async () => undefined) };
  const service = new PurchaseOrdersService(
    prisma as unknown as PrismaService,
    audit as unknown as AuditService,
    {} as unknown as PurchaseOrderApprovalsService,
  );

  return { tx, service };
}

const header = { poDate: '2026-01-01', subject: 'Cement', charges: [], terms: [] };
const line = { itemId: ITEM_ID, quantity: '2', rate: '10', gstRate: '18' };

function savedLines(tx: ReturnType<typeof setup>['tx']) {
  return (tx.purchaseOrder.create.mock.calls[0]?.[0] as { data: { lines: { create: unknown[] } } })
    .data.lines.create;
}

describe('PurchaseOrdersService.create and the WBS element (W-6)', () => {
  it('copies the element of the indent line onto a comparison PO, ignoring the request', async () => {
    const { tx, service } = setup();
    const request = CreatePurchaseOrderRequest.parse({
      ...header,
      source: 'COMPARISON',
      comparisonId: COMPARISON_ID,
      vendorId: VENDOR_ID,
      lines: [{ ...line, comparisonLineId: COMPARISON_LINE_ID, wbsNodeId: OTHER_NODE }],
    });

    await service.create(request, ACTOR, globalAccess());

    expect(savedLines(tx)).toEqual([expect.objectContaining({ wbsNodeId: INDENT_NODE })]);
    // Inherited, so the choosing rule does not apply to it.
    expect(tx.boqRevision.count).not.toHaveBeenCalled();
  });

  it('requires an element on a direct PO once the BoQ is approved', async () => {
    const { tx, service } = setup();
    const request = CreatePurchaseOrderRequest.parse({
      ...header,
      source: 'DIRECT',
      projectId: PROJECT_ID,
      siteId: SITE_ID,
      vendorId: VENDOR_ID,
      lines: [line],
    });

    await expect(codeOf(service.create(request, ACTOR, globalAccess()))).resolves.toBe(
      'WBS_REQUIRED',
    );
    expect(tx.purchaseOrder.create).not.toHaveBeenCalled();
  });
});
