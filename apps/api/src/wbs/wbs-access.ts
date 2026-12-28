import type { Permission } from '@uie/contracts';
import type { AccessContext } from '../access/access-context';
import { forbidden, type EntityPermissions } from '../masters/scope';

/** Project WBS: checked against the project (and its company). */
export const PROJECT_WBS_PERMISSIONS: EntityPermissions = {
  view: 'planning.wbs.view',
  manage: 'planning.wbs.manage',
};

export const WBS_TEMPLATE_VIEW: Permission = 'planning.wbsTemplates.view';
export const WBS_TEMPLATE_MANAGE: Permission = 'planning.wbsTemplates.manage';

/** Templates are shared by all companies: only GLOBAL assignments count for manage. */
const SHARED = { global: true };

export function canManageWbsTemplates(access: AccessContext): boolean {
  return access.canOn(WBS_TEMPLATE_MANAGE, SHARED);
}

/** Viewing counts from an assignment at any scope. */
export function canViewWbsTemplates(access: AccessContext): boolean {
  return access.holds(WBS_TEMPLATE_VIEW) || canManageWbsTemplates(access);
}

export function assertCanViewWbsTemplates(access: AccessContext): void {
  if (!canViewWbsTemplates(access)) {
    throw forbidden();
  }
}

export function assertCanManageWbsTemplates(access: AccessContext): void {
  if (!canManageWbsTemplates(access)) {
    throw forbidden();
  }
}
