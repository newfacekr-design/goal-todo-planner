import { addTask, fail, newId, titleError, type Result } from './planner';
import type { Day, PlannerData, Priority, Recurrence, Task } from './types';

/** 반복 할 일 규칙과 "미완료 다음 주로 이월" 규칙 */

export interface NewRecurrence {
  title: string;
  days: number[];
  priority: Priority | null;
  startWeek: string;
}

function daysError(days: number[]): string | null {
  if (days.length === 0) return '반복할 요일을 하나 이상 고르세요.';
  if (days.some((d) => !Number.isInteger(d) || d < 0 || d > 6)) return '요일 값이 올바르지 않습니다.';
  if (new Set(days).size !== days.length) return '같은 요일이 두 번 들어 있습니다.';
  return null;
}

export function addRecurrence(data: PlannerData, input: NewRecurrence, id = newId()): Result {
  const err = titleError(input.title, '반복 할 일 이름') ?? daysError(input.days);
  if (err) return fail(err);
  const recurrence: Recurrence = {
    id,
    title: input.title.trim(),
    days: [...input.days].sort((a, b) => a - b) as Day[],
    priority: input.priority,
    startWeek: input.startWeek,
    materializedWeeks: [],
  };
  return { ok: true, data: { ...data, recurrences: [...data.recurrences, recurrence] } };
}

/** 반복만 지운다. 이미 만든 할 일은 남는다. */
export function deleteRecurrence(data: PlannerData, id: string): PlannerData {
  return { ...data, recurrences: data.recurrences.filter((r) => r.id !== id) };
}

/** 이 반복이 weekStart 주에 할 일을 만들어야 하는지 */
export function needsMaterialize(r: Recurrence, weekStart: string): boolean {
  return weekStart >= r.startWeek && !r.materializedWeeks.includes(weekStart);
}

/**
 * weekStart 주에 만들 할 일들. 이미 만든 주이거나 시작 전이면 빈 배열.
 * id 는 (반복, 주, 요일) 로 정해져 같은 할 일이 두 번 생기지 않는다.
 */
export function recurrenceInstances(r: Recurrence, weekStart: string): Task[] {
  if (!needsMaterialize(r, weekStart)) return [];
  return r.days.map((day) => ({
    id: `${r.id}:${weekStart}:${day}`,
    title: r.title,
    status: 'todo',
    weekStart,
    day,
    weekGoalId: null,
    priority: r.priority,
    dueDate: null,
    recurrenceId: r.id,
  }));
}

/** 반복 r 을 weekStart 주에 펼친다: 할 일을 추가하고 그 주를 기록한다 */
export function materialize(data: PlannerData, recurrenceId: string, weekStart: string): Result {
  const r = data.recurrences.find((x) => x.id === recurrenceId);
  if (!r) return fail('반복 할 일을 찾을 수 없습니다.');
  const instances = recurrenceInstances(r, weekStart);
  if (instances.length === 0) return { ok: true, data };
  let next: PlannerData = {
    ...data,
    recurrences: data.recurrences.map((x) =>
      x.id === r.id ? { ...x, materializedWeeks: [...x.materializedWeeks, weekStart] } : x,
    ),
  };
  for (const t of instances) {
    if (next.tasks.some((x) => x.id === t.id)) continue;
    const res = addTask(next, t, t.id);
    if (!res.ok) return res;
    next = res.data;
  }
  return { ok: true, data: next };
}

/** 이월 대상: from 주의 미완료이면서 반복에서 생기지 않은 할 일 */
export function carryOverCandidates(data: PlannerData, from: string): Task[] {
  return data.tasks.filter((t) => t.weekStart === from && t.status !== 'done' && t.recurrenceId === null);
}

/**
 * from 주의 미완료 할 일을 to 주로 옮긴다.
 * 요일과 주간 목표는 주마다 다르므로 연결을 푼다.
 */
export function carryOver(data: PlannerData, from: string, to: string): Result {
  if (from >= to) return fail('이전 주의 할 일만 뒤의 주로 옮길 수 있습니다.');
  const ids = new Set(carryOverCandidates(data, from).map((t) => t.id));
  return {
    ok: true,
    data: {
      ...data,
      tasks: data.tasks.map((t) => (ids.has(t.id) ? { ...t, weekStart: to, day: null, weekGoalId: null } : t)),
    },
  };
}
