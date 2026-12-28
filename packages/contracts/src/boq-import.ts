import { z } from 'zod';
import { ITEM_IMPORT_FILE_ERROR_CODES } from './item-import';

/** PD-042 limits, reused for the BoQ import. */
export const BOQ_IMPORT_MAX_FILE_BYTES = 5 * 1024 * 1024;
export const BOQ_IMPORT_MAX_ROWS = 2000;
/** Header is searched in the first rows of the sheet. */
export const BOQ_IMPORT_HEADER_SEARCH_ROWS = 10;
/** Longest cell text carried in the grid; longer text is reported as too long. */
export const BOQ_IMPORT_CELL_MAX = 1000;
/** Same limit as the BoQ line remarks. */
export const BOQ_IMPORT_REMARKS_MAX = 500;

/** File-level errors: same codes as the item import. */
export const BOQ_IMPORT_FILE_ERROR_CODES = ITEM_IMPORT_FILE_ERROR_CODES;

export type BoqImportFileErrorCode = (typeof BOQ_IMPORT_FILE_ERROR_CODES)[number];

export const BOQ_IMPORT_ISSUE_CODES = [
  'WBS_REQUIRED',
  'WBS_NOT_FOUND',
  'WBS_INACTIVE',
  'WBS_NOT_LEAF',
  'ITEM_REQUIRED',
  'ITEM_NOT_FOUND',
  'ITEM_NOT_APPROVED',
  'ITEM_INACTIVE',
  'QUANTITY_REQUIRED',
  'QUANTITY_INVALID',
  'QUANTITY_NOT_POSITIVE',
  'QUANTITY_DECIMALS',
  'RATE_INVALID',
  'RATE_MISSING',
  'AMOUNT_TOO_LARGE',
  'REMARKS_TOO_LONG',
  'DUPLICATE_IN_FILE',
  'ALREADY_IN_DRAFT',
] as const;

export const BoqImportIssueCode = z.enum(BOQ_IMPORT_ISSUE_CODES);

export type BoqImportIssueCode = z.infer<typeof BoqImportIssueCode>;

/** Yellow codes (the row still imports). */
export const BOQ_IMPORT_WARNING_CODES: readonly BoqImportIssueCode[] = ['RATE_MISSING'];

export const BoqImportIssue = z.object({
  code: BoqImportIssueCode,
  severity: z.enum(['error', 'warning']),
  /** The unit's decimal places, for QUANTITY_DECIMALS. */
  refText: z.string().nullable(),
  /** Excel row number of the other row, for DUPLICATE_IN_FILE. */
  refRow: z.number().int().nullable(),
});

export type BoqImportIssue = z.infer<typeof BoqImportIssue>;

const Cell = z.string().max(BOQ_IMPORT_CELL_MAX);

/** One grid row, texts as in the file (CQ-133: proposed headings). */
export const BoqImportRowInput = z.object({
  rowNumber: z.number().int().min(1),
  /** WBS Code */
  wbsCode: Cell,
  /** Item Code */
  itemCode: Cell,
  quantity: Cell,
  /** Blank = saved as 0, with a warning. */
  rate: Cell,
  remarks: Cell,
});

export type BoqImportRowInput = z.infer<typeof BoqImportRowInput>;

export const BOQ_IMPORT_ROW_STATUSES = ['READY', 'WARNING', 'ERROR'] as const;

export const BoqImportRowStatus = z.enum(BOQ_IMPORT_ROW_STATUSES);

export type BoqImportRowStatus = z.infer<typeof BoqImportRowStatus>;

export const BoqImportRowResult = BoqImportRowInput.extend({
  status: BoqImportRowStatus,
  /** Null when the code matches nothing. */
  wbsName: z.string().nullable(),
  itemName: z.string().nullable(),
  unitCode: z.string().nullable(),
  issues: z.array(BoqImportIssue),
});

export type BoqImportRowResult = z.infer<typeof BoqImportRowResult>;

export const BoqImportSummary = z.object({
  total: z.number().int(),
  ready: z.number().int(),
  warning: z.number().int(),
  error: z.number().int(),
});

export type BoqImportSummary = z.infer<typeof BoqImportSummary>;

export const BoqImportCheckResponse = z.object({
  rows: z.array(BoqImportRowResult),
  summary: BoqImportSummary,
});

export type BoqImportCheckResponse = z.infer<typeof BoqImportCheckResponse>;

export const BoqImportPreviewResponse = BoqImportCheckResponse.extend({
  sheetName: z.string(),
  headerRowNumber: z.number().int(),
});

export type BoqImportPreviewResponse = z.infer<typeof BoqImportPreviewResponse>;

/** Preview is multipart: the project id arrives as a text field next to the file. */
export const BoqImportPreviewFields = z.object({ projectId: z.uuid() });

export type BoqImportPreviewFields = z.infer<typeof BoqImportPreviewFields>;

const uniqueRowNumbers = (rows: { rowNumber: number }[]) =>
  new Set(rows.map((row) => row.rowNumber)).size === rows.length;

/** "Check again" and import: the whole grid, because duplicates need every row. */
export const BoqImportCheckRequest = z.object({
  projectId: z.uuid(),
  rows: z
    .array(BoqImportRowInput)
    .min(1)
    .max(BOQ_IMPORT_MAX_ROWS)
    .refine(uniqueRowNumbers, { message: 'Row numbers must be unique' }),
});

export type BoqImportCheckRequest = z.infer<typeof BoqImportCheckRequest>;

export const BoqImportCommitRow = z.object({
  rowNumber: z.number().int(),
  imported: z.boolean(),
  issues: z.array(BoqImportIssue),
});

export type BoqImportCommitRow = z.infer<typeof BoqImportCommitRow>;

export const BoqImportCommitResponse = z.object({
  imported: z.number().int(),
  skipped: z.number().int(),
  rows: z.array(BoqImportCommitRow),
});

export type BoqImportCommitResponse = z.infer<typeof BoqImportCommitResponse>;
