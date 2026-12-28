'use client';

import type { WbsNodeResponse } from '@uie/contracts';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { EmptyState, PageHeader, type FieldOption } from '@/components/erp';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { terminology } from '@/config/terminology';
import { apiRequest } from '@/lib/api/client';
import * as toast from '@/lib/toast';
import { wbsErrorMessage } from '../_components/wbs-text';
import { WbsTreeTable } from '../_components/wbs-tree-table';

const t = terminology.wbs;
const SELECT_CLASS =
  'h-(--field-height) w-full rounded-md border border-input bg-surface px-2 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50';

function projectHref(projectId: string): string {
  return `/planning/wbs?projectId=${projectId}`;
}

interface CopyDialogProps {
  projectId: string;
  templates: FieldOption[];
  onClose: () => void;
  onCopied: () => void;
}

function CopyTemplateDialog({ projectId, templates, onClose, onCopied }: CopyDialogProps) {
  const [templateId, setTemplateId] = useState('');
  const [busy, setBusy] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  async function copy(): Promise<void> {
    setBusy(true);
    setErrorMessage(null);

    const result = await apiRequest('POST', `/api/projects/${projectId}/wbs/copy-template`, {
      templateId,
    });

    setBusy(false);

    if (!result.ok) {
      setErrorMessage(wbsErrorMessage(result.code));
      return;
    }

    toast.success(t.copied);
    onClose();
    onCopied();
  }

  return (
    <Dialog open onOpenChange={(open) => (open ? undefined : onClose())}>
      <DialogContent>
        <div className="mb-3 space-y-1">
          <DialogTitle>{t.copyTitle}</DialogTitle>
          <DialogDescription className="text-sm text-muted-foreground">
            {t.copyDescription}
          </DialogDescription>
        </div>
        {errorMessage === null ? null : (
          <p role="alert" className="mb-3 text-sm text-danger">
            {errorMessage}
          </p>
        )}
        {templates.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t.noTemplates}</p>
        ) : (
          <div className="space-y-1">
            <Label htmlFor="wbs-copy-template">{t.templateLabel}</Label>
            <select
              id="wbs-copy-template"
              className={SELECT_CLASS}
              value={templateId}
              disabled={busy}
              onChange={(event) => setTemplateId(event.target.value)}
            >
              <option value="">{t.chooseTemplate}</option>
              {templates.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>
        )}
        <div className="mt-4 flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={onClose}>
            {terminology.actions.cancel}
          </Button>
          <Button type="button" disabled={templateId === '' || busy} onClick={() => void copy()}>
            {t.copy}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

export interface ProjectWbsClientProps {
  projectOptions: FieldOption[];
  /** Empty when no project is chosen yet. */
  projectId: string;
  items: WbsNodeResponse[];
  canManage: boolean;
  /** Active templates; null when the user may not view templates. */
  templates: FieldOption[] | null;
}

export function ProjectWbsClient({
  projectOptions,
  projectId,
  items,
  canManage,
  templates,
}: ProjectWbsClientProps) {
  const router = useRouter();
  const [copyOpen, setCopyOpen] = useState(false);
  const isEmpty = projectId !== '' && items.length === 0;

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title={terminology.nav.wbs}
        subtitle={t.subtitle}
        actions={
          canManage && isEmpty ? (
            <>
              {templates === null ? null : (
                <Button type="button" variant="outline" onClick={() => setCopyOpen(true)}>
                  {t.copyFromTemplate}
                </Button>
              )}
              <Button
                type="button"
                onClick={() => router.push(`/planning/wbs/import?projectId=${projectId}`)}
              >
                {terminology.wbsImport.openImport}
              </Button>
            </>
          ) : undefined
        }
      />
      <div className="max-w-md space-y-1">
        <Label htmlFor="wbs-project">{t.projectLabel}</Label>
        <select
          id="wbs-project"
          className={SELECT_CLASS}
          value={projectId}
          onChange={(event) => router.push(projectHref(event.target.value))}
        >
          {projectId === '' ? <option value="">{t.chooseProject}</option> : null}
          {projectOptions.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      </div>
      {projectId === '' ? (
        <EmptyState title={t.chooseProjectHint} />
      ) : (
        <WbsTreeTable
          key={projectId}
          items={items}
          canManage={canManage}
          canAdd
          nodesPath={`/api/projects/${projectId}/wbs/nodes`}
          onChanged={router.refresh}
        />
      )}
      {copyOpen && templates !== null ? (
        <CopyTemplateDialog
          projectId={projectId}
          templates={templates}
          onClose={() => setCopyOpen(false)}
          onCopied={router.refresh}
        />
      ) : null}
    </div>
  );
}
