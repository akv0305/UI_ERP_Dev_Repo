'use client';

import {
  CreateWbsNodeRequest,
  UpdateWbsNodeRequest,
  WBS_CODE_PATTERN,
  type WbsNodeResponse,
} from '@uie/contracts';
import { useState } from 'react';
import { z } from 'zod';
import { FormLayout, TextField } from '@/components/erp';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { terminology } from '@/config/terminology';
import { apiRequest } from '@/lib/api/client';
import * as toast from '@/lib/toast';
import { wbsErrorMessage } from './wbs-text';

const t = terminology.wbs;
const required = terminology.validation.required;
const optionalText = z.string().trim().max(200);

/** Sort order is kept as text in the form; it is sent as a number. */
const fields = {
  name: z.string().trim().min(1, required).max(200),
  accountHead: optionalText,
  costType: optionalText,
  classification: optionalText,
  sortOrder: z
    .string()
    .trim()
    .regex(/^[0-9]{0,6}$/, t.invalidSortOrder),
};

const createSchema = z.object({
  code: z
    .string()
    .trim()
    .min(1, required)
    .refine((value) => WBS_CODE_PATTERN.test(value.toUpperCase()), t.invalidCode),
  ...fields,
});

const editSchema = z.object({ code: z.string(), ...fields });

type WbsNodeFormValues = z.infer<typeof editSchema>;

export interface WbsNodeDialogProps {
  onClose: () => void;
  /** API path of the tree's elements, for example /api/wbs-templates/<id>/nodes. */
  nodesPath: string;
  /** Present when editing. */
  node?: WbsNodeResponse;
  /** Present when adding a child; neither node nor parent = a level 1 element. */
  parent?: WbsNodeResponse;
  onSaved: () => void;
}

export function WbsNodeDialog({ onClose, nodesPath, node, parent, onSaved }: WbsNodeDialogProps) {
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const isEdit = node !== undefined;

  // Defaults are only read when the form mounts (the dialog is mounted per action).
  const [defaults] = useState<WbsNodeFormValues>(() => ({
    code: node?.code ?? '',
    name: node?.name ?? '',
    accountHead: node?.accountHead ?? '',
    costType: node?.costType ?? '',
    classification: node?.classification ?? '',
    sortOrder: node === undefined ? '' : String(node.sortOrder),
  }));

  async function handleSubmit(values: WbsNodeFormValues): Promise<void> {
    setErrorMessage(null);

    const text = {
      name: values.name,
      accountHead: values.accountHead,
      costType: values.costType,
      classification: values.classification,
      sortOrder: Number(values.sortOrder),
    };
    const checked = isEdit
      ? UpdateWbsNodeRequest.safeParse(text)
      : CreateWbsNodeRequest.safeParse({
          ...text,
          code: values.code,
          parentId: parent?.id ?? null,
        });

    if (!checked.success) {
      setErrorMessage(terminology.apiErrors.VALIDATION_ERROR);
      return;
    }

    const result = isEdit
      ? await apiRequest('PATCH', `${nodesPath}/${node.id}`, checked.data)
      : await apiRequest('POST', nodesPath, checked.data);

    if (!result.ok) {
      setErrorMessage(wbsErrorMessage(result.code));
      return;
    }

    toast.success(isEdit ? t.updated : t.created);
    onClose();
    onSaved();
  }

  const title = isEdit ? t.editTitle : parent === undefined ? t.addRootTitle : t.addChildTitle;
  const about = node ?? parent;

  return (
    <Dialog open onOpenChange={(open) => (open ? undefined : onClose())}>
      <DialogContent>
        <div className="mb-3 space-y-1">
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription className="text-sm text-muted-foreground">
            {about === undefined ? t.rootHint : `${about.code} ${about.name}`}
          </DialogDescription>
        </div>
        {errorMessage === null ? null : (
          <p role="alert" className="mb-3 text-sm text-danger">
            {errorMessage}
          </p>
        )}
        <FormLayout<WbsNodeFormValues>
          schema={isEdit ? editSchema : createSchema}
          defaultValues={defaults}
          onSubmit={handleSubmit}
          onCancel={onClose}
        >
          <div className="grid gap-4">
            <TextField<WbsNodeFormValues>
              name="code"
              label={t.fieldCode}
              description={isEdit ? t.codeFixedHint : t.codeHint}
              required={!isEdit}
              disabled={isEdit}
            />
            <TextField<WbsNodeFormValues> name="name" label={t.fieldName} required />
            <TextField<WbsNodeFormValues> name="accountHead" label={t.fieldAccountHead} />
            <TextField<WbsNodeFormValues> name="costType" label={t.fieldCostType} />
            <TextField<WbsNodeFormValues> name="classification" label={t.fieldClassification} />
            <TextField<WbsNodeFormValues>
              name="sortOrder"
              label={t.fieldSortOrder}
              description={t.sortOrderHint}
            />
          </div>
        </FormLayout>
      </DialogContent>
    </Dialog>
  );
}
