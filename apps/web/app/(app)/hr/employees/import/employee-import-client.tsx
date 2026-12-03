'use client';

import {
  EMPLOYEE_IMPORT_MAX_FILE_BYTES,
  EmployeeImportPreviewResponse,
  PasswordPolicy,
  type EmployeeImportCheckResponse,
  type EmployeeImportCommitResponse,
  type EmployeeImportIssue,
  type EmployeeImportRowInput,
  type EmployeeImportRowResult,
  type EmployeeImportUnmatched,
} from '@uie/contracts';
import { useRouter } from 'next/navigation';
import { useMemo, useState } from 'react';
import { ConfirmDialog, PageHeader, type FieldOption } from '@/components/erp';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { terminology } from '@/config/terminology';
import { apiRequest, type ApiCallResult } from '@/lib/api/client';
import * as toast from '@/lib/toast';
import { cn } from '@/lib/utils';
import { employeeErrorMessage } from '../_components/employee-text';

const t = terminology.employeeImport;
const PAGE_SIZE = 100;
const SELECT_CLASS =
  'h-(--field-height) w-full min-w-32 rounded-md border border-input bg-surface px-2 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50';

type View = 'all' | EmployeeImportRowResult['status'];

const VIEWS: { value: View; label: string }[] = [
  { value: 'all', label: t.viewAll },
  { value: 'ERROR', label: t.viewError },
  { value: 'WARNING', label: t.viewWarning },
  { value: 'READY', label: t.viewReady },
];

type Stage =
  | { kind: 'upload' }
  | { kind: 'grid'; sheetName: string; headerRowNumber: number }
  | { kind: 'done'; result: EmployeeImportCommitResponse };

type Busy = 'reading' | 'checking' | 'importing' | null;

/** Only the editable fields go back to the API (status and issues are recalculated there). */
function toInput(row: EmployeeImportRowResult): EmployeeImportRowInput {
  return {
    rowNumber: row.rowNumber,
    code: row.code,
    fullName: row.fullName,
    designationText: row.designationText,
    designationId: row.designationId,
    dateOfJoining: row.dateOfJoining,
    officialEmail: row.officialEmail,
  };
}

function issueText(issue: EmployeeImportIssue): string {
  return [
    t.issues[issue.code],
    issue.refCode,
    issue.refRow === null ? null : String(issue.refRow),
    issue.refText,
  ]
    .filter((part): part is string => part !== null && part !== '')
    .join(' ');
}

function rowClass(status: EmployeeImportRowResult['status']): string {
  if (status === 'ERROR') {
    return 'bg-danger/10';
  }

  return status === 'WARNING' ? 'bg-warning/10' : '';
}

function unmatchedLabel(entry: EmployeeImportUnmatched): string {
  return `${entry.text} (${entry.rows} ${t.rowsSuffix})`;
}

/** Check and import send the whole grid as JSON, which has a size limit on the API. */
function failureMessage(status: number, code: string | undefined): string {
  return status === 413 ? t.requestTooLarge : employeeErrorMessage(code);
}

