'use client';

import { AddBoqLineRequest, type WbsNodeResponse } from '@uie/contracts';
import { Plus, Trash2 } from 'lucide-react';
import Link from 'next/link';
import { Fragment, useMemo, useRef, useState } from 'react';
import { EmptyState, PageHeader } from '@/components/erp';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { terminology } from '@/config/terminology';
import { apiRequest } from '@/lib/api/client';
import * as toast from '@/lib/toast';
import { BoqItemPicker, type BoqItemOption } from '../_components/boq-item-picker';
import { boqErrorMessage, boqNodeText } from '../_components/boq-text';

const t = terminology.boq;
const INITIAL_ROWS = 5;
const headClass = 'px-2 py-2 font-medium';
const SELECT_CLASS =
  'h-(--field-height) w-full rounded-md border border-input bg-surface px-2 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50';

interface EntryRow {
  key: number;
  wbsNodeId: string;
  item: BoqItemOption | null;
  quantity: string;
  rate: string;
  remarks: string;
  error: string | null;
}

function isBlank(row: EntryRow): boolean {
  return (
    row.wbsNodeId === '' &&
    row.item === null &&
    row.quantity.trim() === '' &&
    row.rate.trim() === '' &&
    row.remarks.trim() === ''
  );
}

/** Same checks as the line dialog (boq-line-dialog.tsx); the API checks again. */
function validate(row: EntryRow) {
  if (row.wbsNodeId === '') {
    return { ok: false as const, error: t.entrySelectWbs };
  }

  if (row.item === null) {
    return { ok: false as const, error: terminology.validation.selectItem };
  }

  const checked = AddBoqLineRequest.safeParse({
    wbsNodeId: row.wbsNodeId,
    itemId: row.item.id,
    quantity: row.quantity,
    rate: row.rate,
    remarks: row.remarks,
  });

  if (!checked.success) {
    const field = checked.error.issues[0]?.path[0];

    return {
      ok: false as const,
      error:
        field === 'quantity'
          ? terminology.validation.invalidQuantity
          : field === 'rate'
            ? t.invalidRate
            : terminology.apiErrors.VALIDATION_ERROR,
    };
  }

  const decimals = (row.quantity.trim().split('.')[1] ?? '').replace(/0+$/, '').length;

  if (decimals > row.item.decimalPlaces) {
    return { ok: false as const, error: `${t.tooManyDecimals} ${row.item.decimalPlaces}` };
  }

  return { ok: true as const, body: checked.data };
}

export interface BoqLinesEntryClientProps {
  projectId: string;
  projectLabel: string;
  /** The open (Draft or Rejected) revision. */
  revisionId: string;
  nodes: WbsNodeResponse[];
}

