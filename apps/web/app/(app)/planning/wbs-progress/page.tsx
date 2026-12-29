import { WbsProgressResponse, WbsProjectOptionsResponse } from '@uie/contracts';
import { EmptyState, ErrorState, NotAuthorised } from '@/components/erp';
import { terminology } from '@/config/terminology';
import { apiGet } from '@/lib/api/server';
import { getCurrentPermissions } from '@/lib/auth/permissions';
import { firstValue, type SearchParams } from '@/lib/list-params';
import { WbsProgressClient } from './wbs-progress-client';

const t = terminology.wbsProgress;

export default async function WbsProgressPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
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
    return <EmptyState title={terminology.wbs.noProjects} />;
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
    return <WbsProgressClient projectOptions={projectOptions} projectId="" progress={null} />;
  }

  const progress = await apiGet(`/api/projects/${project.id}/wbs/progress`, WbsProgressResponse);

  if (progress.kind === 'forbidden') {
    return <NotAuthorised />;
  }

  if (progress.kind !== 'ok') {
    return <ErrorState description={t.loadError} />;
  }

  return (
    <WbsProgressClient
      projectOptions={projectOptions}
      projectId={project.id}
      progress={progress.data}
    />
  );
}
