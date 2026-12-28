import { describe, expect, it } from 'vitest';
import { boqRows, leafIdsOf } from './boq-tree';

const nodes = [
  { id: 'a', parentId: null, isActive: true },
  { id: 'a1', parentId: 'a', isActive: true },
  { id: 'a2', parentId: 'a', isActive: false },
  { id: 'b', parentId: null, isActive: true },
  { id: 'b1', parentId: 'b', isActive: false },
];

describe('boq tree', () => {
  it('takes lines only on active elements without an active child', () => {
    expect([...leafIdsOf(nodes)]).toEqual(['a1', 'b']);
  });

  it('keeps an inactive element only while it has an amount', () => {
    expect(boqRows(nodes, new Set(['a2'])).map((node) => node.id)).toEqual(['a', 'a1', 'a2', 'b']);
  });
});
