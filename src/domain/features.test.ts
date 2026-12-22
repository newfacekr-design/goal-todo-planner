import { describe, expect, it } from 'vitest';
import * as P from './planner';
import * as R from './recurrence';
import { filterTasks } from './filter';
import { threeYearGoalProgress } from './progress';
import type { PlannerData, Task } from './types';

const W = '2026-12-21';
const NEXT = '2026-12-28';
const PREV = '2026-12-14';

function must(r: P.Result): PlannerData {
  if (!r.ok) throw new Error(r.error);
  return r.data;
}

describe('3년 목표', () => {
  it('1년 목표를 연결하고, 3년 목표를 지우면 연결이 풀린다', () => {
    let d = must(P.addThreeYearGoal(P.emptyData(), { title: ' 개발자 ', description: '', startYear: 2027 }, 'z1'));
    expect(d.threeYearGoals[0].title).toBe('개발자');
    d = must(P.addYearGoal(d, { title: '취업', description: '', year: 2027, threeYearGoalId: 'z1' }, 'y1'));
    d = must(P.addYearGoal(d, { title: '건강', description: '', year: 2027 }, 'y2'));
    expect(d.yearGoals.map((g) => g.threeYearGoalId)).toEqual(['z1', null]);
    expect(P.linkedYearGoalCount(d, 'z1')).toBe(1);
    d = P.deleteThreeYearGoal(d, 'z1');
    expect(d.threeYearGoals).toHaveLength(0);
    expect(d.yearGoals.map((g) => g.threeYearGoalId)).toEqual([null, null]);
  });

  it('없는 3년 목표에는 연결할 수 없고, null 은 허용한다', () => {
    const d = must(P.addYearGoal(P.emptyData(), { title: 'g', description: '', year: 2027 }, 'y1'));
    expect(P.addYearGoal(d, { title: 'x', description: '', year: 2027, threeYearGoalId: 'nope' }).ok).toBe(false);
    expect(P.updateYearGoal(d, 'y1', { threeYearGoalId: 'nope' }).ok).toBe(false);
    expect(P.updateYearGoal(d, 'y1', { threeYearGoalId: null }).ok).toBe(true);
  });

  it('이름·연도 검사', () => {
    expect(P.addThreeYearGoal(P.emptyData(), { title: ' ', description: '', startYear: 2027 }).ok).toBe(false);
    expect(P.addThreeYearGoal(P.emptyData(), { title: 'a'.repeat(201), description: '', startYear: 2027 }).ok).toBe(false);
    expect(P.addThreeYearGoal(P.emptyData(), { title: 'g', description: '', startYear: 1999 }).ok).toBe(false);
  });

  it('진행률은 1년 목표 → 주간 목표 → 할 일을 따라 모은다', () => {
    let d = must(P.addThreeYearGoal(P.emptyData(), { title: 'z', description: '', startYear: 2027 }, 'z1'));
    expect(threeYearGoalProgress(d, 'z1')).toBe(0);
    d = must(P.addYearGoal(d, { title: 'a', description: '', year: 2027, threeYearGoalId: 'z1' }, 'ya'));
    d = must(P.addYearGoal(d, { title: 'b', description: '', year: 2028, threeYearGoalId: 'z1' }, 'yb'));
    d = must(P.addYearGoal(d, { title: 'c', description: '', year: 2028 }, 'yc'));
    d = must(P.addWeekGoal(d, { weekStart: W, title: 'wa', yearGoalId: 'ya' }, 'wa'));
    d = must(P.addWeekGoal(d, { weekStart: NEXT, title: 'wb', yearGoalId: 'yb' }, 'wb'));
    d = must(P.addWeekGoal(d, { weekStart: W, title: 'wc', yearGoalId: 'yc' }, 'wc'));
    d = must(P.addTask(d, { title: '1', weekStart: W, weekGoalId: 'wa', status: 'done' }));
    d = must(P.addTask(d, { title: '2', weekStart: NEXT, weekGoalId: 'wb' }));
    d = must(P.addTask(d, { title: '3', weekStart: NEXT, weekGoalId: 'wb' }));
    d = must(P.addTask(d, { title: '다른 목표', weekStart: W, weekGoalId: 'wc', status: 'done' }));
    expect(threeYearGoalProgress(d, 'z1')).toBe(33);
  });

  it('연결 경로가 3년 목표까지 이어진다', () => {
    let d = must(P.addThreeYearGoal(P.emptyData(), { title: 'Z', description: '', startYear: 2027 }, 'z1'));
    d = must(P.addYearGoal(d, { title: 'Y', description: '', year: 2027, threeYearGoalId: 'z1' }, 'y1'));
    d = must(P.addWeekGoal(d, { weekStart: W, title: 'W', yearGoalId: 'y1' }, 'w1'));
    d = must(P.addTask(d, { title: 't', weekStart: W, weekGoalId: 'w1' }, 't1'));
    const c = P.chainOf(d, d.tasks[0]);
    expect([c.weekGoal?.title, c.yearGoal?.title, c.threeYearGoal?.title]).toEqual(['W', 'Y', 'Z']);
  });
});

