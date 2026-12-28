import {
  BOQ_IMPORT_REMARKS_MAX,
  BOQ_IMPORT_WARNING_CODES,
  QUANTITY_PATTERN,
  QUOTATION_RATE_PATTERN,
  type BoqImportCheckResponse,
  type BoqImportIssueCode,
  type BoqImportRowInput,
  type BoqImportRowResult,
} from '@uie/contracts';
import { amountPaise, MAX_PAISE, money } from '../boq-math';

export interface BoqImportNode {
  id: string;
  parentId: string | null;
  code: string;
  name: string;
  isActive: boolean;
}

export interface BoqImportItem {
  id: string;
  code: string;
  description: string;
  status: string;
  isActive: boolean;
  unit: { code: string; decimalPlaces: number };
}

/** What the file is checked against. */
export interface BoqImportContext {
  /** Every WBS element of the project. */
  nodes: readonly BoqImportNode[];
  /** Items whose code appears in the file. */
  items: readonly BoqImportItem[];
  /** Lines already in the draft revision. */
  lines: readonly { wbsNodeId: string; itemId: string }[];
}

/** A row that will be saved, with the values to store. */
export interface BoqImportRecord {
  wbsNodeId: string;
  itemId: string;
  quantity: string;
  rate: string;
  amount: string;
  remarks: string | null;
}

export interface BoqImportChecked {
  result: BoqImportRowResult;
  /** Null when the row is red. */
  record: BoqImportRecord | null;
}

/** WBS and item codes are stored upper-case, so this is also the comparison key. */
export function boqCodeKey(text: string): string {
  return text.trim().toUpperCase();
}

const PLAIN_NUMBER = /^-?\d+(\.\d+)?$/;

/** Checks every row against the project's WBS, the Item Master, the draft and the whole file. */
export function checkBoqRows(
  rows: readonly BoqImportRowInput[],
  context: BoqImportContext,
): BoqImportChecked[] {
  const nodes = new Map(context.nodes.map((node) => [boqCodeKey(node.code), node]));
  const withActiveChildren = new Set(
    context.nodes.filter((node) => node.isActive).map((node) => node.parentId),
  );
  const items = new Map(context.items.map((item) => [boqCodeKey(item.code), item]));
  const inDraft = new Set(context.lines.map((line) => `${line.wbsNodeId}|${line.itemId}`));
  const firstRowOf = new Map<string, number>();

  return rows.map((input) => {
    const result: BoqImportRowResult = {
      rowNumber: input.rowNumber,
      wbsCode: boqCodeKey(input.wbsCode),
      itemCode: boqCodeKey(input.itemCode),
      quantity: input.quantity.trim(),
      rate: input.rate.trim(),
      remarks: input.remarks.trim(),
      status: 'READY',
      wbsName: null,
      itemName: null,
      unitCode: null,
      issues: [],
    };
    const add = (code: BoqImportIssueCode, ref: { refText?: string; refRow?: number } = {}) => {
      result.issues.push({
        code,
        severity: BOQ_IMPORT_WARNING_CODES.includes(code) ? 'warning' : 'error',
        refText: ref.refText ?? null,
        refRow: ref.refRow ?? null,
      });
    };

    const node = nodes.get(result.wbsCode);

    if (result.wbsCode === '') {
      add('WBS_REQUIRED');
    } else if (node === undefined) {
      add('WBS_NOT_FOUND');
    } else {
      result.wbsName = node.name;

      if (!node.isActive) {
        add('WBS_INACTIVE');
      } else if (withActiveChildren.has(node.id)) {
        add('WBS_NOT_LEAF');
      }
    }

    const item = items.get(result.itemCode);

    if (result.itemCode === '') {
      add('ITEM_REQUIRED');
    } else if (item === undefined) {
      add('ITEM_NOT_FOUND');
    } else {
      result.itemName = item.description;
      result.unitCode = item.unit.code;

      if (item.status !== 'APPROVED') {
        add('ITEM_NOT_APPROVED');
      } else if (!item.isActive) {
        add('ITEM_INACTIVE');
      }
    }

    const { quantity } = result;

    if (quantity === '') {
      add('QUANTITY_REQUIRED');
    } else if (!PLAIN_NUMBER.test(quantity)) {
      add('QUANTITY_INVALID');
    } else if (Number(quantity) <= 0) {
      add('QUANTITY_NOT_POSITIVE');
    } else if (!QUANTITY_PATTERN.test(quantity)) {
      add('QUANTITY_INVALID');
    } else if (
      item !== undefined &&
      (quantity.split('.')[1] ?? '').replace(/0+$/, '').length > item.unit.decimalPlaces
    ) {
      add('QUANTITY_DECIMALS', { refText: String(item.unit.decimalPlaces) });
    }

    const rate = result.rate === '' ? '0' : result.rate;

    if (result.rate === '') {
      add('RATE_MISSING');
    } else if (!QUOTATION_RATE_PATTERN.test(rate)) {
      add('RATE_INVALID');
    }

    if (result.remarks.length > BOQ_IMPORT_REMARKS_MAX) {
      add('REMARKS_TOO_LONG');
    }

    if (result.wbsCode !== '' && result.itemCode !== '') {
      const key = `${result.wbsCode}|${result.itemCode}`;
      const first = firstRowOf.get(key);

      if (first === undefined) {
        firstRowOf.set(key, input.rowNumber);
      } else {
        add('DUPLICATE_IN_FILE', { refRow: first });
      }
    }

    if (node !== undefined && item !== undefined && inDraft.has(`${node.id}|${item.id}`)) {
      add('ALREADY_IN_DRAFT');
    }

    let record: BoqImportRecord | null = null;

    if (
      node !== undefined &&
      item !== undefined &&
      !result.issues.some((issue) => issue.severity === 'error')
    ) {
      const amount = amountPaise(quantity, rate);

      if (amount >= MAX_PAISE) {
        add('AMOUNT_TOO_LARGE');
      } else {
        record = {
          wbsNodeId: node.id,
          itemId: item.id,
          quantity,
          rate,
          amount: money(amount),
          remarks: result.remarks === '' ? null : result.remarks,
        };
      }
    }

    result.status = record === null ? 'ERROR' : result.issues.length > 0 ? 'WARNING' : 'READY';

    return { result, record };
  });
}

export function summariseBoqRows(checked: readonly BoqImportChecked[]): BoqImportCheckResponse {
  const rows = checked.map((row) => row.result);

  return {
    rows,
    summary: {
      total: rows.length,
      ready: rows.filter((row) => row.status === 'READY').length,
      warning: rows.filter((row) => row.status === 'WARNING').length,
      error: rows.filter((row) => row.status === 'ERROR').length,
    },
  };
}
