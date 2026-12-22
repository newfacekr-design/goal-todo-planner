import { requireUser } from '../../../lib/auth';
import { YearGoals } from '../../../components/views/YearGoals';

export default async function Page() {
  await requireUser();
  return <YearGoals />;
}
