import { MAX_TITLE, MAX_WEEK_GOALS, MAX_YEAR, MIN_YEAR } from './types';
import type { PlannerData, Status, Task, ThreeYearGoal, WeekGoal, WeekNote, YearGoal } from './types';

/** 순수 상태 전이 함수들. 저장소(store)는 이것만 호출한다. */

export type Result = { ok: true; data: PlannerData } | { ok: false; error: string };

export const emptyData = (): PlannerData => ({
  threeYearGoals: [],
  yearGoals: [],
  recurrences: [],
  weekGoals: [],
  weekNotes: {},
  tasks: [],
});

/** 이름 검사: 비었거나 너무 길면 오류 문구 */
export function titleError(title: string | undefined, label: string): string | null {
  if (title === undefined) return null;
  if (!title.trim()) return `${label}을 입력하세요.`;
  if (title.trim().length > MAX_TITLE) return `${label}은 ${MAX_TITLE}자까지 쓸 수 있습니다.`;
  return null;
}

function yearError(year: number | undefined): string | null {
  if (year === undefined) return null;
  return Number.isInteger(year) && year >= MIN_YEAR && year <= MAX_YEAR ? null : `연도는 ${MIN_YEAR}~${MAX_YEAR} 사이여야 합니다.`;
}

export const fail = (error: string): Result => ({ ok: false, error });

export function newId(): string {
  return crypto.randomUUID();
}

// ── 3년 목표 ────────────────────────────────────────────

export function addThreeYearGoal(data: PlannerData, goal: Omit<ThreeYearGoal, 'id'>, id = newId()): Result {
  const err = titleError(goal.title, '3년 목표 이름') ?? yearError(goal.startYear);
  if (err) return fail(err);
  return {
    ok: true,
    data: { ...data, threeYearGoals: [...data.threeYearGoals, { ...goal, title: goal.title.trim(), id }] },
  };
}

export function updateThreeYearGoal(data: PlannerData, id: string, patch: Partial<Omit<ThreeYearGoal, 'id'>>): Result {
  const err = titleError(patch.title, '3년 목표 이름') ?? yearError(patch.startYear);
  if (err) return fail(err);
  if (patch.title !== undefined) patch = { ...patch, title: patch.title.trim() };
  return {
    ok: true,
    data: { ...data, threeYearGoals: data.threeYearGoals.map((g) => (g.id === id ? { ...g, ...patch } : g)) },
  };
}

/** 삭제하면 연결된 1년 목표의 threeYearGoalId 는 null 로 풀린다. */
export function deleteThreeYearGoal(data: PlannerData, id: string): PlannerData {
  return {
    ...data,
    threeYearGoals: data.threeYearGoals.filter((g) => g.id !== id),
    yearGoals: data.yearGoals.map((g) => (g.threeYearGoalId === id ? { ...g, threeYearGoalId: null } : g)),
  };
}

export function linkedYearGoalCount(data: PlannerData, threeYearGoalId: string): number {
  return data.yearGoals.filter((g) => g.threeYearGoalId === threeYearGoalId).length;
}

/** 3년 목표 연결 검사: null(연결 안 함)은 허용, 있는 id 여야 함 */
function threeYearLinkError(data: PlannerData, threeYearGoalId: string | null | undefined): string | null {
  if (threeYearGoalId === undefined || threeYearGoalId === null) return null;
  return data.threeYearGoals.some((g) => g.id === threeYearGoalId) ? null : '연결할 3년 목표를 찾을 수 없습니다.';
}

// ── 1년 목표 ────────────────────────────────────────────

export type NewYearGoal = Omit<YearGoal, 'id' | 'threeYearGoalId'> & { threeYearGoalId?: string | null };

export function addYearGoal(data: PlannerData, goal: NewYearGoal, id = newId()): Result {
  const err = titleError(goal.title, '목표 이름') ?? yearError(goal.year) ?? threeYearLinkError(data, goal.threeYearGoalId);
  if (err) return fail(err);
  const created: YearGoal = { ...goal, title: goal.title.trim(), threeYearGoalId: goal.threeYearGoalId ?? null, id };
  return { ok: true, data: { ...data, yearGoals: [...data.yearGoals, created] } };
}

export function updateYearGoal(data: PlannerData, id: string, patch: Partial<Omit<YearGoal, 'id'>>): Result {
  const err = titleError(patch.title, '목표 이름') ?? yearError(patch.year) ?? threeYearLinkError(data, patch.threeYearGoalId);
  if (err) return fail(err);
  if (patch.title !== undefined) patch = { ...patch, title: patch.title.trim() };
  return {
    ok: true,
    data: { ...data, yearGoals: data.yearGoals.map((g) => (g.id === id ? { ...g, ...patch } : g)) },
  };
}

/** 삭제하면 연결된 주간 목표의 yearGoalId 는 null 로 풀린다. */
export function deleteYearGoal(data: PlannerData, id: string): PlannerData {
  return {
    ...data,
    yearGoals: data.yearGoals.filter((g) => g.id !== id),
    weekGoals: data.weekGoals.map((g) => (g.yearGoalId === id ? { ...g, yearGoalId: null } : g)),
  };
}

