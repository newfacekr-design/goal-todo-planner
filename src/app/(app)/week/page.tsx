import { requireUser } from '../../../lib/auth';
import { Suspense } from 'react';
import { WeekRoute } from '../../../components/views/WeekRoute';

export default async function Page() {
  await requireUser();
  return (
    <Suspense fallback={<p className="hint">불러오는 중…</p>}>
      <WeekRoute />
    </Suspense>
  );
}
