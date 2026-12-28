'use client';

import type { WbsNodeResponse, WbsTemplateResponse } from '@uie/contracts';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { PageHeader } from '@/components/erp';
import { Button } from '@/components/ui/button';
import { terminology } from '@/config/terminology';
import { ActiveStatus } from '@/app/(app)/masters/_components/active-status';
import { StatusToggle } from '@/app/(app)/masters/_components/status-toggle';
import { WbsTreeTable } from '../../_components/wbs-tree-table';
import { WbsTemplateDialog } from '../wbs-template-dialog';

const t = terminology.wbsTemplates;

function headingOf(template: WbsTemplateResponse): string {
  return `${template.code} ${template.name}`;
}

export interface TemplateDetailClientProps {
  template: WbsTemplateResponse;
  items: WbsNodeResponse[];
}

export function TemplateDetailClient({ template, items }: TemplateDetailClientProps) {
  const router = useRouter();
  const [editOpen, setEditOpen] = useState(false);
  const { canManage, isActive } = template;

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title={headingOf(template)}
        subtitle={t.detailSubtitle}
        actions={
          <>
            <Button
              type="button"
              variant="outline"
              onClick={() => router.push('/planning/wbs-templates')}
            >
              {t.backToList}
            </Button>
            {canManage ? (
              <>
                <Button type="button" variant="outline" onClick={() => setEditOpen(true)}>
                  {terminology.actions.edit}
                </Button>
                <StatusToggle
                  isActive={isActive}
                  path={`/api/wbs-templates/${template.id}`}
                  labels={t}
                  onChanged={router.refresh}
                />
              </>
            ) : null}
            {canManage && isActive && items.length === 0 ? (
              <Button
                type="button"
                onClick={() => router.push(`/planning/wbs-templates/${template.id}/import`)}
              >
                {terminology.wbsImport.openImport}
              </Button>
            ) : null}
          </>
        }
      />
      <ActiveStatus isActive={isActive} />
      <WbsTreeTable
        items={items}
        canManage={canManage}
        canAdd={isActive}
        nodesPath={`/api/wbs-templates/${template.id}/nodes`}
        onChanged={router.refresh}
      />
      {editOpen ? (
        <WbsTemplateDialog
          open
          onOpenChange={setEditOpen}
          template={template}
          onSaved={router.refresh}
        />
      ) : null}
    </div>
  );
}
