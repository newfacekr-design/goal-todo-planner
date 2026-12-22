import { requireUser } from '../../../lib/auth';
import { Suspense } from 'react';
import { TaskSearch } from '../../../components/views/TaskSearch';

export default async function Page() {
  await requireUser();
  return (
    <Suspense fallback={<p className="hint">불러오는 중…</p>}>
      <TaskSearch />
    </Suspense>
  );
}
