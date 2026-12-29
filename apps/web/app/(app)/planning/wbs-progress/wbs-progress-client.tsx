'use client';

import type { WbsProgressResponse } from '@uie/contracts';
import { useRouter } from 'next/navigation';
import { EmptyState, PageHeader, type FieldOption } from '@/components/erp';
import { Label } from '@/components/ui/label';
import { terminology } from '@/config/terminology';
import { WbsProgressTable } from './wbs-progress-table';

const t = terminology.wbsProgress;
const SELECT_CLASS =
  'h-(--field-height) w-full rounded-md border border-input bg-surface px-2 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50';

export interface WbsProgressClientProps {
  projectOptions: FieldOption[];
  /** Empty when no project is chosen yet. */
  projectId: string;
  progress: WbsProgressResponse | null;
}

export function WbsProgressClient({ projectOptions, projectId, progress }: WbsProgressClientProps) {
  const router = useRouter();

  return (
    <div className="flex flex-col gap-4">
      <PageHeader title={terminology.nav.wbsProgress} subtitle={t.subtitle} />
      <div className="max-w-md space-y-1">
        <Label htmlFor="wbs-progress-project">{terminology.wbs.projectLabel}</Label>
        <select
          id="wbs-progress-project"
          className={SELECT_CLASS}
          value={projectId}
          onChange={(event) =>
            router.push(`/planning/wbs-progress?projectId=${event.target.value}`)
          }
        >
          {projectId === '' ? <option value="">{terminology.wbs.chooseProject}</option> : null}
          {projectOptions.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      </div>
      {progress === null ? (
        <EmptyState title={t.chooseProjectHint} />
      ) : progress.nodes.length === 0 ? (
        <EmptyState title={terminology.wbs.empty} />
      ) : (
        <>
          {progress.hasApprovedBoq ? null : (
            <p className="text-sm text-muted-foreground">{t.noApprovedBoq}</p>
          )}
          <WbsProgressTable key={projectId} nodes={progress.nodes} />
        </>
      )}
    </div>
  );
}
