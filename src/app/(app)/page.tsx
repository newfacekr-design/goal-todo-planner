import { requireUser } from '../../lib/auth';
import { Dashboard } from '../../components/views/Dashboard';

export default async function Page() {
  await requireUser();
  return <Dashboard />;
}
