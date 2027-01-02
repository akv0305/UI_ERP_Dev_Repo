import {
  ApprovalDocumentType,
  ApprovalWorkflowFormOptionsResponse,
  ApprovalWorkflowListResponse,
} from '@uie/contracts';
import { ErrorState, NotAuthorised, PageHeader } from '@/components/erp';
import { terminology } from '@/config/terminology';
import { apiGet } from '@/lib/api/server';
import { requirePermission } from '@/lib/auth/require-permission';
import { scopeLabel } from '../_components/approval-matrix-text';
import { DocumentTypeSelect } from '../_components/document-type-select';
import { WorkflowForm, type WorkflowFormMode } from '../workflow-form';

type SearchParams = Promise<{
  workflowId?: string | string[];
  documentType?: string | string[];
}>;

export default async function EditApprovalWorkflowPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const t = terminology.approvalMatrix;

  if (!(await requirePermission('administration.approvalMatrix.manage'))) {
    return <NotAuthorised />;
  }

  const params = await searchParams;
  const workflowId = typeof params.workflowId === 'string' ? params.workflowId : undefined;

  const [list, options] = await Promise.all([
    apiGet('/api/approval-workflows', ApprovalWorkflowListResponse),
    apiGet('/api/approval-workflows/form-options', ApprovalWorkflowFormOptionsResponse),
  ]);

  if (list.kind === 'forbidden' || options.kind === 'forbidden') {
    return <NotAuthorised />;
  }

  if (list.kind !== 'ok') {
    return <ErrorState description={t.loadError} />;
  }

  if (options.kind !== 'ok') {
    return <ErrorState description={t.optionsUnavailable} />;
  }

  const current = list.data.items;
  // Only a current version can be edited; saving it creates the next version (OQ-96, OQ-123).
  const workflow =
    workflowId === undefined ? undefined : current.find((item) => item.id === workflowId);

  if (workflowId !== undefined && workflow === undefined) {
    return <ErrorState description={t.notCurrent} />;
  }

  const requested = ApprovalDocumentType.safeParse(params.documentType);
  const documentType =
    workflow?.documentType ?? (requested.success ? requested.data : 'PURCHASE_ORDER');
  // "All companies" and overrides are separate for each document.
  const sameDocument = current.filter((item) => item.documentType === documentType);
  const hasAllCompanies = sameDocument.some((item) => item.company === null);
  const mode: WorkflowFormMode =
    workflow !== undefined ? 'edit' : hasAllCompanies ? 'override' : 'all';
  const taken = new Set(
    sameDocument.flatMap((item) => (item.company === null ? [] : [item.company.id])),
  );
  const freeCompanies = options.data.companies.filter((company) => !taken.has(company.id));

  if (mode === 'override' && freeCompanies.length === 0) {
    return (
      <div className="flex flex-col gap-4">
        <DocumentTypeSelect value={documentType} />
        <ErrorState description={t.noCompaniesLeft} />
      </div>
    );
  }

  const title = mode === 'edit' ? t.editTitle : mode === 'all' ? t.newTitle : t.newOverrideTitle;
  const subtitle =
    workflow === undefined
      ? undefined
      : `${t.documentTypes[workflow.documentType]} · ${scopeLabel(workflow.company)} · ${t.infoVersion} ${workflow.version}`;

  return (
    <div className="flex flex-col gap-4">
      <PageHeader title={title} subtitle={subtitle} />
      {mode === 'edit' ? null : <DocumentTypeSelect value={documentType} />}
      <WorkflowForm
        key={documentType}
        documentType={documentType}
        mode={mode}
        workflow={workflow}
        roles={options.data.roles}
        companies={freeCompanies}
      />
    </div>
  );
}
