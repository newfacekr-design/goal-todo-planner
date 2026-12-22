import type { PlannerData, Task } from './types';

/** 완료 비율(0–100, 반올림). 할 일이 없으면 0. */
export function percentDone(tasks: Task[]): number {
  if (tasks.length === 0) return 0;
  const done = tasks.filter((t) => t.status === 'done').length;
  return Math.round((done / tasks.length) * 100);
}

export function weekProgress(data: PlannerData, weekStart: string): number {
  return percentDone(data.tasks.filter((t) => t.weekStart === weekStart));
}

export function weekGoalProgress(data: PlannerData, weekGoalId: string): number {
  return percentDone(data.tasks.filter((t) => t.weekGoalId === weekGoalId));
}

/** 1년 목표 진행률: 연결된 모든 주간 목표에 걸린 할 일 기준 */
export function yearGoalProgress(data: PlannerData, yearGoalId: string): number {
  const weekGoalIds = new Set(
    data.weekGoals.filter((g) => g.yearGoalId === yearGoalId).map((g) => g.id),
  );
  return percentDone(data.tasks.filter((t) => t.weekGoalId !== null && weekGoalIds.has(t.weekGoalId)));
}

/** 3년 목표 진행률: 연결된 1년 목표들 → 주간 목표 → 할 일 전체 기준 */
export function threeYearGoalProgress(data: PlannerData, threeYearGoalId: string): number {
  const yearGoalIds = new Set(data.yearGoals.filter((g) => g.threeYearGoalId === threeYearGoalId).map((g) => g.id));
  const weekGoalIds = new Set(
    data.weekGoals.filter((g) => g.yearGoalId !== null && yearGoalIds.has(g.yearGoalId)).map((g) => g.id),
  );
  return percentDone(data.tasks.filter((t) => t.weekGoalId !== null && weekGoalIds.has(t.weekGoalId)));
}
