'use client';

import {
  WBS_IMPORT_MAX_FILE_BYTES,
  WbsImportPreviewResponse,
  type WbsImportCheckResponse,
  type WbsImportCommitResponse,
  type WbsImportIssue,
  type WbsImportRowInput,
  type WbsImportRowResult,
} from '@uie/contracts';
import { useRouter } from 'next/navigation';
import { useMemo, useState } from 'react';
import { ConfirmDialog, PageHeader } from '@/components/erp';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { terminology } from '@/config/terminology';
import { apiRequest, type ApiCallResult } from '@/lib/api/client';
import * as toast from '@/lib/toast';
import { cn } from '@/lib/utils';
import { wbsErrorMessage } from './wbs-text';

const t = terminology.wbsImport;
const PAGE_SIZE = 100;
const SELECT_CLASS =
  'h-(--field-height) w-full min-w-32 rounded-md border border-input bg-surface px-2 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50';

type View = 'all' | WbsImportRowResult['status'];

const VIEWS: { value: View; label: string }[] = [
  { value: 'all', label: t.viewAll },
  { value: 'ERROR', label: t.viewError },
  { value: 'WARNING', label: t.viewWarning },
  { value: 'READY', label: t.viewReady },
];

type EditableField = Exclude<keyof WbsImportRowInput, 'rowNumber'>;

/** The seven file columns, in file order. */
const COLUMNS: { field: EditableField; label: string; width: string }[] = [
  { field: 'code', label: t.columnCode, width: 'min-w-48' },
  { field: 'parentCode', label: t.columnParent, width: 'min-w-48' },
  { field: 'levelText', label: t.columnLevel, width: 'min-w-16' },
  { field: 'name', label: t.columnName, width: 'min-w-64' },
  { field: 'accountHead', label: t.columnAccountHead, width: 'min-w-40' },
  { field: 'costType', label: t.columnCostType, width: 'min-w-40' },
  { field: 'classification', label: t.columnClassification, width: 'min-w-40' },
];

type Stage =
  | { kind: 'upload' }
  | { kind: 'grid'; sheetName: string; headerRowNumber: number }
  | { kind: 'done'; result: WbsImportCommitResponse };

type Busy = 'reading' | 'checking' | 'importing' | null;

/** Exactly one of the two is set. */
export type WbsImportTarget = { templateId: string } | { projectId: string };

/** Only the editable fields go back to the API (status, level and issues are recalculated there). */
function toInput(row: WbsImportRowResult): WbsImportRowInput {
  return {
    rowNumber: row.rowNumber,
    code: row.code,
    parentCode: row.parentCode,
    levelText: row.levelText,
    name: row.name,
    accountHead: row.accountHead,
    costType: row.costType,
    classification: row.classification,
  };
}

function issueText(issue: WbsImportIssue): string {
  return [
    t.issues[issue.code],
    issue.refCode,
    issue.refRow === null ? null : `${t.rowPrefix} ${issue.refRow}`,
    issue.refText,
  ]
    .filter((part): part is string => part !== null && part !== '')
    .join(' ');
}

function rowClass(status: WbsImportRowResult['status']): string {
  if (status === 'ERROR') {
    return 'bg-danger/10';
  }

  return status === 'WARNING' ? 'bg-warning/10' : '';
}

function unmatchedLabel(entry: { text: string; rows: number }): string {
  return `${entry.text} (${entry.rows} ${t.rowsSuffix})`;
}

/** Check and import send the whole grid as JSON, which has a size limit on the API. */
function failureMessage(status: number, code: string | undefined): string {
  return status === 413 ? t.requestTooLarge : wbsErrorMessage(code);
}

/** The upload is multipart, so it does not go through apiRequest (JSON only). */
async function uploadPreview(
  file: File,
  target: WbsImportTarget,
): Promise<ApiCallResult<WbsImportPreviewResponse>> {
  const form = new FormData();

  for (const [key, value] of Object.entries(target)) {
    form.append(key, value as string);
  }

  form.append('file', file);

  try {
    const response = await fetch('/api/wbs/import/preview', { method: 'POST', body: form });
    const payload: unknown = await response.json().catch(() => null);

    if (response.ok) {
      const parsed = WbsImportPreviewResponse.safeParse(payload);

      return parsed.success
        ? { ok: true, data: parsed.data }
        : { ok: false, status: response.status, code: undefined };
    }

    const code = (payload as { error?: { code?: string } } | null)?.error?.code;

    return { ok: false, status: response.status, code };
  } catch {
    return { ok: false, status: 0, code: undefined };
  }
}

