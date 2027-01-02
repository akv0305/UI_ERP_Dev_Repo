import { APPROVAL_DOCUMENT_TYPES, ApprovalWorkflowListResponse } from '@uie/contracts';
import Link from 'next/link';
import { ErrorState, NotAuthorised, PageHeader } from '@/components/erp';
import { Button } from '@/components/ui/button';
import { terminology } from '@/config/terminology';
import { apiGet } from '@/lib/api/server';
import { getCurrentPermissions } from '@/lib/auth/permissions';
import { newWorkflowPath } from './_components/approval-matrix-text';
import { WorkflowCard } from './_components/workflow-card';

export default async function ApprovalMatrixPage() {
  const t = terminology.approvalMatrix;
  const permissions = await getCurrentPermissions();

  if (!permissions.includes('administration.approvalMatrix.view')) {
    return <NotAuthorised />;
  }

  const result = await apiGet('/api/approval-workflows', ApprovalWorkflowListResponse);

  if (result.kind === 'forbidden') {
    return <NotAuthorised />;
  }

  if (result.kind !== 'ok') {
    return <ErrorState description={t.loadError} />;
  }

  const canManage = permissions.includes('administration.approvalMatrix.manage');
  const workflows = result.data.items;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={terminology.nav.approvalMatrix} subtitle={t.docSubtitle} />
      {/* One section per document: each has its own ladder, overrides and button. */}
      {APPROVAL_DOCUMENT_TYPES.map((documentType) => {
        const section = t.docSections[documentType];
        const items = workflows.filter((workflow) => workflow.documentType === documentType);
        const hasAllCompanies = items.some((workflow) => workflow.company === null);

        return (
          <section key={documentType} className="flex flex-col gap-4">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
              <div className="space-y-1">
                <h2 className="text-lg font-semibold text-foreground">{section.title}</h2>
                <p className="text-sm text-muted-foreground">{section.hint}</p>
              </div>
              {canManage ? (
                <Button asChild variant={hasAllCompanies ? 'outline' : 'default'}>
                  <Link href={newWorkflowPath(documentType)}>
                    {hasAllCompanies ? t.docAddOverride : section.setUp}
                  </Link>
                </Button>
              ) : null}
            </div>
            {items.length === 0 ? (
              <p className="rounded-lg border border-border bg-surface p-(--card-padding) text-sm text-muted-foreground">
                {section.empty}
              </p>
            ) : (
              items.map((workflow) => (
                <WorkflowCard key={workflow.id} workflow={workflow} canManage={canManage} />
              ))
            )}
          </section>
        );
      })}
    </div>
  );
}
