import { z } from 'zod';
import { ITEM_IMPORT_FILE_ERROR_CODES } from './item-import';

/** PD-042 limits, reused for the WBS import. */
export const WBS_IMPORT_MAX_FILE_BYTES = 5 * 1024 * 1024;
export const WBS_IMPORT_MAX_ROWS = 2000;
/** Header is searched in the first rows of the sheet. */
export const WBS_IMPORT_HEADER_SEARCH_ROWS = 10;
/** Longest cell text carried in the grid; longer text is reported as too long. */
export const WBS_IMPORT_CELL_MAX = 1000;
/** Same limits as the WBS element fields: code 40, name and the classification texts 200. */
export const WBS_IMPORT_CODE_MAX = 40;
export const WBS_IMPORT_TEXT_MAX = 200;

/** File-level errors: same codes as the item import. */
export const WBS_IMPORT_FILE_ERROR_CODES = ITEM_IMPORT_FILE_ERROR_CODES;

export type WbsImportFileErrorCode = (typeof WBS_IMPORT_FILE_ERROR_CODES)[number];

export const WBS_IMPORT_ISSUE_CODES = [
  'CODE_REQUIRED',
  'CODE_INVALID',
  'CODE_TOO_LONG',
  'DUPLICATE_IN_FILE',
  'NAME_REQUIRED',
  'NAME_TOO_LONG',
  'ACCOUNT_HEAD_TOO_LONG',
  'COST_TYPE_TOO_LONG',
  'CLASSIFICATION_TOO_LONG',
  'PARENT_NOT_FOUND',
  'PARENT_CYCLE',
  'PARENT_HAS_ERRORS',
  'LEVEL_MISMATCH',
  'MAX_LEVEL',
] as const;

export const WbsImportIssueCode = z.enum(WBS_IMPORT_ISSUE_CODES);

export type WbsImportIssueCode = z.infer<typeof WbsImportIssueCode>;

/** Yellow codes (the row still imports). No WBS rule is yellow today: every code is red. */
export const WBS_IMPORT_WARNING_CODES: readonly WbsImportIssueCode[] = [];

export const WbsImportIssue = z.object({
  code: WbsImportIssueCode,
  severity: z.enum(['error', 'warning']),
  /** Parent code, for the PARENT_* issues. */
  refCode: z.string().nullable(),
  /** The derived level, for LEVEL_MISMATCH and MAX_LEVEL. */
  refText: z.string().nullable(),
  /** Excel row number of the other row, for DUPLICATE_IN_FILE and PARENT_HAS_ERRORS. */
  refRow: z.number().int().nullable(),
});

export type WbsImportIssue = z.infer<typeof WbsImportIssue>;

const Cell = z.string().max(WBS_IMPORT_CELL_MAX);

/** One grid row, texts as in the file. */
export const WbsImportRowInput = z.object({
  rowNumber: z.number().int().min(1),
  /** ERP WBS Code */
  code: Cell,
  /** Parent WBS Code; blank or "None" = level 1. */
  parentCode: Cell,
  /** WBS Level; optional, must match the derived level when given. */
  levelText: Cell,
  /** Element Name / Execution Description */
  name: Cell,
  /** Account Head / Ledger Group */
  accountHead: Cell,
  /** Cost Type Category */
  costType: Cell,
  /** Indian Statutory / Schedule Classification */
  classification: Cell,
});

export type WbsImportRowInput = z.infer<typeof WbsImportRowInput>;

export const WBS_IMPORT_ROW_STATUSES = ['READY', 'WARNING', 'ERROR'] as const;

export const WbsImportRowStatus = z.enum(WBS_IMPORT_ROW_STATUSES);

export type WbsImportRowStatus = z.infer<typeof WbsImportRowStatus>;

export const WbsImportRowResult = WbsImportRowInput.extend({
  status: WbsImportRowStatus,
  /** Derived from the parent chain; null when the chain does not reach a level 1 row. */
  level: z.number().int().nullable(),
  issues: z.array(WbsImportIssue),
});

export type WbsImportRowResult = z.infer<typeof WbsImportRowResult>;

/** A parent code that is not in the file, with the number of rows naming it. */
export const WbsImportUnmatched = z.object({ text: z.string(), rows: z.number().int() });

export type WbsImportUnmatched = z.infer<typeof WbsImportUnmatched>;

export const WbsImportSummary = z.object({
  total: z.number().int(),
  ready: z.number().int(),
  warning: z.number().int(),
  error: z.number().int(),
});

export type WbsImportSummary = z.infer<typeof WbsImportSummary>;

export const WbsImportCheckResponse = z.object({
  rows: z.array(WbsImportRowResult),
  summary: WbsImportSummary,
  unmatchedParents: z.array(WbsImportUnmatched),
});

export type WbsImportCheckResponse = z.infer<typeof WbsImportCheckResponse>;

export const WbsImportPreviewResponse = WbsImportCheckResponse.extend({
  sheetName: z.string(),
  headerRowNumber: z.number().int(),
});

export type WbsImportPreviewResponse = z.infer<typeof WbsImportPreviewResponse>;

/** The target is a template OR a project, never both and never neither. */
const oneTarget = (value: { templateId?: string; projectId?: string }) =>
  (value.templateId === undefined) !== (value.projectId === undefined);

const ONE_TARGET = { message: 'Send either templateId or projectId', path: ['templateId'] };

const targetShape = { templateId: z.uuid().optional(), projectId: z.uuid().optional() };

/** Preview is multipart: the target id arrives as a text field next to the file. */
export const WbsImportPreviewFields = z.object(targetShape).refine(oneTarget, ONE_TARGET);

export type WbsImportPreviewFields = z.infer<typeof WbsImportPreviewFields>;

const uniqueRowNumbers = (rows: { rowNumber: number }[]) =>
  new Set(rows.map((row) => row.rowNumber)).size === rows.length;

/** "Check again" and import: the whole grid, because parents and duplicates need every row. */
export const WbsImportCheckRequest = z
  .object({
    ...targetShape,
    rows: z
      .array(WbsImportRowInput)
      .min(1)
      .max(WBS_IMPORT_MAX_ROWS)
      .refine(uniqueRowNumbers, { message: 'Row numbers must be unique' }),
  })
  .refine(oneTarget, ONE_TARGET);

export type WbsImportCheckRequest = z.infer<typeof WbsImportCheckRequest>;

export const WbsImportCommitRow = z.object({
  rowNumber: z.number().int(),
  /** Null when the row was skipped. */
  code: z.string().nullable(),
  issues: z.array(WbsImportIssue),
});

export type WbsImportCommitRow = z.infer<typeof WbsImportCommitRow>;

export const WbsImportCommitResponse = z.object({
  imported: z.number().int(),
  skipped: z.number().int(),
  rows: z.array(WbsImportCommitRow),
});

export type WbsImportCommitResponse = z.infer<typeof WbsImportCommitResponse>;
