'use client';

import type { WbsProgressNode } from '@uie/contracts';
import { ChevronDown, ChevronRight } from 'lucide-react';
import { Fragment, useState } from 'react';
import { Button } from '@/components/ui/button';
import { terminology } from '@/config/terminology';
import { formatINR, formatQty } from '@/lib/format';
import { visibleRows } from '@/lib/wbs-tree';

const t = terminology.wbsProgress;
const NOT_AVAILABLE = '—';
const NUMBER_CELL = 'whitespace-nowrap px-3 py-2 text-right tabular-nums';

const COLUMNS = [
  t.columnElement,
  t.columnUnit,
  t.columnBoqQty,
  t.columnBoqAmount,
  t.columnIndentedQty,
  t.columnOrderedQty,
  t.columnOrderedAmount,
  t.columnBalanceQty,
  t.columnBalanceAmount,
  t.columnOrderedPercent,
  t.columnReceived,
  t.columnIssued,
];

function amountClass(value: string): string {
  return value.startsWith('-') ? `${NUMBER_CELL} text-danger` : NUMBER_CELL;
}

function percent(value: string | null): string {
  return value === null ? NOT_AVAILABLE : `${value}%`;
}

export function WbsProgressTable({ nodes }: { nodes: WbsProgressNode[] }) {
  const [collapsed, setCollapsed] = useState<ReadonlySet<string>>(new Set());
  const parents = new Set(nodes.map((node) => node.parentId));
  const expandable = nodes.filter((node) => parents.has(node.id) || node.items.length > 0);

  function toggle(id: string): void {
    const next = new Set(collapsed);

    if (!next.delete(id)) {
      next.add(id);
    }

    setCollapsed(next);
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-2">
        <Button type="button" variant="outline" size="sm" onClick={() => setCollapsed(new Set())}>
          {terminology.wbs.expandAll}
        </Button>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => setCollapsed(new Set(expandable.map((node) => node.id)))}
        >
          {terminology.wbs.collapseAll}
        </Button>
        <p className="text-sm text-muted-foreground">{t.storesNote}</p>
      </div>
      <div className="overflow-x-auto rounded-md border border-border bg-surface">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border text-left text-muted-foreground">
              {COLUMNS.map((column) => (
                <th key={column} className="px-3 py-2 font-medium">
                  {column}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {visibleRows(nodes, collapsed).map((node) => {
              const isClosed = collapsed.has(node.id);
              const canToggle = parents.has(node.id) || node.items.length > 0;

              return (
                <Fragment key={node.id}>
                  <tr className="border-b border-border font-medium">
                    <td className="min-w-72 px-3 py-2">
                      <div
                        className="flex items-center gap-1"
                        style={{ paddingLeft: `${(node.level - 1) * 1.25}rem` }}
                      >
                        {canToggle ? (
                          <button
                            type="button"
                            className="rounded p-0.5 focus-visible:ring-2 focus-visible:ring-ring"
                            aria-label={
                              isClosed ? terminology.wbs.expand : terminology.wbs.collapse
                            }
                            aria-expanded={!isClosed}
                            onClick={() => toggle(node.id)}
                          >
                            {isClosed ? (
                              <ChevronRight className="size-4" aria-hidden />
                            ) : (
                              <ChevronDown className="size-4" aria-hidden />
                            )}
                          </button>
                        ) : (
                          <span className="inline-block size-5" />
                        )}
                        <span>
                          {node.code} {node.name}
                          {node.isActive ? null : ` (${t.inactive})`}
                        </span>
                      </div>
                    </td>
                    <td className="px-3 py-2" />
                    <td className={NUMBER_CELL} />
                    <td className={NUMBER_CELL}>{formatINR(node.boqAmount)}</td>
                    <td className={NUMBER_CELL} />
                    <td className={NUMBER_CELL} />
                    <td className={NUMBER_CELL}>{formatINR(node.orderedAmount)}</td>
                    <td className={NUMBER_CELL} />
                    <td className={amountClass(node.balanceAmount)}>
                      {formatINR(node.balanceAmount)}
                    </td>
                    <td className={NUMBER_CELL}>{percent(node.orderedPercent)}</td>
                    <td className={NUMBER_CELL}>{NOT_AVAILABLE}</td>
                    <td className={NUMBER_CELL}>{NOT_AVAILABLE}</td>
                  </tr>
                  {isClosed
                    ? null
                    : node.items.map((item) => (
                        <tr key={item.itemId} className="border-b border-border">
                          <td className="px-3 py-2">
                            <div style={{ paddingLeft: `${node.level * 1.25 + 0.25}rem` }}>
                              {item.itemCode} {item.description}
                            </div>
                          </td>
                          <td className="px-3 py-2">{item.unitCode}</td>
                          <td className={NUMBER_CELL}>{formatQty(item.boqQuantity, 3)}</td>
                          <td className={NUMBER_CELL}>{formatINR(item.boqAmount)}</td>
                          <td className={NUMBER_CELL}>{formatQty(item.indentedQuantity, 3)}</td>
                          <td className={NUMBER_CELL}>{formatQty(item.orderedQuantity, 3)}</td>
                          <td className={NUMBER_CELL}>{formatINR(item.orderedAmount)}</td>
                          <td className={amountClass(item.balanceQuantity)}>
                            {formatQty(item.balanceQuantity, 3)}
                          </td>
                          <td className={amountClass(item.balanceAmount)}>
                            {formatINR(item.balanceAmount)}
                          </td>
                          <td className={NUMBER_CELL}>{percent(item.orderedPercent)}</td>
                          <td className={NUMBER_CELL}>{NOT_AVAILABLE}</td>
                          <td className={NUMBER_CELL}>{NOT_AVAILABLE}</td>
                        </tr>
                      ))}
                </Fragment>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
