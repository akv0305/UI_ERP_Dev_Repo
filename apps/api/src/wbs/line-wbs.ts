import type { Prisma } from '@prisma/client';
import { sumDecimals, type BudgetResponse, type WbsLeafOptionsResponse } from '@uie/contracts';
import { codeLabel } from '../auth/auth.mapper';
import type { ApiError } from '../common/errors/api-error';
import { notFound } from '../masters/master-helpers';
import { idFilter } from '../masters/scope';
import { lockTree } from './wbs-nodes.service';
import { inTreeOrder } from './wbs.mapper';

/** WBS element and BoQ budget on indent and purchase order lines (PD-057, W-4, W-6). */

type Client = Pick<
  Prisma.TransactionClient,
  '$executeRaw' | 'boqRevision' | 'wbsNode' | 'indentLine' | 'purchaseOrderLine' | 'site'
>;

export interface LineWbsErrors {
  required: (lineNo: number) => ApiError;
  invalid: (lineNo: number) => ApiError;
}

/** Once a project has an APPROVED BoQ, every saved line needs an element (W-6). */
export async function hasApprovedBoq(client: Client, projectId: string): Promise<boolean> {
  return (await client.boqRevision.count({ where: { projectId, status: 'APPROVED' } })) > 0;
}

/**
 * Line rule of a save, run inside its transaction: an element that is given must be an active leaf
 * of the project, and one is needed on every line when the project has an approved BoQ. The WBS tree
 * lock keeps the element from being deactivated while the line is written.
 */
export async function assertLineWbs(
  client: Client,
  projectId: string,
  lines: readonly { wbsNodeId: string | null }[],
  errors: LineWbsErrors,
): Promise<void> {
  const ids = [...new Set(lines.flatMap((line) => (line.wbsNodeId ? [line.wbsNodeId] : [])))];

  if (ids.length > 0) {
    await lockTree(client, projectId);
  }

  const required = await hasApprovedBoq(client, projectId);
  const nodes =
    ids.length === 0
      ? []
      : await client.wbsNode.findMany({
          where: {
            id: { in: ids },
            projectId,
            isActive: true,
            children: { none: { isActive: true } },
          },
          select: { id: true },
        });
  const leaves = new Set(nodes.map((node) => node.id));

  lines.forEach((line, index) => {
    if (!line.wbsNodeId) {
      if (required) {
        throw errors.required(index + 1);
      }
    } else if (!leaves.has(line.wbsNodeId)) {
      throw errors.invalid(index + 1);
    }
  });
}

/** 404 unless one of the caller's sites (from their document permission) is in the project. */
export async function assertProjectHasSite(
  client: Client,
  projectId: string,
  siteIds: string[] | null,
): Promise<void> {
  if ((await client.site.count({ where: { projectId, id: idFilter(siteIds) } })) === 0) {
    throw notFound('Project');
  }
}

/** Active elements without an active child, in tree order (W-3). */
export async function wbsLeafOptions(
  client: Client,
  projectId: string,
): Promise<WbsLeafOptionsResponse> {
  const [required, nodes] = await Promise.all([
    hasApprovedBoq(client, projectId),
    client.wbsNode.findMany({ where: { projectId } }),
  ]);
  const parents = new Set(nodes.filter((node) => node.isActive).map((node) => node.parentId));

  return {
    required,
    items: inTreeOrder(nodes)
      .filter((node) => node.isActive && !parents.has(node.id))
      .map((node) => ({ id: node.id, label: codeLabel(node.code, node.name) })),
  };
}

/**
 * BoQ, indented and ordered figures per element + item of the given lines. `excludeId` is the indent
 * or purchase order being viewed, so its own lines are not counted twice.
 */
export async function budgetFor(
  client: Client,
  projectId: string,
  lines: readonly { wbsNodeId: string | null; itemId: string }[],
  excludeId?: string,
): Promise<BudgetResponse> {
  const keys = new Map<string, { wbsNodeId: string; itemId: string }>();

  for (const { wbsNodeId, itemId } of lines) {
    if (wbsNodeId) {
      keys.set(`${wbsNodeId}|${itemId}`, { wbsNodeId, itemId });
    }
  }

  if (keys.size === 0) {
    return { hasApprovedBoq: false, items: [] };
  }

  const OR = [...keys.values()];
  const approved = await client.boqRevision.findFirst({
    where: { projectId, status: 'APPROVED' },
    select: {
      lines: {
        where: { OR },
        select: { wbsNodeId: true, itemId: true, quantity: true, amount: true },
      },
    },
  });

  if (approved === null) {
    return { hasApprovedBoq: false, items: [] };
  }

  const other = excludeId === undefined ? {} : { id: { not: excludeId } };
  const [indented, ordered] = await Promise.all([
    client.indentLine.findMany({
      where: { OR, indent: { projectId, status: { not: 'CANCELLED' }, ...other } },
      select: { wbsNodeId: true, itemId: true, requiredQty: true, approvedQty: true },
    }),
    client.purchaseOrderLine.findMany({
      where: { OR, purchaseOrder: { projectId, status: 'APPROVED', ...other } },
      select: { wbsNodeId: true, itemId: true, quantity: true, taxableAmount: true },
    }),
  ]);

  return {
    hasApprovedBoq: true,
    items: OR.map(({ wbsNodeId, itemId }) => {
      const same = (row: { wbsNodeId: string | null; itemId: string }) =>
        row.wbsNodeId === wbsNodeId && row.itemId === itemId;
      const boq = approved.lines.filter(same);
      const orders = ordered.filter(same);

      return {
        wbsNodeId,
        itemId,
        boqQuantity: sumDecimals(
          boq.map((row) => row.quantity.toFixed(3)),
          3,
        ),
        boqAmount: sumDecimals(
          boq.map((row) => row.amount.toFixed(2)),
          2,
        ),
        // The approved quantity replaces the required one once an indent is approved.
        indentedQuantity: sumDecimals(
          indented.filter(same).map((row) => (row.approvedQty ?? row.requiredQty).toFixed(3)),
          3,
        ),
        orderedQuantity: sumDecimals(
          orders.map((row) => row.quantity.toFixed(3)),
          3,
        ),
        orderedAmount: sumDecimals(
          orders.map((row) => row.taxableAmount.toFixed(2)),
          2,
        ),
      };
    }),
  };
}
