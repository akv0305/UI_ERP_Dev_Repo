'use client';

import { AddBoqLineRequest, type BoqLineResponse, type WbsNodeResponse } from '@uie/contracts';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { terminology } from '@/config/terminology';
import { apiRequest } from '@/lib/api/client';
import * as toast from '@/lib/toast';
import { BoqItemPicker } from './boq-item-picker';
import { boqErrorMessage, boqItemText, boqNodeText } from './boq-text';

const t = terminology.boq;

export interface BoqLineDialogProps {
  revisionId: string;
  node: WbsNodeResponse;
  /** Absent when adding. */
  line?: BoqLineResponse;
  onClose: () => void;
  onSaved: () => void;
}

export function BoqLineDialog({ revisionId, node, line, onClose, onSaved }: BoqLineDialogProps) {
  const [item, setItem] = useState(
    line === undefined
      ? null
      : {
          id: line.item.id,
          label: boqItemText(line.item),
          unitCode: line.item.unitCode,
          decimalPlaces: line.item.decimalPlaces,
        },
  );
  const [quantity, setQuantity] = useState(line?.quantity ?? '');
  const [rate, setRate] = useState(line?.rate ?? '');
  const [remarks, setRemarks] = useState(line?.remarks ?? '');
  const [busy, setBusy] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  async function save(): Promise<void> {
    setErrorMessage(null);

    if (item === null) {
      setErrorMessage(terminology.validation.selectItem);
      return;
    }

    const body = { wbsNodeId: node.id, itemId: item.id, quantity, rate, remarks };
    const checked = AddBoqLineRequest.safeParse(body);

    if (!checked.success) {
      const field = checked.error.issues[0]?.path[0];

      setErrorMessage(
        field === 'quantity'
          ? terminology.validation.invalidQuantity
          : field === 'rate'
            ? t.invalidRate
            : terminology.apiErrors.VALIDATION_ERROR,
      );
      return;
    }

    if ((quantity.trim().split('.')[1] ?? '').replace(/0+$/, '').length > item.decimalPlaces) {
      setErrorMessage(`${t.tooManyDecimals} ${item.decimalPlaces}`);
      return;
    }

    setBusy(true);
    const base = `/api/boq-revisions/${revisionId}/lines`;
    const result =
      line === undefined
        ? await apiRequest('POST', base, checked.data)
        : await apiRequest('PATCH', `${base}/${line.id}`, checked.data);
    setBusy(false);

    if (!result.ok) {
      setErrorMessage(boqErrorMessage(result.code));
      return;
    }

    toast.success(line === undefined ? t.lineAdded : t.lineUpdated);
    onSaved();
    onClose();
  }

  return (
    <Dialog open onOpenChange={(open) => (open ? undefined : onClose())}>
      <DialogContent>
        <div className="mb-3 space-y-1">
          <DialogTitle>{line === undefined ? t.addLineTitle : t.editLineTitle}</DialogTitle>
          <DialogDescription className="text-sm text-muted-foreground">
            {boqNodeText(node)}
          </DialogDescription>
        </div>
        {errorMessage === null ? null : (
          <p role="alert" className="mb-3 text-sm text-danger">
            {errorMessage}
          </p>
        )}
        <div className="flex flex-col gap-3">
          <div className="space-y-1">
            <Label htmlFor="boq-line-item">{t.columnItem}</Label>
            <BoqItemPicker
              id="boq-line-item"
              value={item?.id ?? ''}
              selectedLabel={item?.label ?? null}
              onSelect={setItem}
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <Label htmlFor="boq-line-quantity">
                {item === null ? t.columnQuantity : `${t.columnQuantity} (${item.unitCode})`}
              </Label>
              <Input
                id="boq-line-quantity"
                inputMode="decimal"
                value={quantity}
                onChange={(event) => setQuantity(event.target.value)}
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="boq-line-rate">{t.columnRate}</Label>
              <Input
                id="boq-line-rate"
                inputMode="decimal"
                value={rate}
                onChange={(event) => setRate(event.target.value)}
              />
            </div>
          </div>
          <div className="space-y-1">
            <Label htmlFor="boq-line-remarks">{t.columnRemarks}</Label>
            <Input
              id="boq-line-remarks"
              maxLength={500}
              value={remarks}
              onChange={(event) => setRemarks(event.target.value)}
            />
          </div>
        </div>
        <div className="mt-4 flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={onClose}>
            {terminology.actions.cancel}
          </Button>
          <Button type="button" disabled={busy} onClick={() => void save()}>
            {terminology.actions.save}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
