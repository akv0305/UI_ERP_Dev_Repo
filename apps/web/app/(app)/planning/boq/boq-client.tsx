'use client';

import {
  EDITABLE_BOQ_STATUSES,
  type ApprovalRouteResponse,
  type BoqRevisionResponse,
  type WbsNodeResponse,
} from '@uie/contracts';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import {
  ConfirmDialog,
  EmptyState,
  KeyValueGrid,
  PageHeader,
  StatusChip,
  type FieldOption,
} from '@/components/erp';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { terminology } from '@/config/terminology';
import { apiRequest } from '@/lib/api/client';
import { formatDateTime, formatINR } from '@/lib/format';
import * as toast from '@/lib/toast';
import { BoqActions } from './_components/boq-actions';
import { BoqApprovalRouteSection } from './_components/boq-approval-route-section';
import { BOQ_STATUS_KEYS, boqErrorMessage, revisionText } from './_components/boq-text';
import { BoqTreeTable } from './_components/boq-tree-table';

const t = terminology.boq;
const notSet = terminology.labels.notSet;
const SELECT_CLASS =
  'h-(--field-height) w-full rounded-md border border-input bg-surface px-2 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50';

export type BoqView = 'approved' | 'draft';

function boqHref(projectId: string, view?: BoqView): string {
  return `/planning/boq?projectId=${projectId}${view === undefined ? '' : `&view=${view}`}`;
}

export interface BoqClientProps {
  projectOptions: FieldOption[];
  /** Empty when no project is chosen yet. */
  projectId: string;
  nodes: WbsNodeResponse[];
  /** The revision on screen; null when the project has no BoQ. */
  revision: BoqRevisionResponse | null;
  view: BoqView;
  hasApproved: boolean;
  hasOpen: boolean;
  canManage: boolean;
  route: ApprovalRouteResponse | null;
}

export function BoqClient({
  projectOptions,
  projectId,
  nodes,
  revision,
  view,
  hasApproved,
  hasOpen,
  canManage,
  route,
}: BoqClientProps) {
  const router = useRouter();
  const [creating, setCreating] = useState(false);
  const [remarks, setRemarks] = useState('');

  const editable =
    canManage && revision !== null && EDITABLE_BOQ_STATUSES.includes(revision.status);
  const canCreate = canManage && projectId !== '' && !hasOpen;
  // Import goes into the draft, or starts revision 0.
  const canImport = canManage && projectId !== '' && (hasOpen ? editable : !hasApproved);
  const createLabel = hasApproved ? t.newRevision : t.createDraft;

  async function createDraft(): Promise<void> {
    setCreating(false);

    const result = await apiRequest('POST', `/api/projects/${projectId}/boq/draft`, { remarks });

    if (result.ok) {
      toast.success(t.draftCreated);
      setRemarks('');
      router.push(boqHref(projectId));
      router.refresh();
    } else {
      toast.error(boqErrorMessage(result.code));
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title={terminology.nav.boq}
        subtitle={t.subtitle}
        actions={
          <>
            {editable ? (
              <Button asChild variant="outline">
                <Link href={`/planning/boq/lines?projectId=${projectId}`}>{t.entryOpen}</Link>
              </Button>
            ) : null}
            {canImport ? (
              <Button asChild variant="outline">
                <Link href={`/planning/boq/import?projectId=${projectId}`}>
                  {terminology.boqImport.openImport}
                </Link>
              </Button>
            ) : null}
            {canCreate ? (
              <Button type="button" onClick={() => setCreating(true)}>
                {createLabel}
              </Button>
            ) : null}
            {revision === null || revision.status === 'APPROVED' ? null : (
              <BoqActions
                key={revision.id}
                revision={revision}
                canSubmit={editable}
                route={route}
              />
            )}
          </>
        }
      />
      <div className="flex flex-wrap items-end gap-3">
        <div className="w-full max-w-md space-y-1">
          <Label htmlFor="boq-project">{t.projectLabel}</Label>
          <select
            id="boq-project"
            className={SELECT_CLASS}
            value={projectId}
            onChange={(event) => router.push(boqHref(event.target.value))}
          >
            {projectId === '' ? <option value="">{t.chooseProject}</option> : null}
            {projectOptions.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </div>
        {hasApproved && hasOpen ? (
          <div className="flex gap-2" role="group" aria-label={t.viewLabel}>
            {(['approved', 'draft'] as const).map((option) => (
              <Button
                key={option}
                type="button"
                variant={view === option ? 'default' : 'outline'}
                aria-pressed={view === option}
                onClick={() => router.push(boqHref(projectId, option))}
              >
                {option === 'approved' ? t.viewApproved : t.viewDraft}
              </Button>
            ))}
          </div>
        ) : null}
      </div>

      {projectId === '' ? (
        <EmptyState title={t.chooseProjectHint} />
      ) : revision === null ? (
        <EmptyState title={t.empty} />
      ) : (
        <>
          <section className="rounded-lg border border-border bg-surface p-(--card-padding)">
            <KeyValueGrid
              columns={3}
              items={[
                { label: t.infoRevision, value: revisionText(revision.revisionNo) },
                {
                  label: t.infoStatus,
                  value: <StatusChip status={BOQ_STATUS_KEYS[revision.status]} />,
                },
                { label: t.infoTotal, value: formatINR(revision.subtotal) },
                { label: t.infoLines, value: revision.lines.length },
                {
                  label: t.infoSubmitted,
                  value:
                    revision.submittedAt === null
                      ? notSet
                      : `${revision.submittedBy?.displayName ?? notSet}, ${formatDateTime(revision.submittedAt)}`,
                },
                {
                  label: t.infoApproved,
                  value:
                    revision.approvedAt === null ? notSet : formatDateTime(revision.approvedAt),
                },
                { label: t.infoRemarks, value: revision.remarks ?? notSet },
              ]}
            />
          </section>
          <BoqApprovalRouteSection route={route} />
          <BoqTreeTable
            key={revision.id}
            nodes={nodes}
            revision={revision}
            editable={editable}
            onChanged={router.refresh}
          />
        </>
      )}

      {creating ? (
        <ConfirmDialog
          open
          onOpenChange={setCreating}
          title={createLabel}
          description={hasApproved ? t.newRevisionDescription : t.createDraftDescription}
          confirmLabel={createLabel}
          onConfirm={() => void createDraft()}
        >
          <div className="mt-3 space-y-1">
            <Label htmlFor="boq-draft-remarks">{t.infoRemarks}</Label>
            <Textarea
              id="boq-draft-remarks"
              rows={3}
              maxLength={500}
              value={remarks}
              onChange={(event) => setRemarks(event.target.value)}
            />
          </div>
        </ConfirmDialog>
      ) : null}
    </div>
  );
}
