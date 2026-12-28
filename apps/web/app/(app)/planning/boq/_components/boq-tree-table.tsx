'use client';

import type { BoqLineResponse, BoqRevisionResponse, WbsNodeResponse } from '@uie/contracts';
import { ChevronDown, ChevronRight } from 'lucide-react';
import { Fragment, useMemo, useState } from 'react';
import { ConfirmDialog, EmptyState } from '@/components/erp';
import { Button } from '@/components/ui/button';
import { terminology } from '@/config/terminology';
import { apiRequest } from '@/lib/api/client';
import { boqRows, leafIdsOf } from '@/lib/boq-tree';
import { formatINR, formatQty } from '@/lib/format';
import * as toast from '@/lib/toast';
import { parentIdsOf, visibleRows } from '@/lib/wbs-tree';
import { rateText } from '@/app/(app)/purchase/quotations/_components/quotation-text';
import { BoqLineDialog } from './boq-line-dialog';
import { boqErrorMessage, boqItemText } from './boq-text';

const t = terminology.boq;

type DialogState = null | { node: WbsNodeResponse; line?: BoqLineResponse };

export interface BoqTreeTableProps {
  nodes: WbsNodeResponse[];
  revision: BoqRevisionResponse;
  /** Lines can be added, changed and removed. */
  editable: boolean;
  onChanged: () => void;
}

