'use client';

import { APPROVAL_DOCUMENT_TYPES, type ApprovalDocumentType } from '@uie/contracts';
import { useRouter } from 'next/navigation';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { terminology } from '@/config/terminology';
import { newWorkflowPath } from './approval-matrix-text';

const t = terminology.approvalMatrix;

/** Which document a new workflow is for; the page reloads with that document's companies. */
export function DocumentTypeSelect({ value }: { value: ApprovalDocumentType }) {
  const router = useRouter();

  return (
    <div className="max-w-xs space-y-1">
      <Label htmlFor="workflow-document-type">{t.fieldDocumentType}</Label>
      <Select
        value={value}
        onValueChange={(next) => router.replace(newWorkflowPath(next as ApprovalDocumentType))}
      >
        <SelectTrigger id="workflow-document-type">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {APPROVAL_DOCUMENT_TYPES.map((type) => (
            <SelectItem key={type} value={type}>
              {t.documentTypes[type]}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}
