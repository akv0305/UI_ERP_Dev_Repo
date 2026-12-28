import {
  PagedWbsTemplatesResponse,
  WbsProjectOptionsResponse,
  WbsTreeResponse,
} from '@uie/contracts';
import { EmptyState, ErrorState, NotAuthorised } from '@/components/erp';
import { terminology } from '@/config/terminology';
import { apiGet } from '@/lib/api/server';
import { getCurrentPermissions } from '@/lib/auth/permissions';
import { firstValue, type SearchParams } from '@/lib/list-params';
import { ProjectWbsClient } from './project-wbs-client';

const t = terminology.wbs;

export default async function WbsPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const permissions = await getCurrentPermissions();

  if (!permissions.includes('planning.wbs.view')) {
    return <NotAuthorised />;
  }

  const projects = await apiGet('/api/wbs/projects', WbsProjectOptionsResponse);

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
      <ProjectWbsClient
        projectOptions={projectOptions}
        projectId=""
        items={[]}
        canManage={false}
        templates={null}
      />
    );
  }

  const tree = await apiGet(`/api/projects/${project.id}/wbs`, WbsTreeResponse);

  if (tree.kind === 'forbidden') {
    return <NotAuthorised />;
  }

  if (tree.kind !== 'ok') {
    return <ErrorState description={t.loadError} />;
  }

  // Templates are only needed for "Copy from template", offered while the project has no WBS.
  let templates: { value: string; label: string }[] | null = null;

  if (
    tree.data.canManage &&
    tree.data.items.length === 0 &&
    permissions.includes('planning.wbsTemplates.view')
  ) {
    const list = await apiGet(
      '/api/wbs-templates?isActive=true&sortBy=name&pageSize=100',
      PagedWbsTemplatesResponse,
    );

    templates =
      list.kind === 'ok'
        ? list.data.items.map((item) => ({ value: item.id, label: `${item.code} ${item.name}` }))
        : null;
  }

  return (
    <ProjectWbsClient
      projectOptions={projectOptions}
      projectId={project.id}
      items={tree.data.items}
      canManage={tree.data.canManage}
      templates={templates}
    />
  );
}
