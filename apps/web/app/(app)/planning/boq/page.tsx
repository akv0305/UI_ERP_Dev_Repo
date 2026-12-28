import {
  ApprovalRouteResponse,
  ProjectBoqResponse,
  WbsProjectOptionsResponse,
  WbsTreeResponse,
} from '@uie/contracts';
import { EmptyState, ErrorState, NotAuthorised } from '@/components/erp';
import { terminology } from '@/config/terminology';
import { apiGet } from '@/lib/api/server';
import { requirePermission } from '@/lib/auth/require-permission';
import { firstValue, type SearchParams } from '@/lib/list-params';
import { BoqClient, type BoqView } from './boq-client';

const t = terminology.boq;

export default async function BoqPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  if (!(await requirePermission('planning.boq.view'))) {
    return <NotAuthorised />;
  }

  const projects = await apiGet('/api/boq/projects', WbsProjectOptionsResponse);

  if (projects.kind === 'forbidden') {
    return <NotAuthorised />;
  }

  if (projects.kind !== 'ok') {
    return <ErrorState description={t.loadError} />;
  }

  if (projects.data.items.length === 0) {
    return <EmptyState title={t.noProjects} />;
  }

  const raw = await searchParams;
  const requested = firstValue(raw.projectId);
  // As on other project screens: the only project is chosen for the user.
  const only = projects.data.items.length === 1 ? projects.data.items[0] : undefined;
  const project = projects.data.items.find((item) => item.id === requested) ?? only;
  const projectOptions = projects.data.items.map((item) => ({
    value: item.id,
    label: item.label,
  }));

  if (project === undefined) {
    return (
      <BoqClient
        projectOptions={projectOptions}
        projectId=""
        nodes={[]}
        revision={null}
        view="draft"
        hasApproved={false}
        hasOpen={false}
        canManage={false}
        route={null}
      />
    );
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

  const { approved, open, canManage } = boq.data;
  const asked = firstValue(raw.view);
  const view: BoqView =
    open === null || (asked === 'approved' && approved !== null) ? 'approved' : 'draft';
  const revision = view === 'approved' ? approved : open;
  let route: ApprovalRouteResponse | null = null;

  if (revision !== null) {
    const result = await apiGet(
      `/api/boq-revisions/${revision.id}/approval-route`,
      ApprovalRouteResponse,
    );

    route = result.kind === 'ok' ? result.data : null;
  }

  return (
    <BoqClient
      projectOptions={projectOptions}
      projectId={project.id}
      nodes={tree.data.items}
      revision={revision}
      view={view}
      hasApproved={approved !== null}
      hasOpen={open !== null}
      canManage={canManage}
      route={route}
    />
  );
}
