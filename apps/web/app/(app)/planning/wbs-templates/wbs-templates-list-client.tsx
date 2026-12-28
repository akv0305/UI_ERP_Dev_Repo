'use client';

import type {
  PagedWbsTemplatesResponse,
  WbsTemplateListQuery,
  WbsTemplateResponse,
} from '@uie/contracts';
import { useState } from 'react';
import {
  DataTable,
  FilterBar,
  PageHeader,
  type DataTableColumn,
  type FilterField,
} from '@/components/erp';
import { Button } from '@/components/ui/button';
import { terminology } from '@/config/terminology';
import { ALL_VALUE } from '@/lib/list-params';
import { ACTIVE_FILTER_OPTIONS, ActiveStatus } from '@/app/(app)/masters/_components/active-status';
import { StatusToggle } from '@/app/(app)/masters/_components/status-toggle';
import { useMasterList } from '@/app/(app)/masters/_components/use-master-list';
import { WbsTemplateDialog } from './wbs-template-dialog';

const t = terminology.wbsTemplates;

const SORTABLE: Record<string, WbsTemplateListQuery['sortBy']> = {
  code: 'code',
  name: 'name',
};

const columns: DataTableColumn<WbsTemplateResponse>[] = [
  { accessorKey: 'code', header: t.columnCode },
  { accessorKey: 'name', header: t.columnName },
  {
    id: 'status',
    header: terminology.masters.columnStatus,
    enableSorting: false,
    cell: ({ row }) => <ActiveStatus isActive={row.original.isActive} />,
  },
];

export interface WbsTemplatesListClientProps {
  data: PagedWbsTemplatesResponse;
  query: WbsTemplateListQuery;
  canManage: boolean;
}

export function WbsTemplatesListClient({ data, query, canManage }: WbsTemplatesListClientProps) {
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<WbsTemplateResponse | undefined>(undefined);
  const list = useMasterList({
    basePath: '/planning/wbs-templates',
    query,
    initialFilters: {
      search: query.search ?? '',
      isActive: query.isActive ?? ALL_VALUE,
    },
    sortable: SORTABLE,
    defaultSortBy: 'code',
  });

  function openDialog(template?: WbsTemplateResponse): void {
    setEditing(template);
    setDialogOpen(true);
  }

  const filterFields: FilterField[] = [
    { key: 'search', label: t.searchLabel, type: 'text' },
    {
      key: 'isActive',
      label: terminology.masters.statusFilter,
      type: 'select',
      options: ACTIVE_FILTER_OPTIONS,
    },
  ];

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title={terminology.nav.wbsTemplates}
        subtitle={t.subtitle}
        actions={
          canManage ? (
            <Button type="button" onClick={() => openDialog()}>
              {t.newTemplate}
            </Button>
          ) : undefined
        }
      />
      <FilterBar
        fields={filterFields}
        value={list.filters}
        onChange={list.handleFilterChange}
        onReset={list.handleReset}
      />
      <DataTable
        columns={columns}
        data={data.items}
        totalRows={data.total}
        page={data.page}
        pageSize={data.pageSize}
        sorting={list.sorting}
        onPageChange={(page) => list.navigate({ page })}
        onPageSizeChange={(pageSize) => list.navigate({ pageSize, page: 1 })}
        onSortingChange={list.handleSortingChange}
        onRowClick={(template) => list.router.push(`/planning/wbs-templates/${template.id}`)}
        rowActions={
          canManage
            ? (template) =>
                template.canManage ? (
                  <div className="flex items-center gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => openDialog(template)}
                    >
                      {terminology.actions.edit}
                    </Button>
                    <StatusToggle
                      isActive={template.isActive}
                      path={`/api/wbs-templates/${template.id}`}
                      labels={t}
                      onChanged={list.router.refresh}
                    />
                  </div>
                ) : null
            : undefined
        }
      />
      {canManage ? (
        <WbsTemplateDialog
          key={editing?.id ?? 'new'}
          open={dialogOpen}
          onOpenChange={setDialogOpen}
          template={editing}
          onSaved={list.router.refresh}
        />
      ) : null}
    </div>
  );
}
