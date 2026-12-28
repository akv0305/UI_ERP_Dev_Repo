import type { WbsNode, WbsTemplate } from '@prisma/client';
import type { WbsNodeResponse, WbsTemplateResponse } from '@uie/contracts';

export function toWbsTemplateResponse(
  template: WbsTemplate,
  canManage: boolean,
): WbsTemplateResponse {
  return {
    id: template.id,
    code: template.code,
    name: template.name,
    isActive: template.isActive,
    createdAt: template.createdAt.toISOString(),
    updatedAt: template.updatedAt.toISOString(),
    canManage,
  };
}

export function toWbsTemplateAuditSnapshot(template: WbsTemplate): Record<string, unknown> {
  return {
    code: template.code,
    name: template.name,
    isActive: template.isActive,
  };
}

export function toWbsNodeResponse(node: WbsNode): WbsNodeResponse {
  return {
    id: node.id,
    parentId: node.parentId,
    code: node.code,
    name: node.name,
    level: node.level,
    accountHead: node.accountHead,
    costType: node.costType,
    classification: node.classification,
    sortOrder: node.sortOrder,
    isActive: node.isActive,
    createdAt: node.createdAt.toISOString(),
    updatedAt: node.updatedAt.toISOString(),
  };
}

export function toWbsNodeAuditSnapshot(
  node: Omit<WbsNode, 'id' | 'createdAt' | 'updatedAt' | 'createdById' | 'updatedById'>,
): Record<string, unknown> {
  return {
    templateId: node.templateId,
    projectId: node.projectId,
    parentId: node.parentId,
    code: node.code,
    name: node.name,
    level: node.level,
    accountHead: node.accountHead,
    costType: node.costType,
    classification: node.classification,
    sortOrder: node.sortOrder,
    isActive: node.isActive,
  };
}

function bySortOrderThenCode(a: WbsNode, b: WbsNode): number {
  return a.sortOrder - b.sortOrder || a.code.localeCompare(b.code, 'en', { numeric: true });
}

/** Depth first: each node is followed by its children; siblings by sortOrder, then code. */
export function inTreeOrder(nodes: readonly WbsNode[]): WbsNode[] {
  const childrenOf = new Map<string | null, WbsNode[]>();

  for (const node of nodes) {
    childrenOf.set(node.parentId, [...(childrenOf.get(node.parentId) ?? []), node]);
  }

  const walk = (parentId: string | null): WbsNode[] =>
    [...(childrenOf.get(parentId) ?? [])]
      .sort(bySortOrderThenCode)
      .flatMap((node) => [node, ...walk(node.id)]);

  return walk(null);
}
