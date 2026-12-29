import { Injectable } from '@nestjs/common';
import type { WbsProgressResponse } from '@uie/contracts';
import type { AccessContext } from '../access/access-context';
import { PrismaService } from '../prisma/prisma.service';
import { WbsNodesService } from './wbs-nodes.service';
import { percentOf, progressAmounts, progressFigures, type ProgressRow } from './wbs-progress';
import { inTreeOrder } from './wbs.mapper';

const NONE = {
  boqQuantity: '0',
  boqAmount: '0',
  indentedQuantity: '0',
  orderedQuantity: '0',
  orderedAmount: '0',
};

/** Read only. Indented and ordered are defined as in the budget check (line-wbs.ts, budgetFor). */
@Injectable()
export class WbsProgressService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly nodes: WbsNodesService,
  ) {}

  async progress(projectId: string, access: AccessContext): Promise<WbsProgressResponse> {
    await this.nodes.requireOwner({ projectId }, access, 'view');

    const [nodes, approved, indented, ordered] = await Promise.all([
      this.prisma.wbsNode.findMany({ where: { projectId } }),
      this.prisma.boqRevision.findFirst({
        where: { projectId, status: 'APPROVED' },
        select: {
          lines: { select: { wbsNodeId: true, itemId: true, quantity: true, amount: true } },
        },
      }),
      this.prisma.indentLine.findMany({
        where: { wbsNodeId: { not: null }, indent: { projectId, status: { not: 'CANCELLED' } } },
        select: { wbsNodeId: true, itemId: true, requiredQty: true, approvedQty: true },
      }),
      this.prisma.purchaseOrderLine.findMany({
        where: { wbsNodeId: { not: null }, purchaseOrder: { projectId, status: 'APPROVED' } },
        select: { wbsNodeId: true, itemId: true, quantity: true, taxableAmount: true },
      }),
    ]);

    const rows: ProgressRow[] = [
      ...(approved?.lines ?? []).map((line) => ({
        ...NONE,
        wbsNodeId: line.wbsNodeId,
        itemId: line.itemId,
        boqQuantity: line.quantity.toFixed(3),
        boqAmount: line.amount.toFixed(2),
      })),
      // The approved quantity replaces the required one once an indent is approved.
      ...indented.map((line) => ({
        ...NONE,
        wbsNodeId: line.wbsNodeId as string,
        itemId: line.itemId,
        indentedQuantity: (line.approvedQty ?? line.requiredQty).toFixed(3),
      })),
      ...ordered.map((line) => ({
        ...NONE,
        wbsNodeId: line.wbsNodeId as string,
        itemId: line.itemId,
        orderedQuantity: line.quantity.toFixed(3),
        orderedAmount: line.taxableAmount.toFixed(2),
      })),
    ];

    const items = await this.prisma.item.findMany({
      where: { id: { in: [...new Set(rows.map((row) => row.itemId))] } },
      select: { id: true, code: true, description: true, unit: { select: { code: true } } },
      orderBy: { code: 'asc' },
    });

    const ordering = inTreeOrder(nodes);
    const below = new Map<string, ProgressRow[]>();

    // Children come after their parent in tree order, so walking backwards rolls up from the leaves.
    for (const node of [...ordering].reverse()) {
      const all = [
        ...(below.get(node.id) ?? []),
        ...rows.filter((row) => row.wbsNodeId === node.id),
      ];
      below.set(node.id, all);

      if (node.parentId !== null) {
        below.set(node.parentId, [...(below.get(node.parentId) ?? []), ...all]);
      }
    }

    return {
      hasApprovedBoq: approved !== null,
      nodes: ordering.map((node) => ({
        id: node.id,
        parentId: node.parentId,
        code: node.code,
        name: node.name,
        level: node.level,
        isActive: node.isActive,
        ...progressAmounts(below.get(node.id) ?? []),
        items: items.flatMap((item) => {
          const own = rows.filter((row) => row.wbsNodeId === node.id && row.itemId === item.id);

          if (own.length === 0) {
            return [];
          }

          const figures = progressFigures(own);

          return [
            {
              ...figures,
              itemId: item.id,
              itemCode: item.code,
              description: item.description,
              unitCode: item.unit.code,
              orderedPercent: percentOf(figures.orderedQuantity, figures.boqQuantity),
            },
          ];
        }),
      })),
    };
  }
}
