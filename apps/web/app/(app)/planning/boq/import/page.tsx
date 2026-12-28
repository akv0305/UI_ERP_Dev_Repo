import { WbsProjectOptionsResponse } from '@uie/contracts';
import { ErrorState, NotAuthorised } from '@/components/erp';
import { terminology } from '@/config/terminology';
import { apiGet } from '@/lib/api/server';
import { requirePermission } from '@/lib/auth/require-permission';
import { firstValue, type SearchParams } from '@/lib/list-params';
import { BoqImportClient } from '../_components/boq-import-client';

export default async function BoqImportPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  if (!(await requirePermission('planning.boq.manage'))) {
    return <NotAuthorised />;
  }

  const projects = await apiGet('/api/boq/projects', WbsProjectOptionsResponse);

  if (projects.kind === 'forbidden') {
    return <NotAuthorised />;
  }

  if (projects.kind !== 'ok') {
    return <ErrorState description={terminology.boq.loadError} />;
  }

  const requested = firstValue((await searchParams).projectId);
  const project = projects.data.items.find((item) => item.id === requested);

  if (project === undefined) {
    return <ErrorState description={terminology.boq.projectNotFound} />;
  }

  // The API checks planning.boq.manage on this project and the revision status.
  return (
    <BoqImportClient
      projectId={project.id}
      targetLabel={project.label}
      backHref={`/planning/boq?projectId=${project.id}`}
    />
  );
}
