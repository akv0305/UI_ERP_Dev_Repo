import type { BudgetLine } from '@uie/contracts';
import { terminology } from '@/config/terminology';
import { formatINR, formatQty } from '@/lib/format';

const t = terminology.lineWbs;

function figuresText(budget: BudgetLine, decimalPlaces: number, showAmounts: boolean): string {
  const quantity = (value: string) => formatQty(value, decimalPlaces);
  const part = (label: string, qty: string, amount: string | null) =>
    amount === null || !showAmounts ? `${label} ${qty}` : `${label} ${qty} (${formatINR(amount)})`;

  return [
    part(t.boqQuantity, quantity(budget.boqQuantity), budget.boqAmount),
    `${t.indented} ${quantity(budget.indentedQuantity)}`,
    part(t.ordered, quantity(budget.orderedQuantity), budget.orderedAmount),
    part(t.balance, quantity(budget.balanceQuantity), budget.balanceAmount),
  ].join(t.separator);
}

/** BoQ figures under a line, styled like the PO's qty-difference hint (OQ-69). Never blocks (W-4). */
export function BudgetNote({
  budget,
  decimalPlaces,
  showAmounts,
}: {
  budget: BudgetLine;
  decimalPlaces: number;
  /** Purchase orders compare amounts as well as quantities. */
  showAmounts: boolean;
}) {
  return (
    <>
      <p className="mt-1 text-xs text-muted-foreground">
        {figuresText(budget, decimalPlaces, showAmounts)}
      </p>
      {budget.overBudget ? (
        <p className="mt-1 text-xs text-status-returned">{t.overBudget}</p>
      ) : null}
    </>
  );
}