/** The upload is multipart, so it does not go through apiRequest (JSON only). */
async function uploadPreview(
  file: File,
  companyId: string,
  createUsers: boolean,
): Promise<ApiCallResult<EmployeeImportPreviewResponse>> {
  const form = new FormData();

  form.append('companyId', companyId);
  form.append('createUsers', createUsers ? 'true' : 'false');
  form.append('file', file);

  try {
    const response = await fetch('/api/employees/import/preview', { method: 'POST', body: form });
    const payload: unknown = await response.json().catch(() => null);

    if (response.ok) {
      const parsed = EmployeeImportPreviewResponse.safeParse(payload);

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

interface UnmatchedPanelProps {
  title: string;
  entries: readonly EmployeeImportUnmatched[];
  options: readonly FieldOption[];
  disabled: boolean;
  onPick: (text: string, id: string) => void;
}

function UnmatchedPanel({ title, entries, options, disabled, onPick }: UnmatchedPanelProps) {
  if (entries.length === 0) {
    return null;
  }

  return (
    <div className="rounded-md border border-border p-3">
      <p className="text-sm font-medium text-foreground">{title}</p>
      <div className="mt-2 grid gap-2 md:grid-cols-2 xl:grid-cols-3">
        {entries.map((entry) => (
          <div key={entry.text} className="flex items-center gap-2">
            <span className="w-48 shrink-0 truncate text-sm text-foreground">
              {unmatchedLabel(entry)}
            </span>
            <select
              aria-label={entry.text}
              className={SELECT_CLASS}
              value=""
              disabled={disabled}
              onChange={(event) => {
                if (event.target.value !== '') {
                  onPick(entry.text, event.target.value);
                }
              }}
            >
              <option value="">{t.notChosen}</option>
              {options.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>
        ))}
      </div>
    </div>
  );
}

export interface EmployeeImportClientProps {
  companyOptions: FieldOption[];
  designationOptions: FieldOption[];
}

export function EmployeeImportClient({
  companyOptions,
  designationOptions,
}: EmployeeImportClientProps) {
  const router = useRouter();
  const [stage, setStage] = useState<Stage>({ kind: 'upload' });
  // Options come sorted by code; the first is the default (OQ-140, OQ-142).
  const [companyId, setCompanyId] = useState(() => companyOptions[0]?.value ?? '');
  const [createUsers, setCreateUsers] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState<Busy>(null);
  const [check, setCheck] = useState<EmployeeImportCheckResponse | null>(null);
  const [rows, setRows] = useState<EmployeeImportRowResult[]>([]);
  const [dirty, setDirty] = useState(false);
  const [view, setView] = useState<View>('all');
  const [page, setPage] = useState(0);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [password, setPassword] = useState('');

  const visible = useMemo(
    () => (view === 'all' ? rows : rows.filter((row) => row.status === view)),
    [rows, view],
  );
  const pageCount = Math.max(1, Math.ceil(visible.length / PAGE_SIZE));
  const safePage = Math.min(page, pageCount - 1);
  const pageRows = visible.slice(safePage * PAGE_SIZE, (safePage + 1) * PAGE_SIZE);
  const importable = rows.filter((row) => row.status !== 'ERROR').length;
  const skipping = rows.length - importable;
  const passwordValid = PasswordPolicy.safeParse(password).success;

  function loadResult(result: EmployeeImportCheckResponse): void {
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

  /** The email domain and the user clashes depend on both options, so a change needs a new check. */
  function changeCompany(next: string): void {
    setCompanyId(next);

    if (stage.kind === 'grid') {
      setDirty(true);
    }
  }

  function changeCreateUsers(next: boolean): void {
    setCreateUsers(next);

    if (stage.kind === 'grid') {
      setDirty(true);
    }
  }

  async function readFile(): Promise<void> {
    if (file === null || companyId === '') {
      return;
    }

    if (!file.name.toLowerCase().endsWith('.xlsx')) {
      toast.error(t.fileWrongType);
      return;
    }

    if (file.size > EMPLOYEE_IMPORT_MAX_FILE_BYTES) {
      toast.error(t.fileTooLarge);
      return;
    }

    setBusy('reading');
    const result = await uploadPreview(file, companyId, createUsers);
    setBusy(null);

    if (!result.ok) {
      toast.error(result.status === 413 ? t.fileTooLarge : employeeErrorMessage(result.code));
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

  async function runCheck(next: EmployeeImportRowResult[]): Promise<void> {
    setBusy('checking');
    const result = await apiRequest<EmployeeImportCheckResponse>(
      'POST',
      '/api/employees/import/check',
      { companyId, createUsers, rows: next.map(toInput) },
    );
    setBusy(null);

    if (result.ok) {
      loadResult(result.data);
    } else {
      setRows(next);
      setDirty(true);
      toast.error(failureMessage(result.status, result.code));
    }
  }

  function closeConfirm(): void {
    setConfirmOpen(false);
    setPassword('');
  }

  async function runImport(): Promise<void> {
    // The password is sent once and never kept in state (OQ-137).
    const temporaryPassword = password;

    closeConfirm();
    setBusy('importing');
    const result = await apiRequest<EmployeeImportCommitResponse>('POST', '/api/employees/import', {
      companyId,
      createUsers,
      rows: rows.map(toInput),
      ...(createUsers ? { temporaryPassword } : {}),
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
  function updateRow(rowNumber: number, patch: Partial<EmployeeImportRowInput>): void {
    setRows((current) =>
      current.map((row) => (row.rowNumber === rowNumber ? { ...row, ...patch } : row)),
    );
    setDirty(true);
  }

  /** One pick for every row with this spelling, then check again straight away (as CQ-103). */
  function applySpelling(text: string, id: string): void {
    const next = rows.map((row) =>
      row.designationText === text && row.designationId === null
        ? { ...row, designationId: id }
        : row,
    );

    void runCheck(next);
  }

  const header = <PageHeader title={t.title} subtitle={t.subtitle} />;

  const settings = (
    <div className="grid max-w-3xl gap-4 rounded-md border border-border p-4 md:grid-cols-2">
      <div className="space-y-1">
        <Label htmlFor="employee-import-company">{t.companyLabel}</Label>
        <select
          id="employee-import-company"
          className={SELECT_CLASS}
          value={companyId}
          disabled={busy !== null}
          onChange={(event) => changeCompany(event.target.value)}
        >
          {companyOptions.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
        <p className="text-xs text-muted-foreground">{t.companyHint}</p>
      </div>
      <div className="space-y-1">
        <div className="flex items-center gap-2">
          <Checkbox
            id="employee-import-create-users"
            checked={createUsers}
            disabled={busy !== null}
            onCheckedChange={(checked) => changeCreateUsers(checked === true)}
          />
          <Label htmlFor="employee-import-create-users">{t.createUsersLabel}</Label>
        </div>
        <p className="text-xs text-muted-foreground">{t.createUsersHint}</p>
      </div>
    </div>
  );

  if (stage.kind === 'done') {
    const { result } = stage;
    const numbers =
      result.firstEmployeeNo === null
        ? terminology.labels.notSet
        : `${result.firstEmployeeNo} – ${result.lastEmployeeNo ?? result.firstEmployeeNo}`;
    const gridRows = new Map(rows.map((row) => [row.rowNumber, row]));
    const skippedRows = result.rows.filter((row) => row.employeeNo === null);

    return (
      <div className="flex flex-col gap-4">
        {header}
        <div className="rounded-md border border-border p-4">
          <p className="text-base font-medium text-foreground">{t.resultTitle}</p>
          <dl className="mt-3 grid gap-3 sm:grid-cols-4">
            <div>
              <dt className="text-xs text-muted-foreground">{t.resultImported}</dt>
              <dd className="text-lg font-semibold text-foreground">{result.imported}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">{t.resultSkipped}</dt>
              <dd className="text-lg font-semibold text-foreground">{result.skipped}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">{t.resultUsers}</dt>
              <dd className="text-lg font-semibold text-foreground">{result.usersCreated}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">{t.resultNumbers}</dt>
              <dd className="text-lg font-semibold text-foreground">{numbers}</dd>
            </div>
          </dl>
          <div className="mt-4 flex flex-wrap gap-2">
            <Button type="button" onClick={() => router.push('/hr/employees')}>
              {t.viewEmployees}
            </Button>
            <Button type="button" variant="outline" onClick={reset}>
              {t.importAnother}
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
                    <td className="px-3 py-2 align-top">{gridRows.get(row.rowNumber)?.fullName}</td>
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
        {settings}
        <div className="max-w-xl space-y-2 rounded-md border border-border p-4">
          <Label htmlFor="employee-import-file">{t.fileLabel}</Label>
          <Input
            id="employee-import-file"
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
      {settings}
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

      {check.unmatchedDesignations.length > 0 ? (
        <div className="space-y-2">
          <p className="text-xs text-muted-foreground">{t.unmatchedHint}</p>
          <UnmatchedPanel
            title={t.unmatchedDesignationsTitle}
            entries={check.unmatchedDesignations}
            options={designationOptions}
            disabled={busy !== null || dirty}
            onPick={applySpelling}
          />
        </div>
      ) : null}

      <div className="flex flex-wrap items-end gap-3">
        <div className="space-y-1">
          <Label htmlFor="employee-import-view">{t.viewLabel}</Label>
          <select
            id="employee-import-view"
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
              <th className="px-2 py-2 font-medium">{t.columnCode}</th>
              <th className="px-2 py-2 font-medium">{t.columnName}</th>
              <th className="px-2 py-2 font-medium">{t.columnDesignation}</th>
              <th className="px-2 py-2 font-medium">{t.columnJoining}</th>
              <th className="px-2 py-2 font-medium">{t.columnEmail}</th>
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
                <td className="min-w-40 px-2 py-2">
                  <Input
                    aria-label={t.columnCode}
                    value={row.code}
                    onChange={(event) => updateRow(row.rowNumber, { code: event.target.value })}
                  />
                </td>
                <td className="min-w-48 px-2 py-2">
                  <Input
                    aria-label={t.columnName}
                    value={row.fullName}
                    onChange={(event) => updateRow(row.rowNumber, { fullName: event.target.value })}
                  />
                </td>
                <td className="px-2 py-2">
                  <select
                    aria-label={t.columnDesignation}
                    className={SELECT_CLASS}
                    value={row.designationId ?? ''}
                    onChange={(event) =>
                      updateRow(row.rowNumber, {
                        designationId: event.target.value === '' ? null : event.target.value,
                      })
                    }
                  >
                    <option value="">{terminology.employees.noDesignation}</option>
                    {designationOptions.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                  {row.designationText === '' ? null : (
                    <p className="mt-1 text-xs text-muted-foreground">
                      {t.fromFile} {row.designationText}
                    </p>
                  )}
                </td>
                <td className="min-w-28 px-2 py-2">
                  <Input
                    aria-label={t.columnJoining}
                    placeholder={terminology.fields.dateFormat}
                    value={row.dateOfJoining}
                    onChange={(event) =>
                      updateRow(row.rowNumber, { dateOfJoining: event.target.value })
                    }
                  />
                </td>
                <td className="min-w-56 px-2 py-2">
                  <Input
                    aria-label={t.columnEmail}
                    value={row.officialEmail}
                    onChange={(event) =>
                      updateRow(row.rowNumber, { officialEmail: event.target.value })
                    }
                  />
                </td>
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
            onClick={() => void runCheck(rows)}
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
          confirmDisabled={createUsers && !passwordValid}
          onOpenChange={(next) => (next ? undefined : closeConfirm())}
          onConfirm={() => void runImport()}
        >
          <div className="mt-3 space-y-2 text-sm text-foreground">
            <p>
              {t.importCountLabel} {importable}
            </p>
            <p>
              {t.skipCountLabel} {skipping}
            </p>
            {createUsers ? (
              <div className="space-y-1">
                <p className="text-xs text-muted-foreground">{t.importUsersNotice}</p>
                <Label htmlFor="employee-import-password">
                  {terminology.employees.temporaryPasswordLabel}
                </Label>
                <Input
                  id="employee-import-password"
                  type="password"
                  autoComplete="new-password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                />
                <p className="text-xs text-muted-foreground">
                  {terminology.account.passwordPolicy}
                </p>
              </div>
            ) : null}
          </div>
        </ConfirmDialog>
      ) : null}
    </div>
  );
}
