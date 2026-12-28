import { NotAuthorised, PendingScreen } from '@/components/erp';
import { terminology } from '@/config/terminology';
import { requirePermission } from '@/lib/auth/require-permission';

export default async function BoqPage() {
  if (!(await requirePermission('planning.boq.view'))) {
    return <NotAuthorised />;
  }

  return <PendingScreen title={terminology.nav.boq} />;
}
