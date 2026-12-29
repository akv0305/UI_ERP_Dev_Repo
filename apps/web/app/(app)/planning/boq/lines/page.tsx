import {
  EDITABLE_BOQ_STATUSES,
  ProjectBoqResponse,
  WbsProjectOptionsResponse,
  WbsTreeResponse,
} from '@uie/contracts';
import { EmptyState, ErrorState, NotAuthorised } from '@/components/erp';
import { terminology } from '@/config/terminology';
import { apiGet } from '@/lib/api/server';
import { requirePermission } from '@/lib/auth/require-permission';
import { firstValue, type SearchParams } from '@/lib/list-params';
import { BoqLinesEntryClient } from './boq-lines-entry-client';

const t = terminology.boq;

/** Table entry of BoQ lines: a second way to add lines to the open revision (tree screen unchanged). */
export default async function BoqLinesPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  if (!(await requirePermission('planning.boq.manage'))) {
    return <NotAuthorised />;
  }

  const raw = await searchParams;
  const projectId = firstValue(raw.projectId);
  const projects = await apiGet('/api/boq/projects', WbsProjectOptionsResponse);

  if (projects.kind === 'forbidden') {
    return <NotAuthorised />;
  }

  if (projects.kind !== 'ok') {
    return <ErrorState description={t.loadError} />;
  }

  const project = projects.data.items.find((item) => item.id === projectId);

  if (project === undefined) {
    return <EmptyState title={t.chooseProjectHint} />;
  }

  const [boq, tree] = await Promise.all([
    apiGet(`/api/projects/${project.id}/boq`, ProjectBoqResponse),
    apiGet(`/api/projects/${project.id}/boq/wbs`, WbsTreeResponse),
  ]);

  if (boq.kind === 'forbidden' || tree.kind === 'forbidden') {
    return <NotAuthorised />;
  }

  if (boq.kind !== 'ok' || tree.kind !== 'ok') {
    return <ErrorState description={t.loadError} />;
  }

  const { open, canManage } = boq.data;

  if (!canManage || open === null || !EDITABLE_BOQ_STATUSES.includes(open.status)) {
    return <EmptyState title={t.entryNoDraft} />;
  }

  return (
    <BoqLinesEntryClient
      projectId={project.id}
      projectLabel={project.label}
      revisionId={open.id}
      nodes={tree.data.items}
    />
  );
}
