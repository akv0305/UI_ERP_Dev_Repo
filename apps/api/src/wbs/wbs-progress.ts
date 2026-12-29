import { budgetStatusOf, sumDecimals, type WbsProgressAmounts } from '@uie/contracts';

/** One BoQ, indent or order line; the figures it does not carry are '0'. */
export interface ProgressRow {
  wbsNodeId: string;
  itemId: string;
  boqQuantity: string;
  boqAmount: string;
  indentedQuantity: string;
  orderedQuantity: string;
  orderedAmount: string;
}

/** Sums the rows. Balance is BoQ less ordered (budgetStatusOf with nothing added). */
export function progressFigures(rows: readonly ProgressRow[]) {
  const sum = (key: Exclude<keyof ProgressRow, 'wbsNodeId' | 'itemId'>, places: number) =>
    sumDecimals(
      rows.map((row) => row[key]),
      places,
    );
  const figures = {
    boqQuantity: sum('boqQuantity', 3),
    boqAmount: sum('boqAmount', 2),
    indentedQuantity: sum('indentedQuantity', 3),
    orderedQuantity: sum('orderedQuantity', 3),
    orderedAmount: sum('orderedAmount', 2),
  };
  const status = budgetStatusOf(figures, '0', '0');

  return {
    ...figures,
    balanceQuantity: status.balanceQuantity,
    balanceAmount: status.balanceAmount ?? '0.00',
  };
}

/** Percentage with 2 decimals, half-up. Both values must have the same number of decimals. */
export function percentOf(part: string, whole: string): string | null {
  const total = BigInt(whole.replace('.', ''));

  if (total <= 0n) {
    return null;
  }

  const hundredths = (BigInt(part.replace('.', '')) * 20000n + total) / (total * 2n);
  const digits = hundredths.toString().padStart(3, '0');

  return `${digits.slice(0, -2)}.${digits.slice(-2)}`;
}

export function progressAmounts(rows: readonly ProgressRow[]): WbsProgressAmounts {
  const { boqAmount, orderedAmount, balanceAmount } = progressFigures(rows);

  return {
    boqAmount,
    orderedAmount,
    balanceAmount,
    orderedPercent: percentOf(orderedAmount, boqAmount),
  };
}
