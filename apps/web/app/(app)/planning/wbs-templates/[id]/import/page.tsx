import { WbsTemplateResponse } from '@uie/contracts';
import { ErrorState, NotAuthorised } from '@/components/erp';
import { terminology } from '@/config/terminology';
import { apiGet } from '@/lib/api/server';
import { requirePermission } from '@/lib/auth/require-permission';
import { WbsImportClient } from '../../../_components/wbs-import-client';

export default async function WbsTemplateImportPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  if (!(await requirePermission('planning.wbsTemplates.manage'))) {
    return <NotAuthorised />;
  }

  const { id } = await params;
  const template = await apiGet(
    `/api/wbs-templates/${encodeURIComponent(id)}`,
    WbsTemplateResponse,
  );

  if (template.kind === 'forbidden') {
    return <NotAuthorised />;
  }

  if (template.kind === 'notFound') {
    return <ErrorState description={terminology.wbsTemplates.notFound} />;
  }

  if (template.kind !== 'ok') {
    return <ErrorState description={terminology.wbsTemplates.loadError} />;
  }

  return (
    <WbsImportClient
      target={{ templateId: template.data.id }}
      targetLabel={`${template.data.code} ${template.data.name}`}
      backHref={`/planning/wbs-templates/${template.data.id}`}
    />
  );
}
