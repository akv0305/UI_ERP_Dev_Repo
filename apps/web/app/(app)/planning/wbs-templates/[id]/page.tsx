import { WbsTemplateResponse, WbsTreeResponse } from '@uie/contracts';
import { ErrorState, NotAuthorised } from '@/components/erp';
import { terminology } from '@/config/terminology';
import { apiGet } from '@/lib/api/server';
import { requirePermission } from '@/lib/auth/require-permission';
import { TemplateDetailClient } from './template-detail-client';

export default async function WbsTemplatePage({ params }: { params: Promise<{ id: string }> }) {
  if (!(await requirePermission('planning.wbsTemplates.view'))) {
    return <NotAuthorised />;
  }

  const { id } = await params;
  const path = `/api/wbs-templates/${encodeURIComponent(id)}`;
  const [template, tree] = await Promise.all([
    apiGet(path, WbsTemplateResponse),
    apiGet(`${path}/nodes`, WbsTreeResponse),
  ]);

  if (template.kind === 'forbidden' || tree.kind === 'forbidden') {
    return <NotAuthorised />;
  }

  if (template.kind === 'notFound') {
    return <ErrorState description={terminology.wbsTemplates.notFound} />;
  }

  if (template.kind !== 'ok' || tree.kind !== 'ok') {
    return <ErrorState description={terminology.wbsTemplates.loadError} />;
  }

  return <TemplateDetailClient template={template.data} items={tree.data.items} />;
}
