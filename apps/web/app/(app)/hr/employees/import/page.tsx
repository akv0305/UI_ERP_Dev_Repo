import { EmployeeFormOptionsResponse } from '@uie/contracts';
import { EmptyState, ErrorState, NotAuthorised } from '@/components/erp';
import { terminology } from '@/config/terminology';
import { apiGet } from '@/lib/api/server';
import { requirePermission } from '@/lib/auth/require-permission';
import { EmployeeImportClient } from './employee-import-client';

export default async function EmployeeImportPage() {
  if (!(await requirePermission('hr.employees.manage'))) {
    return <NotAuthorised />;
  }

  // Companies where the user holds hr.employees.manage, sorted by code (OQ-161, OQ-145);
  // designations are the active ones, the only valid picks (OQ-156).
  const options = await apiGet('/api/employees/form-options', EmployeeFormOptionsResponse);

  if (options.kind === 'forbidden') {
    return <NotAuthorised />;
  }

  if (options.kind !== 'ok') {
    return <ErrorState description={terminology.employees.optionsUnavailable} />;
  }

  if (options.data.companies.length === 0) {
    return <EmptyState title={terminology.employees.noCompanies} />;
  }

  return (
    <EmployeeImportClient
      companyOptions={options.data.companies.map((c) => ({ value: c.id, label: c.label }))}
      designationOptions={options.data.designations.map((d) => ({ value: d.id, label: d.label }))}
    />
  );
}
