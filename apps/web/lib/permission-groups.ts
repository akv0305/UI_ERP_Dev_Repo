import { ALL_PERMISSIONS, type Permission } from '@uie/contracts';
import { navigation, type NavigationLabelKey } from '../config/navigation';

export interface PermissionRow {
  /** Terminology key under `nav` for the screen name. */
  labelKey: NavigationLabelKey;
  view: Permission | null;
  manage: Permission | null;
  approve: Permission | null;
}

export interface PermissionGroup {
  /** Terminology key under `nav` for the menu group name. */
  labelKey: NavigationLabelKey;
  rows: PermissionRow[];
}

const KNOWN = new Set<string>(ALL_PERMISSIONS);

function findPermission(code: string): Permission | null {
  return KNOWN.has(code) ? (code as Permission) : null;
}

/**
 * Permissions grouped by menu group and screen, derived from the navigation config:
 * `<screen>.view` is the visibility permission, `<screen>.manage` (when it exists) the edit one,
 * `<screen>.approve` (when it exists) the approval one.
 */
export function buildPermissionGroups(): PermissionGroup[] {
  // A screen that reuses an earlier screen's permission (WBS Progress uses planning.wbs.view)
  // gets no row of its own, so every permission is listed once on the Roles screen.
  const seen = new Set<string>();

  return navigation.map((group) => ({
    labelKey: group.labelKey,
    rows: group.items
      .filter((item) => {
        if (item.permission === undefined) {
          return true;
        }

        if (seen.has(item.permission)) {
          return false;
        }

        seen.add(item.permission);

        return true;
      })
      .map((item) => {
        const view = item.permission === undefined ? null : findPermission(item.permission);
        const base = item.permission?.replace(/\.view$/, '');

        return {
          labelKey: item.labelKey,
          view,
          manage: base === undefined ? null : findPermission(`${base}.manage`),
          approve: base === undefined ? null : findPermission(`${base}.approve`),
        };
      }),
  }));
}
