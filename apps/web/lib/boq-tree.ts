/** The parts of a WBS element the BoQ tree rules need. */
export interface BoqTreeNode {
  id: string;
  parentId: string | null;
  isActive: boolean;
}

/** Elements to list: the active ones, plus inactive ones that still carry an amount. */
export function boqRows<T extends BoqTreeNode>(
  nodes: readonly T[],
  withAmount: ReadonlySet<string>,
): T[] {
  return nodes.filter((node) => node.isActive || withAmount.has(node.id));
}

/** Elements that take BoQ lines: active, without an active child (W-3). */
export function leafIdsOf(nodes: readonly BoqTreeNode[]): Set<string> {
  const active = nodes.filter((node) => node.isActive);
  const parents = new Set(active.map((node) => node.parentId));

  return new Set(active.filter((node) => !parents.has(node.id)).map((node) => node.id));
}
