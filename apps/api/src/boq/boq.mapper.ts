import type { Prisma, WbsNode } from '@prisma/client';
import type { BoqLineResponse, BoqNodeSummary, BoqRevisionResponse } from '@uie/contracts';
import { inTreeOrder } from '../wbs/wbs.mapper';
import { rollUp } from './boq-math';

export const boqRevisionInclude = {
  project: { select: { id: true, code: true, companyId: true, isActive: true } },
  submittedBy: { select: { id: true, displayName: true } },
  lines: {
    include: {
      wbsNode: { select: { code: true } },
      item: {
        select: {
          id: true,
          code: true,
          description: true,
          size: true,
          unit: { select: { code: true, decimalPlaces: true } },
        },
      },
    },
  },
} satisfies Prisma.BoqRevisionInclude;

export type BoqRevisionWithDetails = Prisma.BoqRevisionGetPayload<{
  include: typeof boqRevisionInclude;
}>;

type BoqLineWithDetails = BoqRevisionWithDetails['lines'][number];

/** Level 1 first, ending with the element itself. */
function pathOf(nodeId: string, byId: ReadonlyMap<string, WbsNode>): BoqNodeSummary[] {
  const path: BoqNodeSummary[] = [];
  let node = byId.get(nodeId);

  while (node !== undefined) {
    path.unshift({ id: node.id, code: node.code, name: node.name });
    node = node.parentId === null ? undefined : byId.get(node.parentId);
  }

  return path;
}

function toLineResponse(
  line: BoqLineWithDetails,
  byId: ReadonlyMap<string, WbsNode>,
): BoqLineResponse {
  return {
    id: line.id,
    wbsNodeId: line.wbsNodeId,
    wbsPath: pathOf(line.wbsNodeId, byId),
    item: {
      id: line.item.id,
      code: line.item.code,
      description: line.item.description,
      size: line.item.size,
      unitCode: line.item.unit.code,
      decimalPlaces: line.item.unit.decimalPlaces,
    },
    quantity: line.quantity.toFixed(3),
    rate: line.rate.toFixed(4),
    amount: line.amount.toFixed(2),
    remarks: line.remarks,
  };
}

/** `nodes` = every WBS element of the project. Lines follow the tree, then the item code. */
export function toBoqRevisionResponse(
  revision: BoqRevisionWithDetails,
  nodes: readonly WbsNode[],
): BoqRevisionResponse {
  const ordered = inTreeOrder(nodes);
  const byId = new Map(ordered.map((node) => [node.id, node]));
  const position = new Map(ordered.map((node, index) => [node.id, index]));
  const lines = [...revision.lines]
    .sort(
      (a, b) =>
        (position.get(a.wbsNodeId) ?? 0) - (position.get(b.wbsNodeId) ?? 0) ||
        a.item.code.localeCompare(b.item.code),
    )
    .map((line) => toLineResponse(line, byId));

  return {
    id: revision.id,
    projectId: revision.projectId,
    revisionNo: revision.revisionNo,
    status: revision.status,
    subtotal: revision.subtotal.toFixed(2),
    remarks: revision.remarks,
    submittedAt: revision.submittedAt?.toISOString() ?? null,
    submittedBy: revision.submittedBy,
    approvedAt: revision.approvedAt?.toISOString() ?? null,
    createdAt: revision.createdAt.toISOString(),
    updatedAt: revision.updatedAt.toISOString(),
    lines,
    nodeTotals: rollUp(ordered, lines),
  };
}

/** `name` gives the Audit Log a readable label. */
export function toBoqAuditSnapshot(revision: BoqRevisionWithDetails): Record<string, unknown> {
  return {
    name: `BoQ ${revision.project.code} R${revision.revisionNo}`,
    revisionNo: revision.revisionNo,
    status: revision.status,
    subtotal: revision.subtotal.toFixed(2),
    remarks: revision.remarks,
    approvalCycle: revision.approvalCycle,
    lineCount: revision.lines.length,
  };
}

export function toBoqLineAuditSnapshot(line: BoqLineWithDetails): Record<string, unknown> {
  return {
    wbsCode: line.wbsNode.code,
    itemCode: line.item.code,
    quantity: line.quantity.toFixed(3),
    rate: line.rate.toFixed(4),
    amount: line.amount.toFixed(2),
    remarks: line.remarks,
  };
}