export function BoqLinesEntryClient({
  projectId,
  projectLabel,
  revisionId,
  nodes,
}: BoqLinesEntryClientProps) {
  const nextKey = useRef(INITIAL_ROWS);
  const [rows, setRows] = useState<EntryRow[]>(() =>
    Array.from({ length: INITIAL_ROWS }, (_, index) => emptyRow(index)),
  );
  const [busy, setBusy] = useState(false);

  // BoQ lines go on active elements without active children (W-3).
  const leaves = useMemo(
    () =>
      nodes.filter(
        (node) =>
          node.isActive && !nodes.some((child) => child.parentId === node.id && child.isActive),
      ),
    [nodes],
  );

  function emptyRow(key: number): EntryRow {
    return { key, wbsNodeId: '', item: null, quantity: '', rate: '', remarks: '', error: null };
  }

  function addRow(): void {
    const key = nextKey.current;

    nextKey.current += 1;
    setRows((current) => [...current, emptyRow(key)]);
  }

  function update(key: number, patch: Partial<EntryRow>): void {
    setRows((current) =>
      current.map((row) => (row.key === key ? { ...row, ...patch, error: null } : row)),
    );
  }

  function remove(key: number): void {
    setRows((current) => current.filter((row) => row.key !== key));
  }

  async function saveAll(): Promise<void> {
    const filled = rows.filter((row) => !isBlank(row));

    if (filled.length === 0) {
      toast.error(t.entryNothingToSave);
      return;
    }

    const checked = filled.map((row) => ({ row, result: validate(row) }));
    const errors = new Map<number, string>();

    for (const entry of checked) {
      if (!entry.result.ok) {
        errors.set(entry.row.key, entry.result.error);
      }
    }

    if (errors.size > 0) {
      setRows((current) => current.map((row) => ({ ...row, error: errors.get(row.key) ?? null })));
      toast.error(t.entryFixErrors);
      return;
    }

    setBusy(true);
    const failed = new Map<number, string>();
    let saved = 0;

    // One at a time, in row order: each save changes the revision totals.
    for (const entry of checked) {
      if (!entry.result.ok) {
        continue;
      }

      const result = await apiRequest(
        'POST',
        `/api/boq-revisions/${revisionId}/lines`,
        entry.result.body,
      );

      if (result.ok) {
        saved += 1;
      } else {
        failed.set(entry.row.key, boqErrorMessage(result.code));
      }
    }

    setBusy(false);

    if (failed.size === 0) {
      const key = nextKey.current;

      nextKey.current += 1;
      setRows([emptyRow(key)]);
      toast.success(`${saved} ${t.entrySaved}`);
      return;
    }

    setRows((current) =>
      current
        .filter((row) => failed.has(row.key))
        .map((row) => ({ ...row, error: failed.get(row.key) ?? null })),
    );
    toast.error(`${saved} ${t.entrySaved}; ${failed.size} ${t.entryFailed}`);
  }

  const backHref = `/planning/boq?projectId=${projectId}&view=draft`;

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title={t.entryTitle}
        subtitle={t.entrySubtitle}
        actions={
          <Button asChild variant="outline">
            <Link href={backHref}>{t.entryBack}</Link>
          </Button>
        }
      />
      <p className="text-sm text-muted-foreground">{projectLabel}</p>

      {leaves.length === 0 ? (
        <EmptyState title={t.entryNoLeaves} />
      ) : (
        <>
          <div className="overflow-x-auto rounded-lg border border-border bg-surface">
            <table className="w-full min-w-4xl text-sm">
              <thead>
                <tr className="border-b border-border text-left text-muted-foreground">
                  <th className={headClass}>{t.entryColumnWbs}</th>
                  <th className={headClass}>{t.columnItem}</th>
                  <th className={headClass}>{t.columnQuantity}</th>
                  <th className={headClass}>{t.columnRate}</th>
                  <th className={headClass}>{t.columnRemarks}</th>
                  <th className={headClass}>
                    <span className="sr-only">{t.entryRemoveRow}</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <Fragment key={row.key}>
                    <tr className="border-b border-border align-top">
                      <td className="min-w-64 px-2 py-2">
                        <select
                          aria-label={t.entryColumnWbs}
                          className={SELECT_CLASS}
                          value={row.wbsNodeId}
                          disabled={busy}
                          onChange={(event) => update(row.key, { wbsNodeId: event.target.value })}
                        >
                          <option value="">{t.entrySelectWbs}</option>
                          {leaves.map((node) => (
                            <option key={node.id} value={node.id}>
                              {boqNodeText(node)}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="min-w-72 px-2 py-2">
                        <BoqItemPicker
                          id={`boq-entry-item-${row.key}`}
                          value={row.item?.id ?? ''}
                          selectedLabel={row.item?.label ?? null}
                          onSelect={(option) => update(row.key, { item: option })}
                        />
                      </td>
                      <td className="w-36 px-2 py-2">
                        <Input
                          aria-label={t.columnQuantity}
                          inputMode="decimal"
                          value={row.quantity}
                          disabled={busy}
                          onChange={(event) => update(row.key, { quantity: event.target.value })}
                        />
                        {row.item === null ? null : (
                          <span className="text-xs text-muted-foreground">{row.item.unitCode}</span>
                        )}
                      </td>
                      <td className="w-36 px-2 py-2">
                        <Input
                          aria-label={t.columnRate}
                          inputMode="decimal"
                          value={row.rate}
                          disabled={busy}
                          onChange={(event) => update(row.key, { rate: event.target.value })}
                        />
                      </td>
                      <td className="min-w-48 px-2 py-2">
                        <Input
                          aria-label={t.columnRemarks}
                          maxLength={500}
                          value={row.remarks}
                          disabled={busy}
                          onChange={(event) => update(row.key, { remarks: event.target.value })}
                        />
                      </td>
                      <td className="px-2 py-2">
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          aria-label={t.entryRemoveRow}
                          disabled={busy || rows.length === 1}
                          onClick={() => remove(row.key)}
                        >
                          <Trash2 className="size-4" aria-hidden />
                        </Button>
                      </td>
                    </tr>
                    {row.error === null ? null : (
                      <tr className="border-b border-border">
                        <td colSpan={6} role="alert" className="px-2 pb-2 text-sm text-danger">
                          {row.error}
                        </td>
                      </tr>
                    )}
                  </Fragment>
                ))}
              </tbody>
            </table>
          </div>
          <div className="flex justify-between gap-2">
            <Button type="button" variant="outline" disabled={busy} onClick={addRow}>
              <Plus className="size-4" aria-hidden />
              {t.entryAddRow}
            </Button>
            <Button type="button" disabled={busy} onClick={() => void saveAll()}>
              {t.entrySaveAll}
            </Button>
          </div>
        </>
      )}
    </div>
  );
}
