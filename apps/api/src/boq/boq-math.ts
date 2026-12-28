import type { BoqNodeTotal } from '@uie/contracts';
import { formatScaled, toScaled } from '../quotations/quotation-math';

/** DECIMAL(18,2) holds values below 10^16 rupees, i.e. below 10^18 paise. */
export const MAX_PAISE = 1_000_000_000_000_000_000n;

/** quantity x rate in paise, half-up (PD-006). Inputs are pattern-checked strings. */
export function amountPaise(quantity: string, rate: string): bigint {
  // Scales: quantity 10^3 x rate 10^4 = 10^7; paise = 10^2.
  return (toScaled(quantity, 3) * toScaled(rate, 4) + 50_000n) / 100_000n;
}

/** Sum of already rounded line amounts ("12.50"), in paise. */
export function sumPaise(amounts: readonly string[]): bigint {
  return amounts.reduce((total, amount) => total + toScaled(amount, 2), 0n);
}

export function money(paise: bigint): string {
  return formatScaled(paise, 2);
}

interface TreeNode {
  id: string;
  parentId: string | null;
  code: string;
  name: string;
  level: number;
}

/**
 * Totals per WBS element: its own lines, and its lines plus everything below it. `nodes` in tree
 * order; elements with no line anywhere in their branch are left out.
 */
export function rollUp(
  nodes: readonly TreeNode[],
  lines: readonly { wbsNodeId: string; amount: string }[],
): BoqNodeTotal[] {
  const byId = new Map(nodes.map((node) => [node.id, node]));
  const own = new Map<string, bigint>();
  const branch = new Map<string, bigint>();

  for (const line of lines) {
    const paise = toScaled(line.amount, 2);

    own.set(line.wbsNodeId, (own.get(line.wbsNodeId) ?? 0n) + paise);

    let node = byId.get(line.wbsNodeId);

    while (node !== undefined) {
      branch.set(node.id, (branch.get(node.id) ?? 0n) + paise);
      node = node.parentId === null ? undefined : byId.get(node.parentId);
    }
  }

  return nodes.flatMap((node) => {
    const amount = branch.get(node.id);

    return amount === undefined
      ? []
      : [
          {
            wbsNodeId: node.id,
            parentId: node.parentId,
            code: node.code,
            name: node.name,
            level: node.level,
            ownAmount: money(own.get(node.id) ?? 0n),
            amount: money(amount),
          },
        ];
  });
}
