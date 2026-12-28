import {
  MAX_WBS_LEVEL,
  WBS_CODE_PATTERN,
  WBS_IMPORT_CODE_MAX,
  WBS_IMPORT_TEXT_MAX,
  WBS_IMPORT_WARNING_CODES,
  normalizeText,
  type WbsImportCheckResponse,
  type WbsImportIssue,
  type WbsImportIssueCode,
  type WbsImportRowInput,
  type WbsImportRowResult,
  type WbsImportUnmatched,
} from '@uie/contracts';

/** Codes are stored upper-case, so this is also the comparison key. */
export function wbsCodeKey(text: string): string {
  return text.trim().toUpperCase();
}

/** Blank or "None" in Parent WBS Code = level 1. */
function parentKeyOf(row: WbsImportRowInput): string | null {
  const key = wbsCodeKey(row.parentCode);

  return key === '' || key === 'NONE' ? null : key;
}

/** The name without the leading "- " the client file uses for indentation. */
export function cleanWbsName(text: string): string {
  return normalizeText(text).replace(/^(?:-(?: |$))+/, '');
}

interface Entry {
  input: WbsImportRowInput;
  parentKey: string | null;
  result: WbsImportRowResult;
  /** The row the parent code points at (the first row with that code). */
  parent: Entry | null;
}

function addIssue(
  entry: Entry,
  code: WbsImportIssueCode,
  ref: { refCode?: string; refText?: string; refRow?: number } = {},
): void {
  entry.result.issues.push({
    code,
    severity: WBS_IMPORT_WARNING_CODES.includes(code) ? 'warning' : 'error',
    refCode: ref.refCode ?? null,
    refText: ref.refText ?? null,
    refRow: ref.refRow ?? null,
  });
}

const hasError = (issues: readonly WbsImportIssue[]) =>
  issues.some((issue) => issue.severity === 'error');

/** The row's own code and text rules. */
function checkFields(entry: Entry, firstByCode: Map<string, Entry>): void {
  const { result } = entry;
  const { code } = result;

  if (code === '') {
    addIssue(entry, 'CODE_REQUIRED');
  } else if (code.length > WBS_IMPORT_CODE_MAX) {
    addIssue(entry, 'CODE_TOO_LONG');
  } else if (!WBS_CODE_PATTERN.test(code)) {
    addIssue(entry, 'CODE_INVALID');
  }

  const first = firstByCode.get(code);

  if (first !== undefined && first !== entry) {
    addIssue(entry, 'DUPLICATE_IN_FILE', { refRow: first.input.rowNumber });
  }

  if (result.name === '') {
    addIssue(entry, 'NAME_REQUIRED');
  } else if (result.name.length > WBS_IMPORT_TEXT_MAX) {
    addIssue(entry, 'NAME_TOO_LONG');
  }

  if (result.accountHead.length > WBS_IMPORT_TEXT_MAX) {
    addIssue(entry, 'ACCOUNT_HEAD_TOO_LONG');
  }

  if (result.costType.length > WBS_IMPORT_TEXT_MAX) {
    addIssue(entry, 'COST_TYPE_TOO_LONG');
  }

  if (result.classification.length > WBS_IMPORT_TEXT_MAX) {
    addIssue(entry, 'CLASSIFICATION_TOO_LONG');
  }
}

/**
 * Checks every row against the whole file (W-3, W-7). Parents may stand anywhere in the file. A row
 * is red when any ancestor is red, so a whole subtree is skipped together.
 */
export function checkWbsRows(rows: readonly WbsImportRowInput[]): WbsImportRowResult[] {
  const entries: Entry[] = rows.map((input) => ({
    input,
    parentKey: parentKeyOf(input),
    parent: null,
    result: {
      rowNumber: input.rowNumber,
      code: wbsCodeKey(input.code),
      parentCode: input.parentCode.trim(),
      levelText: input.levelText.trim(),
      name: cleanWbsName(input.name),
      accountHead: input.accountHead.trim(),
      costType: input.costType.trim(),
      classification: input.classification.trim(),
      status: 'READY',
      level: null,
      issues: [],
    },
  }));
  const firstByCode = new Map<string, Entry>();

  for (const entry of entries) {
    if (entry.result.code !== '' && !firstByCode.has(entry.result.code)) {
      firstByCode.set(entry.result.code, entry);
    }
  }

  for (const entry of entries) {
    checkFields(entry, firstByCode);
    entry.parent = entry.parentKey === null ? null : (firstByCode.get(entry.parentKey) ?? null);

    if (entry.parentKey !== null && entry.parent === null) {
      addIssue(entry, 'PARENT_NOT_FOUND', { refCode: entry.parentKey });
    }
  }

  // Level = number of rows up to a row without a parent; unknown when the chain breaks or loops.
  for (const entry of entries) {
    const seen = new Set<Entry>();
    let current: Entry = entry;

    while (current.parent !== null && !seen.has(current)) {
      seen.add(current);
      current = current.parent;
    }

    if (current.parent !== null) {
      // Looped. Rows below a loop are caught by the parent rule further down.
      if (current === entry) {
        addIssue(entry, 'PARENT_CYCLE', { refCode: entry.parentKey ?? undefined });
      }
    } else if (current.parentKey === null) {
      entry.result.level = seen.size + 1;
    }
  }

  for (const entry of entries) {
    const { level, levelText } = entry.result;

    if (level === null) {
      continue;
    }

    if (level > MAX_WBS_LEVEL) {
      addIssue(entry, 'MAX_LEVEL', { refText: String(level) });
    }

    if (levelText !== '' && Number(levelText) !== level) {
      addIssue(entry, 'LEVEL_MISMATCH', { refText: String(level) });
    }
  }

  // Red parents redden their children, repeated until nothing changes (children may come first).
  let changed = true;

  while (changed) {
    changed = false;

    for (const entry of entries) {
      const { parent, result } = entry;

      if (
        parent !== null &&
        hasError(parent.result.issues) &&
        !result.issues.some((issue) => issue.code === 'PARENT_HAS_ERRORS')
      ) {
        addIssue(entry, 'PARENT_HAS_ERRORS', {
          refCode: parent.result.code,
          refRow: parent.input.rowNumber,
        });
        changed = true;
      }
    }
  }

  return entries.map(({ result }) => ({
    ...result,
    status: hasError(result.issues) ? 'ERROR' : result.issues.length > 0 ? 'WARNING' : 'READY',
  }));
}

function unmatchedParents(rows: readonly WbsImportRowResult[]): WbsImportUnmatched[] {
  const counts = new Map<string, number>();

  for (const row of rows) {
    if (row.issues.some((issue) => issue.code === 'PARENT_NOT_FOUND')) {
      counts.set(row.parentCode, (counts.get(row.parentCode) ?? 0) + 1);
    }
  }

  return [...counts.entries()]
    .map(([text, count]) => ({ text, rows: count }))
    .sort((a, b) => b.rows - a.rows || a.text.localeCompare(b.text));
}

export function summariseWbsRows(rows: WbsImportRowResult[]): WbsImportCheckResponse {
  return {
    rows,
    summary: {
      total: rows.length,
      ready: rows.filter((row) => row.status === 'READY').length,
      warning: rows.filter((row) => row.status === 'WARNING').length,
      error: rows.filter((row) => row.status === 'ERROR').length,
    },
    unmatchedParents: unmatchedParents(rows),
  };
}
