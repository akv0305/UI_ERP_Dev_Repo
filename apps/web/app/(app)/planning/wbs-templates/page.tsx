import { PagedWbsTemplatesResponse, WbsTemplateListQuery } from '@uie/contracts';
import { ErrorState, NotAuthorised } from '@/components/erp';
import { terminology } from '@/config/terminology';
import { apiGet } from '@/lib/api/server';
import { getCurrentPermissions } from '@/lib/auth/permissions';
import { buildQueryString, firstValue, type SearchParams } from '@/lib/list-params';
import { WbsTemplatesListClient } from './wbs-templates-list-client';

export default async function WbsTemplatesPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const permissions = await getCurrentPermissions();

  if (!permissions.includes('planning.wbsTemplates.view')) {
    return <NotAuthorised />;
  }

  const raw = await searchParams;
  const parsed = WbsTemplateListQuery.safeParse({
    page: firstValue(raw.page),
    pageSize: firstValue(raw.pageSize),
    search: firstValue(raw.search) || undefined,
    isActive: firstValue(raw.isActive) || undefined,
    sortBy: firstValue(raw.sortBy),
    sortDir: firstValue(raw.sortDir),
  });
  const query = parsed.success ? parsed.data : WbsTemplateListQuery.parse({});
  const result = await apiGet(
    `/api/wbs-templates?${buildQueryString(query)}`,
    PagedWbsTemplatesResponse,
  );

  if (result.kind === 'forbidden') {
    return <NotAuthorised />;
  }

  if (result.kind !== 'ok') {
    return <ErrorState description={terminology.wbsTemplates.loadError} />;
  }

  return (
    <WbsTemplatesListClient
      data={result.data}
      query={query}
      canManage={permissions.includes('planning.wbsTemplates.manage')}
    />
  );
}
