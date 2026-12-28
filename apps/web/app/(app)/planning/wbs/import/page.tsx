import { WbsProjectOptionsResponse } from '@uie/contracts';
import { ErrorState, NotAuthorised } from '@/components/erp';
import { terminology } from '@/config/terminology';
import { apiGet } from '@/lib/api/server';
import { requirePermission } from '@/lib/auth/require-permission';
import { firstValue, type SearchParams } from '@/lib/list-params';
import { WbsImportClient } from '../../_components/wbs-import-client';

export default async function ProjectWbsImportPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  if (!(await requirePermission('planning.wbs.manage'))) {
    return <NotAuthorised />;
  }

  const projects = await apiGet('/api/wbs/projects', WbsProjectOptionsResponse);

  if (projects.kind === 'forbidden') {
    return <NotAuthorised />;
  }

  if (projects.kind !== 'ok') {
    return <ErrorState description={terminology.wbs.loadError} />;
  }

  const requested = firstValue((await searchParams).projectId);
  const project = projects.data.items.find((item) => item.id === requested);

  if (project === undefined) {
    return <ErrorState description={terminology.wbs.projectNotFound} />;
  }

  // The API checks planning.wbs.manage on this project and that it has no WBS yet.
  return (
    <WbsImportClient
      target={{ projectId: project.id }}
      targetLabel={project.label}
      backHref={`/planning/wbs?projectId=${project.id}`}
    />
  );
}
