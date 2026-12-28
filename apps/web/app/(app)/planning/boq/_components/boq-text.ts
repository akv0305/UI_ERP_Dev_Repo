import type { BoqLineResponse, BoqRevisionStatus } from '@uie/contracts';
import type { StatusKey } from '@/components/erp';
import { terminology } from '@/config/terminology';
import { messageForApiError } from '@/lib/api/client';

const t = terminology.boq;

export const BOQ_STATUS_KEYS: Record<BoqRevisionStatus, StatusKey> = {
  DRAFT: 'draft',
  SUBMITTED: 'pendingApproval',
  APPROVED: 'approved',
  REJECTED: 'rejected',
  SUPERSEDED: 'revised',
};

/** BoQ wording first; shared API messages otherwise. */
export function boqErrorMessage(code: string | undefined): string {
  const own = t.apiErrors as Record<string, string>;

  return (code !== undefined ? own[code] : undefined) ?? messageForApiError(code);
}

export function revisionText(revisionNo: number): string {
  return `${t.revisionPrefix}${revisionNo}`;
}

export function boqItemText(item: BoqLineResponse['item']): string {
  const name = item.size === null ? item.description : `${item.description}, ${item.size}`;

  return `${item.code}  ${name}`;
}

export function boqNodeText(node: { code: string; name: string }): string {
  return `${node.code}  ${node.name}`;
}
