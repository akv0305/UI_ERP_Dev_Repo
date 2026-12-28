import { NotAuthorised, PendingScreen } from '@/components/erp';
import { terminology } from '@/config/terminology';
import { requirePermission } from '@/lib/auth/require-permission';

export default async function WbsTemplatesPage() {
  if (!(await requirePermission('planning.wbsTemplates.view'))) {
    return <NotAuthorised />;
  }

  return <PendingScreen title={terminology.nav.wbsTemplates} />;
}
