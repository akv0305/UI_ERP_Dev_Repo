'use client';

import { MAX_WBS_LEVEL, type WbsNodeResponse } from '@uie/contracts';
import { ChevronDown, ChevronRight } from 'lucide-react';
import { useMemo, useState } from 'react';
import { EmptyState } from '@/components/erp';
import { Button } from '@/components/ui/button';
import { terminology } from '@/config/terminology';
import { parentIdsOf, visibleRows } from '@/lib/wbs-tree';
import { ActiveStatus } from '@/app/(app)/masters/_components/active-status';
import { StatusToggle } from '@/app/(app)/masters/_components/status-toggle';
import { WbsNodeDialog } from './wbs-node-dialog';

const t = terminology.wbs;

/** Which dialog is open: nothing, a level 1 element, a child of `parent`, or an edit of `node`. */
type DialogState = null | { node?: WbsNodeResponse; parent?: WbsNodeResponse };

export interface WbsTreeTableProps {
  items: WbsNodeResponse[];
  canManage: boolean;
  /** False when the template or project is inactive: nothing can be added then. */
  canAdd: boolean;
  /** API path of the tree's elements, for example /api/wbs-templates/<id>/nodes. */
  nodesPath: string;
  onChanged: () => void;
}

export function WbsTreeTable({
  items,
  canManage,
  canAdd,
  nodesPath,
  onChanged,
}: WbsTreeTableProps) {
  const [collapsed, setCollapsed] = useState<ReadonlySet<string>>(new Set());
  const [dialog, setDialog] = useState<DialogState>(null);
  const parents = useMemo(() => parentIdsOf(items), [items]);
  const rows = visibleRows(items, collapsed);

  function toggle(id: string): void {
    setCollapsed((current) => {
      const next = new Set(current);

      if (!next.delete(id)) {
        next.add(id);
      }

      return next;
    });
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        {canManage && canAdd ? (
          <Button type="button" onClick={() => setDialog({})}>
            {t.addRoot}
          </Button>
        ) : null}
        {parents.size > 0 ? (
          <>
            <Button type="button" variant="outline" onClick={() => setCollapsed(new Set())}>
              {t.expandAll}
            </Button>
            <Button type="button" variant="outline" onClick={() => setCollapsed(parents)}>
              {t.collapseAll}
            </Button>
          </>
        ) : null}
      </div>

      {items.length === 0 ? (
        <EmptyState title={t.empty} />
      ) : (
        <div className="overflow-auto rounded-md border border-border">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border text-left text-muted-foreground">
                <th className="px-3 py-2 font-medium">{t.columnCode}</th>
                <th className="px-3 py-2 font-medium">{t.columnLevel}</th>
                <th className="px-3 py-2 font-medium">{t.columnName}</th>
                <th className="px-3 py-2 font-medium">{t.fieldAccountHead}</th>
                <th className="px-3 py-2 font-medium">{t.fieldCostType}</th>
                <th className="px-3 py-2 font-medium">{t.fieldClassification}</th>
                <th className="px-3 py-2 font-medium">{terminology.masters.columnStatus}</th>
                {canManage ? <th className="px-3 py-2" /> : null}
              </tr>
            </thead>
            <tbody>
              {rows.map((node) => (
                <tr key={node.id} className="border-b border-border align-top last:border-0">
                  <td className="whitespace-nowrap px-3 py-2">
                    <div
                      className="flex items-center gap-1"
                      style={{ paddingLeft: `${(node.level - 1) * 1.25}rem` }}
                    >
                      {parents.has(node.id) ? (
                        <button
                          type="button"
                          className="rounded-sm p-0.5 hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                          aria-expanded={!collapsed.has(node.id)}
                          aria-label={`${collapsed.has(node.id) ? t.expand : t.collapse} ${node.code}`}
                          onClick={() => toggle(node.id)}
                        >
                          {collapsed.has(node.id) ? (
                            <ChevronRight className="size-4" aria-hidden />
                          ) : (
                            <ChevronDown className="size-4" aria-hidden />
                          )}
                        </button>
                      ) : (
                        <span className="inline-block size-5" />
                      )}
                      <span className="font-medium text-foreground">{node.code}</span>
                    </div>
                  </td>
                  <td className="px-3 py-2">{node.level}</td>
                  <td className="min-w-64 px-3 py-2">{node.name}</td>
                  <td className="px-3 py-2">{node.accountHead}</td>
                  <td className="px-3 py-2">{node.costType}</td>
                  <td className="px-3 py-2">{node.classification}</td>
                  <td className="px-3 py-2">
                    <ActiveStatus isActive={node.isActive} />
                  </td>
                  {canManage ? (
                    <td className="px-3 py-2">
                      <div className="flex justify-end gap-2">
                        {canAdd && node.isActive && node.level < MAX_WBS_LEVEL ? (
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => setDialog({ parent: node })}
                          >
                            {t.addChild}
                          </Button>
                        ) : null}
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => setDialog({ node })}
                        >
                          {terminology.actions.edit}
                        </Button>
                        <StatusToggle
                          isActive={node.isActive}
                          path={`${nodesPath}/${node.id}`}
                          labels={t}
                          onChanged={onChanged}
                        />
                      </div>
                    </td>
                  ) : null}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {dialog === null ? null : (
        <WbsNodeDialog
          nodesPath={nodesPath}
          node={dialog.node}
          parent={dialog.parent}
          onClose={() => setDialog(null)}
          onSaved={onChanged}
        />
      )}
    </div>
  );
}
