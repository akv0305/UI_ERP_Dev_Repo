/** The parts of a tree element the expand / collapse rules need. */
export interface TreeRow {
  id: string;
  parentId: string | null;
}

/** Ids that have at least one child. */
export function parentIdsOf(rows: readonly TreeRow[]): Set<string> {
  return new Set(rows.flatMap((row) => (row.parentId === null ? [] : [row.parentId])));
}

/**
 * Rows to show when the elements in `collapsed` are closed: everything below a closed element is
 * hidden. The rows must be in tree order (a parent before its children), as the API sends them.
 */
export function visibleRows<T extends TreeRow>(
  rows: readonly T[],
  collapsed: ReadonlySet<string>,
): T[] {
  const hidden = new Set<string>();

  return rows.filter((row) => {
    const isHidden =
      row.parentId !== null && (collapsed.has(row.parentId) || hidden.has(row.parentId));

    if (isHidden) {
      hidden.add(row.id);
    }

    return !isHidden;
  });
}
