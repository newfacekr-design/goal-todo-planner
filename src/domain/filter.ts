import { addWeeks, weekStartOf, toISODate } from './dates';
import type { Priority, Status, Task } from './types';

/** 전체 할 일 검색·필터 */

export type DueFilter = 'overdue' | 'thisWeek' | 'none';

export interface TaskFilter {
  query?: string;
  status?: Status;
  priority?: Priority;
  due?: DueFilter;
}

/** 오늘(로컬)을 기준으로 마감 조건을 본다 */
function matchesDue(t: Task, due: DueFilter, today: Date): boolean {
  if (due === 'none') return t.dueDate === null;
  if (t.dueDate === null) return false;
  const todayISO = toISODate(today);
  if (due === 'overdue') return t.status !== 'done' && t.dueDate < todayISO;
  const weekStart = weekStartOf(today);
  return t.dueDate >= weekStart && t.dueDate < addWeeks(weekStart, 1);
}

/** 조건을 모두 만족하는 할 일을 마감일 순(마감 없음은 뒤, 같으면 주 순)으로 돌려준다 */
export function filterTasks(tasks: Task[], f: TaskFilter, today = new Date()): Task[] {
  const q = f.query?.trim().toLowerCase() ?? '';
  return tasks
    .filter(
      (t) =>
        (!q || t.title.toLowerCase().includes(q)) &&
        (!f.status || t.status === f.status) &&
        (!f.priority || t.priority === f.priority) &&
        (!f.due || matchesDue(t, f.due, today)),
    )
    .sort((a, b) => {
      if (a.dueDate !== b.dueDate) {
        if (a.dueDate === null) return 1;
        if (b.dueDate === null) return -1;
        return a.dueDate < b.dueDate ? -1 : 1;
      }
      return a.weekStart.localeCompare(b.weekStart) || a.title.localeCompare(b.title);
    });
}
