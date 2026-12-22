'use client';

import { useRouter, useSearchParams } from 'next/navigation';
import { weekStartOf } from '../../domain/dates';
import { weekStartParam } from '../../lib/schemas';
import { Week } from './Week';

/** /week?w=YYYY-MM-DD (월요일). 없거나 잘못되면 이번 주. */
export function WeekRoute() {
  const router = useRouter();
  const w = useSearchParams().get('w');
  const weekStart = w && weekStartParam.safeParse(w).success ? w : weekStartOf(new Date());
  return (
    <Week
      weekStart={weekStart}
      onChangeWeek={(next) => router.push(`/week?w=${next}`)}
      onGoYearGoals={() => router.push('/goals')}
    />
  );
}
