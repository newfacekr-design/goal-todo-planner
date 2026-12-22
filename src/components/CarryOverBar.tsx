'use client';

import { addWeeks } from '../domain/dates';
import { carryOverCandidates } from '../domain/recurrence';
import { usePlanner } from '../store/usePlanner';

/** 바로 전 주의 미완료 할 일을 이 주로 가져오는 버튼. 가져올 것이 없으면 보이지 않는다. */
export function CarryOverBar({ weekStart }: { weekStart: string }) {
  const prev = addWeeks(weekStart, -1);
  // 개수만 구독해 다른 변경에는 다시 그리지 않는다
  const count = usePlanner((s) => carryOverCandidates(s, prev).length);
  const carryOver = usePlanner((s) => s.carryOver);
  if (count === 0) return null;
  return (
    <div className="carry-over row spread">
      <span>지난 주에 끝내지 못한 할 일이 {count}개 있습니다.</span>
      <button
        onClick={() => {
          if (window.confirm(`지난 주 미완료 할 일 ${count}개를 이번 주로 옮길까요? 요일과 주간 목표 연결은 풀립니다.`)) {
            carryOver(prev, weekStart);
          }
        }}
      >
        지난 주 미완료 {count}개 가져오기
      </button>
    </div>
  );
}