export function linkedWeekGoalCount(data: PlannerData, yearGoalId: string): number {
  return data.weekGoals.filter((g) => g.yearGoalId === yearGoalId).length;
}

export function weekGoalsOf(data: PlannerData, weekStart: string): WeekGoal[] {
  return data.weekGoals.filter((g) => g.weekStart === weekStart);
}

export function addWeekGoal(data: PlannerData, goal: Omit<WeekGoal, 'id'>, id = newId()): Result {
  const err = titleError(goal.title, '주간 목표 이름');
  if (err) return fail(err);
  if (!goal.yearGoalId || !data.yearGoals.some((g) => g.id === goal.yearGoalId)) {
    return { ok: false, error: '연결할 1년 목표를 선택하세요.' };
  }
  if (weekGoalsOf(data, goal.weekStart).length >= MAX_WEEK_GOALS) {
    return { ok: false, error: `주간 목표는 최대 ${MAX_WEEK_GOALS}개까지 만들 수 있습니다.` };
  }
  return { ok: true, data: { ...data, weekGoals: [...data.weekGoals, { ...goal, title: goal.title.trim(), id }] } };
}

export function updateWeekGoal(data: PlannerData, id: string, patch: Partial<Pick<WeekGoal, 'title' | 'yearGoalId'>>): Result {
  const err = titleError(patch.title, '주간 목표 이름');
  if (err) return fail(err);
  if (patch.yearGoalId !== undefined && (!patch.yearGoalId || !data.yearGoals.some((g) => g.id === patch.yearGoalId))) {
    return { ok: false, error: '연결할 1년 목표를 선택하세요.' };
  }
  if (patch.title !== undefined) patch = { ...patch, title: patch.title.trim() };
  return { ok: true, data: { ...data, weekGoals: data.weekGoals.map((g) => (g.id === id ? { ...g, ...patch } : g)) } };
}

/** 삭제하면 연결된 할 일의 weekGoalId 는 null 로 풀린다. */
export function deleteWeekGoal(data: PlannerData, id: string): PlannerData {
  return {
    ...data,
    weekGoals: data.weekGoals.filter((g) => g.id !== id),
    tasks: data.tasks.map((t) => (t.weekGoalId === id ? { ...t, weekGoalId: null } : t)),
  };
}

export function setWeekNote(data: PlannerData, weekStart: string, patch: Partial<WeekNote>): PlannerData {
  const prev = data.weekNotes[weekStart] ?? { memo: '', retrospective: '' };
  return { ...data, weekNotes: { ...data.weekNotes, [weekStart]: { ...prev, ...patch } } };
}

export type NewTask = Pick<Task, 'title' | 'weekStart'> & Partial<Omit<Task, 'id' | 'title' | 'weekStart'>>;

export function addTask(data: PlannerData, input: NewTask, id = newId()): Result {
  const err = titleError(input.title, '할 일 이름');
  if (err) return fail(err);
  const task: Task = {
    id,
    title: input.title.trim(),
    weekStart: input.weekStart,
    status: input.status ?? 'todo',
    day: input.day ?? null,
    weekGoalId: input.weekGoalId ?? null,
    priority: input.priority ?? null,
    dueDate: input.dueDate ?? null,
    recurrenceId: input.recurrenceId ?? null,
  };
  return { ok: true, data: { ...data, tasks: [...data.tasks, task] } };
}

export function updateTask(data: PlannerData, id: string, patch: Partial<Omit<Task, 'id'>>): Result {
  const err = titleError(patch.title, '할 일 이름');
  if (err) return fail(err);
  if (patch.title !== undefined) patch = { ...patch, title: patch.title.trim() };
  return { ok: true, data: { ...data, tasks: data.tasks.map((t) => (t.id === id ? { ...t, ...patch } : t)) } };
}

export function moveTask(data: PlannerData, id: string, status: Status): PlannerData {
  return { ...data, tasks: data.tasks.map((t) => (t.id === id ? { ...t, status } : t)) };
}

export function deleteTask(data: PlannerData, id: string): PlannerData {
  return { ...data, tasks: data.tasks.filter((t) => t.id !== id) };
}

/** 할 일 → 주간 목표 → 1년 목표 → 3년 목표 연결 경로 */
export function chainOf(
  data: PlannerData,
  task: Task,
): { weekGoal: WeekGoal | null; yearGoal: YearGoal | null; threeYearGoal: ThreeYearGoal | null } {
  const weekGoal = data.weekGoals.find((g) => g.id === task.weekGoalId) ?? null;
  const yearGoal = weekGoal ? (data.yearGoals.find((g) => g.id === weekGoal.yearGoalId) ?? null) : null;
  const threeYearGoal = yearGoal ? (data.threeYearGoals.find((g) => g.id === yearGoal.threeYearGoalId) ?? null) : null;
  return { weekGoal, yearGoal, threeYearGoal };
}
