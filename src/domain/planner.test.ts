import { describe, expect, it } from 'vitest';
import * as P from './planner';
import { percentDone, weekProgress, weekGoalProgress, yearGoalProgress } from './progress';
import type { PlannerData } from './types';

const W = '2026-12-21';

function must(r: P.Result): PlannerData {
  if (!r.ok) throw new Error(r.error);
  return r.data;
}

function withYearGoal(): PlannerData {
  return must(P.addYearGoal(P.emptyData(), { title: '취업', description: '', year: 2027 }, 'y1'));
}

describe('주간 목표', () => {
  it('최대 5개까지만 만들 수 있다', () => {
    let d = withYearGoal();
    for (let i = 0; i < 5; i++) d = must(P.addWeekGoal(d, { weekStart: W, title: `g${i}`, yearGoalId: 'y1' }));
    const sixth = P.addWeekGoal(d, { weekStart: W, title: 'g6', yearGoalId: 'y1' });
    expect(sixth).toEqual({ ok: false, error: '주간 목표는 최대 5개까지 만들 수 있습니다.' });
    // 다른 주에는 영향 없음
    expect(P.addWeekGoal(d, { weekStart: '2026-12-28', title: 'next', yearGoalId: 'y1' }).ok).toBe(true);
  });

  it('1년 목표 연결이 필수다', () => {
    const r = P.addWeekGoal(withYearGoal(), { weekStart: W, title: 'x', yearGoalId: null });
    expect(r.ok).toBe(false);
    const r2 = P.addWeekGoal(withYearGoal(), { weekStart: W, title: 'x', yearGoalId: 'nope' });
    expect(r2.ok).toBe(false);
  });

  it('수정할 때도 존재하는 1년 목표에만 연결할 수 있다', () => {
    const d = must(P.addWeekGoal(withYearGoal(), { weekStart: W, title: 'w', yearGoalId: 'y1' }, 'w1'));
    expect(P.updateWeekGoal(d, 'w1', { yearGoalId: null }).ok).toBe(false);
    expect(P.updateWeekGoal(d, 'w1', { yearGoalId: 'nope' }).ok).toBe(false);
    expect(must(P.updateWeekGoal(d, 'w1', { title: ' 새 이름 ' })).weekGoals[0].title).toBe('새 이름');
  });

  it('빈 이름은 거부한다', () => {
    expect(P.addWeekGoal(withYearGoal(), { weekStart: W, title: '  ', yearGoalId: 'y1' }).ok).toBe(false);
  });
});

describe('삭제 시 연결 해제', () => {
  it('1년 목표를 지우면 주간 목표의 연결이 풀린다', () => {
    let d = must(P.addWeekGoal(withYearGoal(), { weekStart: W, title: 'w', yearGoalId: 'y1' }, 'w1'));
    expect(P.linkedWeekGoalCount(d, 'y1')).toBe(1);
    d = P.deleteYearGoal(d, 'y1');
    expect(d.yearGoals).toHaveLength(0);
    expect(d.weekGoals[0]).toMatchObject({ id: 'w1', yearGoalId: null });
  });

  it('주간 목표를 지우면 할 일의 연결이 풀린다', () => {
    let d = must(P.addWeekGoal(withYearGoal(), { weekStart: W, title: 'w', yearGoalId: 'y1' }, 'w1'));
    d = must(P.addTask(d, { title: 't', weekStart: W, weekGoalId: 'w1' }, 't1'));
    d = P.deleteWeekGoal(d, 'w1');
    expect(d.tasks[0].weekGoalId).toBeNull();
  });
});

describe('진행률', () => {
  it('할 일이 없으면 0%', () => {
    expect(percentDone([])).toBe(0);
  });

  it('4개 중 1개 완료면 25%, 반올림', () => {
    let d = must(P.addWeekGoal(withYearGoal(), { weekStart: W, title: 'w', yearGoalId: 'y1' }, 'w1'));
    for (let i = 0; i < 4; i++) d = must(P.addTask(d, { title: `t${i}`, weekStart: W, weekGoalId: i < 3 ? 'w1' : null }, `t${i}`));
    d = P.moveTask(d, 't0', 'done');
    expect(weekProgress(d, W)).toBe(25);
    expect(weekGoalProgress(d, 'w1')).toBe(33);
    expect(yearGoalProgress(d, 'y1')).toBe(33);
    d = P.moveTask(d, 't3', 'doing');
    expect(weekProgress(d, W)).toBe(25);
    expect(weekProgress(d, '2026-12-28')).toBe(0);
  });

  it('1년 목표 진행률은 여러 주에 걸친 할 일을 합친다', () => {
    let d = withYearGoal();
    d = must(P.addWeekGoal(d, { weekStart: W, title: 'a', yearGoalId: 'y1' }, 'wa'));
    d = must(P.addWeekGoal(d, { weekStart: '2026-12-28', title: 'b', yearGoalId: 'y1' }, 'wb'));
    d = must(P.addTask(d, { title: '1', weekStart: W, weekGoalId: 'wa', status: 'done' }));
    d = must(P.addTask(d, { title: '2', weekStart: '2026-12-28', weekGoalId: 'wb' }));
    expect(yearGoalProgress(d, 'y1')).toBe(50);
  });
});

describe('입력 제한', () => {
  it('이름은 200자까지, 연도는 2000~2100', () => {
    const long = 'a'.repeat(201);
    expect(P.addYearGoal(P.emptyData(), { title: long, description: '', year: 2027 }).ok).toBe(false);
    expect(P.addYearGoal(P.emptyData(), { title: 'a'.repeat(200), description: '', year: 2027 }).ok).toBe(true);
    expect(P.addYearGoal(P.emptyData(), { title: 'g', description: '', year: 1999 }).ok).toBe(false);
    expect(P.addTask(P.emptyData(), { title: long, weekStart: W }).ok).toBe(false);
    expect(P.addWeekGoal(withYearGoal(), { weekStart: W, title: long, yearGoalId: 'y1' }).ok).toBe(false);
  });
});

describe('할 일', () => {
  it('기본값과 수정, 삭제', () => {
    let d = must(P.addTask(P.emptyData(), { title: ' 공부 ', weekStart: W }, 't1'));
    expect(d.tasks[0]).toEqual({
      id: 't1', title: '공부', weekStart: W, status: 'todo', day: null, weekGoalId: null, priority: null, dueDate: null, recurrenceId: null,
    });
    d = must(P.updateTask(d, 't1', { priority: 'high', dueDate: '2026-12-24', day: 2 }));
    expect(d.tasks[0]).toMatchObject({ priority: 'high', dueDate: '2026-12-24', day: 2 });
    expect(P.updateTask(d, 't1', { title: '' }).ok).toBe(false);
    expect(P.deleteTask(d, 't1').tasks).toHaveLength(0);
  });

  it('연결 경로를 따라간다', () => {
    let d = must(P.addWeekGoal(withYearGoal(), { weekStart: W, title: 'w', yearGoalId: 'y1' }, 'w1'));
    d = must(P.addTask(d, { title: 't', weekStart: W, weekGoalId: 'w1' }, 't1'));
    const chain = P.chainOf(d, d.tasks[0]);
    expect(chain.weekGoal?.title).toBe('w');
    expect(chain.yearGoal?.title).toBe('취업');
  });
});