describe('반복 할 일', () => {
  const base = { title: '운동', days: [4, 0, 2], priority: 'high' as const, startWeek: W };

  it('요일 순으로 정리하고, 요일마다 할 일을 한 번만 만든다', () => {
    let d = must(R.addRecurrence(P.emptyData(), base, 'r1'));
    expect(d.recurrences[0].days).toEqual([0, 2, 4]);
    d = must(R.materialize(d, 'r1', W));
    expect(d.tasks.map((t) => [t.day, t.priority, t.status, t.recurrenceId, t.weekStart])).toEqual([
      [0, 'high', 'todo', 'r1', W],
      [2, 'high', 'todo', 'r1', W],
      [4, 'high', 'todo', 'r1', W],
    ]);
    expect(d.recurrences[0].materializedWeeks).toEqual([W]);
    // 같은 주는 다시 만들지 않는다
    expect(must(R.materialize(d, 'r1', W)).tasks).toHaveLength(3);
    // 만든 할 일을 지워도 되살리지 않는다
    d = P.deleteTask(d, d.tasks[0].id);
    expect(must(R.materialize(d, 'r1', W)).tasks).toHaveLength(2);
  });

  it('시작 주 이전에는 만들지 않는다', () => {
    const d = must(R.addRecurrence(P.emptyData(), base, 'r1'));
    expect(R.recurrenceInstances(d.recurrences[0], PREV)).toEqual([]);
    expect(R.recurrenceInstances(d.recurrences[0], NEXT)).toHaveLength(3);
  });

  it('반복을 지워도 만든 할 일은 남는다', () => {
    let d = must(R.materialize(must(R.addRecurrence(P.emptyData(), base, 'r1')), 'r1', W));
    d = R.deleteRecurrence(d, 'r1');
    expect(d.recurrences).toHaveLength(0);
    expect(d.tasks).toHaveLength(3);
  });

  it('잘못된 입력은 거부한다', () => {
    const e = P.emptyData();
    expect(R.addRecurrence(e, { ...base, title: '' }).ok).toBe(false);
    expect(R.addRecurrence(e, { ...base, title: 'a'.repeat(201) }).ok).toBe(false);
    expect(R.addRecurrence(e, { ...base, days: [] }).ok).toBe(false);
    expect(R.addRecurrence(e, { ...base, days: [7] }).ok).toBe(false);
    expect(R.addRecurrence(e, { ...base, days: [1.5] }).ok).toBe(false);
    expect(R.addRecurrence(e, { ...base, days: [1, 1] }).ok).toBe(false);
    expect(R.addRecurrence(e, { ...base, days: [0, 1, 2, 3, 4, 5, 6] }).ok).toBe(true);
    expect(R.materialize(e, 'nope', W).ok).toBe(false);
  });
});