/** WBS tree with roll-up totals; an element with lines (or a leaf) opens to its BoQ lines. */
export function BoqTreeTable({ nodes, revision, editable, onChanged }: BoqTreeTableProps) {
  const [collapsed, setCollapsed] = useState<ReadonlySet<string>>(new Set());
  const [open, setOpen] = useState<ReadonlySet<string>>(new Set());
  const [dialog, setDialog] = useState<DialogState>(null);
  const [removing, setRemoving] = useState<BoqLineResponse | null>(null);

  const totals = useMemo(
    () => new Map(revision.nodeTotals.map((total) => [total.wbsNodeId, total.amount])),
    [revision],
  );
  const linesOf = useMemo(() => {
    const map = new Map<string, BoqLineResponse[]>();

    for (const line of revision.lines) {
      map.set(line.wbsNodeId, [...(map.get(line.wbsNodeId) ?? []), line]);
    }

    return map;
  }, [revision]);
  const listed = useMemo(() => boqRows(nodes, new Set(totals.keys())), [nodes, totals]);
  const leaves = useMemo(() => leafIdsOf(nodes), [nodes]);
  const parents = useMemo(() => parentIdsOf(listed), [listed]);
  const rows = visibleRows(listed, collapsed);
  const opensLines = (id: string) => leaves.has(id) || linesOf.has(id);

  function toggle(current: ReadonlySet<string>, id: string): Set<string> {
    const next = new Set(current);

    if (!next.delete(id)) {
      next.add(id);
    }

    return next;
  }

  async function remove(line: BoqLineResponse): Promise<void> {
    setRemoving(null);

    const result = await apiRequest(
      'POST',
      `/api/boq-revisions/${revision.id}/lines/${line.id}/remove`,
    );

    if (result.ok) {
      toast.success(t.lineRemoved);
      onChanged();
    } else {
      toast.error(boqErrorMessage(result.code));
    }
  }

  if (listed.length === 0) {
    return <EmptyState title={t.noWbs} />;
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <Button
          type="button"
          variant="outline"
          onClick={() => {
            setCollapsed(new Set());
            setOpen(new Set(listed.filter((node) => opensLines(node.id)).map((node) => node.id)));
          }}
        >
          {terminology.wbs.expandAll}
        </Button>
        <Button
          type="button"
          variant="outline"
          onClick={() => {
            setCollapsed(parents);
            setOpen(new Set());
          }}
        >
          {terminology.wbs.collapseAll}
        </Button>
      </div>

      <div className="overflow-auto rounded-md border border-border">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border text-left text-muted-foreground">
              <th className="px-3 py-2 font-medium">{terminology.wbs.columnCode}</th>
              <th className="px-3 py-2 font-medium">{terminology.wbs.columnName}</th>
              <th className="px-3 py-2 text-right font-medium">{t.columnLines}</th>
              <th className="px-3 py-2 text-right font-medium">{t.columnAmount}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((node) => {
              const lines = linesOf.get(node.id) ?? [];
              const isParent = parents.has(node.id);
              const showsLines = opensLines(node.id) && open.has(node.id);
              // A parent that still has its own lines (an inactive child below) has two toggles.
              const hasOwnToggle = isParent && opensLines(node.id);

              return (
                <Fragment key={node.id}>
                  <tr className="border-b border-border align-top">
                    <td className="whitespace-nowrap px-3 py-2">
                      <div
                        className="flex items-center gap-1"
                        style={{ paddingLeft: `${(node.level - 1) * 1.25}rem` }}
                      >
                        {isParent || opensLines(node.id) ? (
                          <button
                            type="button"
                            className="rounded-sm p-0.5 hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                            aria-expanded={isParent ? !collapsed.has(node.id) : showsLines}
                            aria-label={`${(isParent ? !collapsed.has(node.id) : showsLines) ? terminology.wbs.collapse : terminology.wbs.expand} ${node.code}`}
                            onClick={() =>
                              isParent
                                ? setCollapsed((current) => toggle(current, node.id))
                                : setOpen((current) => toggle(current, node.id))
                            }
                          >
                            {(isParent ? !collapsed.has(node.id) : showsLines) ? (
                              <ChevronDown className="size-4" aria-hidden />
                            ) : (
                              <ChevronRight className="size-4" aria-hidden />
                            )}
                          </button>
                        ) : (
                          <span className="inline-block size-5" />
                        )}
                        <span className="font-medium text-foreground">{node.code}</span>
                      </div>
                    </td>
                    <td className="min-w-64 px-3 py-2">{node.name}</td>
                    <td className="px-3 py-2 text-right">
                      {hasOwnToggle ? (
                        <button
                          type="button"
                          className="underline underline-offset-4"
                          aria-expanded={showsLines}
                          onClick={() => setOpen((current) => toggle(current, node.id))}
                        >
                          {lines.length}
                        </button>
                      ) : lines.length > 0 ? (
                        lines.length
                      ) : null}
                    </td>
                    <td className="px-3 py-2 text-right font-medium">
                      {formatINR(totals.get(node.id) ?? '0.00')}
                    </td>
                  </tr>
                  {showsLines ? (
                    <tr className="border-b border-border bg-background">
                      <td colSpan={4} className="px-3 py-2">
                        {lines.length === 0 ? (
                          <p className="text-muted-foreground">{t.noLines}</p>
                        ) : (
                          <div className="overflow-x-auto">
                            <table className="w-full min-w-4xl text-sm">
                              <thead>
                                <tr className="border-b border-border text-left text-muted-foreground">
                                  <th className="px-2 py-1 font-medium">{t.columnItem}</th>
                                  <th className="w-16 px-2 py-1 font-medium">{t.columnUnit}</th>
                                  <th className="w-28 px-2 py-1 text-right font-medium">
                                    {t.columnQuantity}
                                  </th>
                                  <th className="w-28 px-2 py-1 text-right font-medium">
                                    {t.columnRate}
                                  </th>
                                  <th className="w-32 px-2 py-1 text-right font-medium">
                                    {t.columnAmount}
                                  </th>
                                  <th className="px-2 py-1 font-medium">{t.columnRemarks}</th>
                                  {editable ? <th className="px-2 py-1" /> : null}
                                </tr>
                              </thead>
                              <tbody>
                                {lines.map((line) => (
                                  <tr key={line.id} className="border-b border-border align-top">
                                    <td className="px-2 py-2">{boqItemText(line.item)}</td>
                                    <td className="px-2 py-2">{line.item.unitCode}</td>
                                    <td className="px-2 py-2 text-right">
                                      {formatQty(line.quantity, line.item.decimalPlaces)}
                                    </td>
                                    <td className="px-2 py-2 text-right">{rateText(line.rate)}</td>
                                    <td className="px-2 py-2 text-right">
                                      {formatINR(line.amount)}
                                    </td>
                                    <td className="px-2 py-2">
                                      {line.remarks ?? terminology.labels.notSet}
                                    </td>
                                    {editable ? (
                                      <td className="px-2 py-2">
                                        <div className="flex justify-end gap-2">
                                          {leaves.has(node.id) ? (
                                            <Button
                                              type="button"
                                              variant="outline"
                                              size="sm"
                                              onClick={() => setDialog({ node, line })}
                                            >
                                              {terminology.actions.edit}
                                            </Button>
                                          ) : null}
                                          <Button
                                            type="button"
                                            variant="outline"
                                            size="sm"
                                            onClick={() => setRemoving(line)}
                                          >
                                            {t.removeLine}
                                          </Button>
                                        </div>
                                      </td>
                                    ) : null}
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        )}
                        {editable && leaves.has(node.id) ? (
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            className="mt-2"
                            onClick={() => setDialog({ node })}
                          >
                            {t.addLine}
                          </Button>
                        ) : null}
                      </td>
                    </tr>
                  ) : null}
                </Fragment>
              );
            })}
          </tbody>
        </table>
      </div>

      {dialog === null ? null : (
        <BoqLineDialog
          revisionId={revision.id}
          node={dialog.node}
          line={dialog.line}
          onClose={() => setDialog(null)}
          onSaved={onChanged}
        />
      )}
      {removing === null ? null : (
        <ConfirmDialog
          open
          onOpenChange={(value) => (value ? undefined : setRemoving(null))}
          title={t.removeLineTitle}
          description={boqItemText(removing.item)}
          confirmLabel={t.removeLine}
          tone="danger"
          onConfirm={() => void remove(removing)}
        />
      )}
    </div>
  );
}
