import { describe, expect, it } from 'vitest';
import { parentIdsOf, visibleRows } from './wbs-tree';

const rows = [
  { id: 'a', parentId: null },
  { id: 'a1', parentId: 'a' },
  { id: 'a11', parentId: 'a1' },
  { id: 'b', parentId: null },
];

const ids = (list: { id: string }[]) => list.map((row) => row.id);

describe('wbs tree', () => {
  it('knows which elements have children', () => {
    expect([...parentIdsOf(rows)]).toEqual(['a', 'a1']);
  });

  it('shows everything when nothing is closed', () => {
    expect(ids(visibleRows(rows, new Set()))).toEqual(['a', 'a1', 'a11', 'b']);
  });

  it('hides the whole subtree of a closed element', () => {
    expect(ids(visibleRows(rows, new Set(['a'])))).toEqual(['a', 'b']);
    expect(ids(visibleRows(rows, new Set(['a1'])))).toEqual(['a', 'a1', 'b']);
  });
});
