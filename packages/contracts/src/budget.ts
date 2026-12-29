import { z } from 'zod';

/** WBS element and BoQ budget information on purchase documents (PD-057, W-4, W-6). */

export const WbsNodeSummary = z.object({ id: z.uuid(), code: z.string(), name: z.string() });

export type WbsNodeSummary = z.infer<typeof WbsNodeSummary>;

/**
 * Figures of one WBS element + item. BoQ = the latest approved revision. Indented = lines of
 * indents that are not cancelled; ordered = lines of approved purchase orders (amount before GST,
 * after discount). The document being viewed or edited is left out of both.
 */
export const BudgetFigures = z.object({
  wbsNodeId: z.uuid(),
  itemId: z.uuid(),
  boqQuantity: z.string(),
  boqAmount: z.string(),
  indentedQuantity: z.string(),
  orderedQuantity: z.string(),
  orderedAmount: z.string(),
});

export type BudgetFigures = z.infer<typeof BudgetFigures>;

/** A saved line: the figures and what is left after this document. */
export const BudgetLine = BudgetFigures.extend({
  balanceQuantity: z.string(),
  /** Purchase orders only. */
  balanceAmount: z.string().nullable(),
  overBudget: z.boolean(),
});

export type BudgetLine = z.infer<typeof BudgetLine>;

export const BudgetRequest = z.object({
  projectId: z.uuid(),
  /** The indent or PO being viewed or edited. */
  excludeId: z.uuid().optional(),
  lines: z
    .array(z.object({ wbsNodeId: z.uuid(), itemId: z.uuid() }))
    .min(1)
    .max(200),
});

export type BudgetRequest = z.infer<typeof BudgetRequest>;

export const BudgetResponse = z.object({
  /** False without an approved BoQ: there is no budget to compare with and `items` is empty. */
  hasApprovedBoq: z.boolean(),
  items: z.array(BudgetFigures),
});

export type BudgetResponse = z.infer<typeof BudgetResponse>;

/** The WBS leaf picker of one project. */
export const WbsLeafOptionsResponse = z.object({
  /** True = every line needs an element (W-6). */
  required: z.boolean(),
  items: z.array(z.object({ id: z.uuid(), label: z.string() })),
});

export type WbsLeafOptionsResponse = z.infer<typeof WbsLeafOptionsResponse>;

export const WbsLeafOptionsQuery = z.object({ projectId: z.uuid() });

export type WbsLeafOptionsQuery = z.infer<typeof WbsLeafOptionsQuery>;

/** Decimal string -> integer at `places` decimals (extra decimals are not expected). */
function scaled(value: string, places: number): bigint {
  const text = value.trim();
  const negative = text.startsWith('-');
  const [whole = '0', fraction = ''] = (negative ? text.slice(1) : text).split('.');
  const result = BigInt(`${whole || '0'}${fraction.padEnd(places, '0').slice(0, places)}`);

  return negative ? -result : result;
}

function fixed(value: bigint, places: number): string {
  const sign = value < 0n ? '-' : '';
  const digits = (value < 0n ? -value : value).toString().padStart(places + 1, '0');

  return `${sign}${digits.slice(0, -places)}.${digits.slice(-places)}`;
}

/** Sum of decimal strings, kept as a string with `places` decimals. */
export function sumDecimals(values: readonly string[], places: number): string {
  return fixed(
    values.reduce((total, value) => total + scaled(value, places), 0n),
    places,
  );
}

export interface BudgetStatus {
  /** BoQ quantity less what is already indented (or ordered) and less this line. */
  balanceQuantity: string;
  /** Purchase orders only: BoQ amount less ordered amount and this line. */
  balanceAmount: string | null;
  overBudget: boolean;
}

export interface DocumentLine {
  wbsNodeId: string | null;
  itemId: string;
  quantity: string;
  /** Before GST, after discount; null on an indent. */
  amount: string | null;
}

/**
 * Budget of one line of a document. Every line of the document on the same element and item counts,
 * because a comparison PO can repeat an item. Null without figures for the line.
 */
export function budgetLineOf(
  budgets: readonly BudgetFigures[],
  lines: readonly DocumentLine[],
  line: { wbsNodeId: string | null; itemId: string },
): BudgetLine | null {
  const figures = budgets.find(
    (entry) => entry.wbsNodeId === line.wbsNodeId && entry.itemId === line.itemId,
  );

  if (figures === undefined) {
    return null;
  }

  const same = lines.filter(
    (row) => row.wbsNodeId === line.wbsNodeId && row.itemId === line.itemId,
  );
  const isOrder = same.some((row) => row.amount !== null);

  return {
    ...figures,
    ...budgetStatusOf(
      figures,
      sumDecimals(
        same.map((row) => row.quantity),
        3,
      ),
      isOrder
        ? sumDecimals(
            same.map((row) => row.amount ?? '0'),
            2,
          )
        : null,
    ),
  };
}

/**
 * Warning only, never a block (W-4 b). An indent is measured by quantity against the indented
 * total; a purchase order by quantity and amount against the ordered totals. An item that is not in
 * the approved BoQ has a budget of 0. `amount` null = indent line.
 */
export function budgetStatusOf(
  figures: Omit<BudgetFigures, 'wbsNodeId' | 'itemId'>,
  quantity: string,
  amount: string | null,
): BudgetStatus {
  const used = amount === null ? figures.indentedQuantity : figures.orderedQuantity;
  const balanceQuantity = scaled(figures.boqQuantity, 3) - scaled(used, 3) - scaled(quantity, 3);
  const balanceAmount =
    amount === null
      ? null
      : scaled(figures.boqAmount, 2) - scaled(figures.orderedAmount, 2) - scaled(amount, 2);

  return {
    balanceQuantity: fixed(balanceQuantity, 3),
    balanceAmount: balanceAmount === null ? null : fixed(balanceAmount, 2),
    overBudget: balanceQuantity < 0n || (balanceAmount !== null && balanceAmount < 0n),
  };
}