describe('미완료 다음 주로 이월', () => {
  it('미완료·비반복 할 일만 옮기고 요일과 주간 목표 연결을 푼다', () => {
    let d = must(P.addYearGoal(P.emptyData(), { title: 'y', description: '', year: 2026 }, 'y1'));
    d = must(P.addWeekGoal(d, { weekStart: PREV, title: 'w', yearGoalId: 'y1' }, 'w1'));
    d = must(P.addTask(d, { title: 'todo', weekStart: PREV, day: 1, weekGoalId: 'w1' }, 'a'));
    d = must(P.addTask(d, { title: 'doing', weekStart: PREV, status: 'doing' }, 'b'));
    d = must(P.addTask(d, { title: 'done', weekStart: PREV, status: 'done' }, 'c'));
    d = must(P.addTask(d, { title: 'rec', weekStart: PREV, recurrenceId: 'r' }, 'd'));
    d = must(P.addTask(d, { title: 'other week', weekStart: '2026-12-07' }, 'e'));
    expect(R.carryOverCandidates(d, PREV).map((t) => t.id)).toEqual(['a', 'b']);
    d = must(R.carryOver(d, PREV, W));
    const byId = Object.fromEntries(d.tasks.map((t) => [t.id, t]));
    expect(byId.a).toMatchObject({ weekStart: W, day: null, weekGoalId: null, status: 'todo' });
    expect(byId.b).toMatchObject({ weekStart: W, status: 'doing' });
    expect([byId.c.weekStart, byId.d.weekStart, byId.e.weekStart]).toEqual([PREV, PREV, '2026-12-07']);
  });

  it('앞으로만 옮길 수 있다', () => {
    expect(R.carryOver(P.emptyData(), W, W).ok).toBe(false);
    expect(R.carryOver(P.emptyData(), W, PREV).ok).toBe(false);
  });
});

describe('검색·필터', () => {
  // 기준일: 2026-12-23(수), 이번 주 12/21~12/27
  const today = new Date(2026, 11, 23, 10);
  const t = (id: string, o: Partial<Task>): Task => ({
    id, title: id, status: 'todo', weekStart: W, day: null, weekGoalId: null, priority: null, dueDate: null, recurrenceId: null, ...o,
  });
  const tasks = [
    t('Algorithm 문제', { priority: 'high', dueDate: '2026-12-22' }),
    t('영어 단어', { status: 'done', dueDate: '2026-12-20' }),
    t('운동 algorithm', { status: 'doing', priority: 'low', dueDate: '2026-12-27', weekStart: NEXT }),
    t('독서', { priority: 'high' }),
    t('면접 준비', { dueDate: '2026-12-28' }),
  ];
  const ids = (f: Parameters<typeof filterTasks>[1]) => filterTasks(tasks, f, today).map((x) => x.id);

  it('조건이 없으면 모두, 마감일 순(마감 없음은 뒤)', () => {
    expect(ids({})).toEqual(['영어 단어', 'Algorithm 문제', '운동 algorithm', '면접 준비', '독서']);
  });
  it('제목은 대소문자·앞뒤 공백 무시 부분 일치', () => {
    expect(ids({ query: '  ALGORITHM ' })).toEqual(['Algorithm 문제', '운동 algorithm']);
  });
  it('상태·우선순위', () => {
    expect(ids({ status: 'doing' })).toEqual(['운동 algorithm']);
    expect(ids({ priority: 'high' })).toEqual(['Algorithm 문제', '독서']);
  });
  it('마감: 지남은 미완료만, 이번 주는 월~일, 없음', () => {
    expect(ids({ due: 'overdue' })).toEqual(['Algorithm 문제']);
    // 12/20(일)은 지난주라 빠진다
    expect(ids({ due: 'thisWeek' })).toEqual(['Algorithm 문제', '운동 algorithm']);
    expect(ids({ due: 'none' })).toEqual(['독서']);
  });
  it('조건은 AND 로 합쳐진다', () => {
    expect(ids({ query: 'algorithm', priority: 'high', due: 'thisWeek' })).toEqual(['Algorithm 문제']);
    expect(ids({ query: 'algorithm', status: 'done' })).toEqual([]);
  });
});
