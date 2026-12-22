export type Status = 'todo' | 'doing' | 'done';
export type Priority = 'high' | 'medium' | 'low';
/** 0 = 월요일 … 6 = 일요일 */
export type Day = 0 | 1 | 2 | 3 | 4 | 5 | 6;

export interface ThreeYearGoal {
  id: string;
  title: string;
  description: string;
  /** 3년 기간의 첫해 (예: 2027 → 2027~2029) */
  startYear: number;
}

export interface YearGoal {
  id: string;
  title: string;
  description: string;
  year: number;
  /** 연결된 3년 목표. 선택 사항이며, 3년 목표가 삭제되면 null 이 된다. */
  threeYearGoalId: string | null;
}

export interface WeekGoal {
  id: string;
  /** 해당 주 월요일, YYYY-MM-DD (로컬 시간) */
  weekStart: string;
  title: string;
  /** 연결된 1년 목표. 1년 목표가 삭제되면 null 이 된다. */
  yearGoalId: string | null;
}

export interface WeekNote {
  memo: string;
  retrospective: string;
}

export interface Task {
  id: string;
  title: string;
  status: Status;
  weekStart: string;
  day: Day | null;
  weekGoalId: string | null;
  priority: Priority | null;
  dueDate: string | null;
  /** 반복에서 생긴 할 일이면 그 반복의 id. 반복이 지워져도 남는다. */
  recurrenceId: string | null;
}

/** 매주 고른 요일마다 할 일을 만드는 반복 규칙 */
export interface Recurrence {
  id: string;
  title: string;
  /** 1~7개, 중복 없음, 오름차순 */
  days: Day[];
  priority: Priority | null;
  /** 이 주(월요일)부터 만든다 */
  startWeek: string;
  /** 이미 할 일을 만든 주. 만든 할 일을 지워도 다시 만들지 않기 위해 기록한다. */
  materializedWeeks: string[];
}

export interface PlannerData {
  threeYearGoals: ThreeYearGoal[];
  yearGoals: YearGoal[];
  recurrences: Recurrence[];
  weekGoals: WeekGoal[];
  weekNotes: Record<string, WeekNote>;
  tasks: Task[];
}

export const STATUSES: Status[] = ['todo', 'doing', 'done'];
export const STATUS_LABEL: Record<Status, string> = { todo: '할 일', doing: '진행 중', done: '완료' };
export const PRIORITY_LABEL: Record<Priority, string> = { high: '높음', medium: '보통', low: '낮음' };
export const DAY_LABEL = ['월', '화', '수', '목', '금', '토', '일'] as const;
export const MAX_WEEK_GOALS = 5;
export const MAX_TITLE = 200;
export const MAX_NOTE = 5000;
export const MIN_YEAR = 2000;
export const MAX_YEAR = 2100;