export interface WbsImportClientProps {
  target: WbsImportTarget;
  /** The template or project the rows go into. */
  targetLabel: string;
  /** Page that shows the target's tree. */
  backHref: string;
}

export function WbsImportClient({ target, targetLabel, backHref }: WbsImportClientProps) {
  const router = useRouter();
  const [stage, setStage] = useState<Stage>({ kind: 'upload' });
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState<Busy>(null);
  const [check, setCheck] = useState<WbsImportCheckResponse | null>(null);
  const [rows, setRows] = useState<WbsImportRowResult[]>([]);
  const [dirty, setDirty] = useState(false);
  const [view, setView] = useState<View>('all');
  const [page, setPage] = useState(0);
  const [confirmOpen, setConfirmOpen] = useState(false);

  const visible = useMemo(
    () => (view === 'all' ? rows : rows.filter((row) => row.status === view)),
    [rows, view],
  );
  const pageCount = Math.max(1, Math.ceil(visible.length / PAGE_SIZE));
  const safePage = Math.min(page, pageCount - 1);
  const pageRows = visible.slice(safePage * PAGE_SIZE, (safePage + 1) * PAGE_SIZE);
  const importable = rows.filter((row) => row.status !== 'ERROR').length;
  const skipping = rows.length - importable;

  function loadResult(result: WbsImportCheckResponse): void {
    setCheck(result);
    setRows(result.rows);
    setDirty(false);
  }

  function reset(): void {
    setStage({ kind: 'upload' });
    setFile(null);
    setCheck(null);
    setRows([]);
    setDirty(false);
    setView('all');
    setPage(0);
  }

  async function readFile(): Promise<void> {
    if (file === null) {
      return;
    }

    if (!file.name.toLowerCase().endsWith('.xlsx')) {
      toast.error(t.fileWrongType);
      return;
    }

    if (file.size > WBS_IMPORT_MAX_FILE_BYTES) {
      toast.error(t.fileTooLarge);
      return;
    }

    setBusy('reading');
    const result = await uploadPreview(file, target);
    setBusy(null);

    if (!result.ok) {
      toast.error(result.status === 413 ? t.fileTooLarge : wbsErrorMessage(result.code));
      return;
    }

    loadResult(result.data);
    setView('all');
    setPage(0);
    setStage({
      kind: 'grid',
      sheetName: result.data.sheetName,
      headerRowNumber: result.data.headerRowNumber,
    });
  }

  async function runCheck(): Promise<void> {
    setBusy('checking');
    const result = await apiRequest<WbsImportCheckResponse>('POST', '/api/wbs/import/check', {
      ...target,
      rows: rows.map(toInput),
    });
    setBusy(null);

    if (result.ok) {
      loadResult(result.data);
    } else {
      toast.error(failureMessage(result.status, result.code));
    }
  }

  async function runImport(): Promise<void> {
    setConfirmOpen(false);
    setBusy('importing');
    const result = await apiRequest<WbsImportCommitResponse>('POST', '/api/wbs/import', {
      ...target,
      rows: rows.map(toInput),
    });
    setBusy(null);

    if (result.ok) {
      toast.success(t.resultMessage);
      setStage({ kind: 'done', result: result.data });
    } else {
      toast.error(failureMessage(result.status, result.code));
    }
  }

  /** Every editable field is checked by the API, so any edit locks Import until "Check again". */
  function updateRow(rowNumber: number, field: EditableField, value: string): void {
    setRows((current) =>
      current.map((row) => (row.rowNumber === rowNumber ? { ...row, [field]: value } : row)),
    );
    setDirty(true);
  }

  const header = (
    <PageHeader
      title={t.title}
      subtitle={t.subtitle}
      actions={
        <Button type="button" variant="outline" onClick={() => router.push(backHref)}>
          {t.back}
        </Button>
      }
    />
  );
  const targetLine = (
    <p className="text-sm font-medium text-foreground">
      {t.targetLabel} {targetLabel}
    </p>
  );

  if (stage.kind === 'done') {
    const { result } = stage;
    const gridRows = new Map(rows.map((row) => [row.rowNumber, row]));
    const skippedRows = result.rows.filter((row) => row.code === null);

    return (
      <div className="flex flex-col gap-4">
        {header}
        {targetLine}
        <div className="rounded-md border border-border p-4">
          <p className="text-base font-medium text-foreground">{t.resultTitle}</p>
          <dl className="mt-3 grid gap-3 sm:grid-cols-2">
            <div>
              <dt className="text-xs text-muted-foreground">{t.resultImported}</dt>
              <dd className="text-lg font-semibold text-foreground">{result.imported}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">{t.resultSkipped}</dt>
              <dd className="text-lg font-semibold text-foreground">{result.skipped}</dd>
            </div>
          </dl>
          <div className="mt-4">
            <Button type="button" onClick={() => router.push(backHref)}>
              {t.viewWbs}
            </Button>
          </div>
        </div>
        {skippedRows.length > 0 ? (
          <div className="rounded-md border border-border">
            <p className="border-b border-border px-3 py-2 text-sm font-medium text-foreground">
              {t.resultSkippedTitle}
            </p>
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border text-left text-muted-foreground">
                  <th className="px-3 py-2 font-medium">{t.columnRow}</th>
                  <th className="px-3 py-2 font-medium">{t.columnCode}</th>
                  <th className="px-3 py-2 font-medium">{t.columnName}</th>
                  <th className="px-3 py-2 font-medium">{t.columnIssues}</th>
                </tr>
              </thead>
              <tbody>
                {skippedRows.map((row) => (
                  <tr key={row.rowNumber} className="border-b border-border last:border-0">
                    <td className="px-3 py-2 align-top">{row.rowNumber}</td>
                    <td className="px-3 py-2 align-top">{gridRows.get(row.rowNumber)?.code}</td>
                    <td className="px-3 py-2 align-top">{gridRows.get(row.rowNumber)?.name}</td>
                    <td className="px-3 py-2">
                      {row.issues.map((issue) => (
                        <p key={issue.code}>{issueText(issue)}</p>
                      ))}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}
      </div>
    );
  }

  if (stage.kind === 'upload' || check === null) {
    return (
      <div className="flex flex-col gap-4">
        {header}
        {targetLine}
        <div className="max-w-xl space-y-2 rounded-md border border-border p-4">
          <Label htmlFor="wbs-import-file">{t.fileLabel}</Label>
          <Input
            id="wbs-import-file"
            type="file"
            accept=".xlsx"
            onChange={(event) => setFile(event.target.files?.[0] ?? null)}
          />
          <p className="text-xs text-muted-foreground">{t.fileHint}</p>
          <Button
            type="button"
            disabled={file === null || busy !== null}
            onClick={() => void readFile()}
          >
            {busy === 'reading' ? t.reading : t.upload}
          </Button>
        </div>
      </div>
    );
  }

  const sheetInfo = `${t.sheetInfo} ${stage.sheetName}, ${t.headerRowInfo} ${stage.headerRowNumber}`;
  const pageInfo = `${safePage + 1} ${t.pageOf} ${pageCount}`;
  const tiles = [
    { label: t.summaryTotal, value: check.summary.total, tone: '' },
    { label: t.summaryReady, value: check.summary.ready, tone: '' },
    { label: t.summaryWarning, value: check.summary.warning, tone: 'bg-warning/10' },
    { label: t.summaryError, value: check.summary.error, tone: 'bg-danger/10' },
  ];

  return (
    <div className="flex flex-col gap-4">
      {header}
      {targetLine}
      <p className="text-sm text-muted-foreground">{sheetInfo}</p>
      <div className="grid gap-3 sm:grid-cols-4">
        {tiles.map((tile) => (
          <div key={tile.label} className={cn('rounded-md border border-border p-3', tile.tone)}>
            <p className="text-xs text-muted-foreground">{tile.label}</p>
            <p className="text-lg font-semibold text-foreground">{tile.value}</p>
          </div>
        ))}
      </div>
      <p className="text-sm text-foreground">{t.legend}</p>

      {check.unmatchedParents.length > 0 ? (
        <div className="rounded-md border border-border p-3">
          <p className="text-sm font-medium text-foreground">{t.unmatchedParentsTitle}</p>
          <p className="text-xs text-muted-foreground">{t.unmatchedHint}</p>
          <ul className="mt-2 text-sm text-foreground">
            {check.unmatchedParents.map((entry) => (
              <li key={entry.text}>{unmatchedLabel(entry)}</li>
            ))}
          </ul>
        </div>
      ) : null}

      <div className="flex flex-wrap items-end gap-3">
        <div className="space-y-1">
          <Label htmlFor="wbs-import-view">{t.viewLabel}</Label>
          <select
            id="wbs-import-view"
            className={SELECT_CLASS}
            value={view}
            onChange={(event) => {
              setView(event.target.value as View);
              setPage(0);
            }}
          >
            {VIEWS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="max-h-[70dvh] overflow-auto rounded-md border border-border">
        <table className="w-full text-sm">
          <thead>
            <tr className="sticky top-0 z-10 border-b border-border bg-background text-left text-muted-foreground">
              <th className="px-2 py-2 font-medium">{t.columnRow}</th>
              {COLUMNS.map((column) => (
                <th key={column.field} className="px-2 py-2 font-medium">
                  {column.label}
                </th>
              ))}
              <th className="px-2 py-2 font-medium">{t.columnIssues}</th>
            </tr>
          </thead>
          <tbody>
            {pageRows.map((row) => (
              <tr
                key={row.rowNumber}
                className={cn(
                  'border-b border-border align-top last:border-0',
                  rowClass(row.status),
                )}
              >
                <td className="px-2 py-2">{row.rowNumber}</td>
                {COLUMNS.map((column) => (
                  <td key={column.field} className={cn('px-2 py-2', column.width)}>
                    <Input
                      aria-label={column.label}
                      value={row[column.field]}
                      onChange={(event) =>
                        updateRow(row.rowNumber, column.field, event.target.value)
                      }
                    />
                  </td>
                ))}
                <td className="min-w-56 px-2 py-2">
                  {row.issues.map((issue) => (
                    <p
                      key={issue.code}
                      className={issue.severity === 'error' ? 'text-danger' : 'text-foreground'}
                    >
                      {issueText(issue)}
                    </p>
                  ))}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="flex items-center gap-2">
        <Button
          type="button"
          variant="outline"
          disabled={safePage === 0}
          onClick={() => setPage(safePage - 1)}
        >
          {t.previous}
        </Button>
        <span className="text-sm text-muted-foreground">{pageInfo}</span>
        <Button
          type="button"
          variant="outline"
          disabled={safePage >= pageCount - 1}
          onClick={() => setPage(safePage + 1)}
        >
          {t.next}
        </Button>
      </div>

      <div className="sticky bottom-0 flex flex-wrap items-center gap-3 border-t border-border bg-background py-3">
        {dirty ? <p className="text-sm text-danger">{t.changedNotice}</p> : null}
        {!dirty && importable === 0 ? (
          <p className="text-sm text-muted-foreground">{t.nothingToImport}</p>
        ) : null}
        <div className="ml-auto flex gap-2">
          <Button type="button" variant="outline" disabled={busy !== null} onClick={reset}>
            {t.startOver}
          </Button>
          <Button
            type="button"
            variant="outline"
            disabled={busy !== null}
            onClick={() => void runCheck()}
          >
            {busy === 'checking' ? t.checking : t.checkAgain}
          </Button>
          <Button
            type="button"
            disabled={busy !== null || dirty || importable === 0}
            onClick={() => setConfirmOpen(true)}
          >
            {busy === 'importing' ? t.importing : t.import}
          </Button>
        </div>
      </div>

      {confirmOpen ? (
        <ConfirmDialog
          open
          title={t.importTitle}
          description={t.importDescription}
          confirmLabel={t.import}
          onOpenChange={setConfirmOpen}
          onConfirm={() => void runImport()}
        >
          <div className="mt-3 space-y-2 text-sm text-foreground">
            <p>
              {t.importCountLabel} {importable}
            </p>
            <p>
              {t.skipCountLabel} {skipping}
            </p>
          </div>
        </ConfirmDialog>
      ) : null}
    </div>
  );
}
