import { terminology } from '@/config/terminology';

/** Kept apart from the picker so server pages can use it. */
export function wbsText(node: { code: string; name: string } | null): string {
  return node === null ? terminology.labels.notSet : `${node.code}  ${node.name}`;
}
