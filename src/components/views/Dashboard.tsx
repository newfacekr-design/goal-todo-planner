'use client';

import Link from 'next/link';
import { dayOf, formatWeekRange, toISODate, weekStartOf } from '../../domain/dates';
import { weekGoalsOf } from '../../domain/planner';
import { weekGoalProgress, weekProgress } from '../../domain/progress';
import { DAY_LABEL } from '../../domain/types';
import { usePlanner } from '../../store/usePlanner';
import { ProgressBar } from '../ProgressBar';
import { TaskCard } from '../TaskCard';

export function Dashboard() {
  const state = usePlanner();
  const now = new Date();
  const week = weekStartOf(now);
  const today = dayOf(now);
  const goals = weekGoalsOf(state, week);
  const weekTasks = state.tasks.filter((t) => t.weekStart === week);
  const todayTasks = weekTasks.filter((t) => t.day === today);
  const overdue = state.tasks.filter((t) => t.status !== 'done' && t.dueDate && t.dueDate < toISODate(now));
  const yearTitle = (id: string | null) => state.yearGoals.find((g) => g.id === id)?.title;

  if (state.yearGoals.length === 0) {
    return (
      <div className="page">
        <div className="card section onboarding">
          <h2>시작하기</h2>
          <ol>
            <li>1년 동안 이루고 싶은 목표를 정합니다.</li>
            <li>그 목표를 바탕으로 이번 주 목표를 3~5개 세웁니다.</li>
            <li>주간 목표마다 할 일을 만들고 요일에 배치합니다.</li>
          </ol>
          <Link className="button" href="/goals">
            1년 목표 만들기
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="page">
      <div className="page-head">
        <h2>이번 주</h2>
        <p className="hint">{formatWeekRange(week)}</p>
      </div>
      <div className="card section hero">
        <h3>주간 진행률</h3>
        <ProgressBar value={weekProgress(state, week)} label="주간 진행률" />
        <p className="hint">
          할 일 {weekTasks.length}개 중 {weekTasks.filter((t) => t.status === 'done').length}개 완료
        </p>
      </div>

      <div className="two-col">
        <div className="card section">
          <div className="row spread">
            <h3>이번 주 목표</h3>
            <Link href="/week" className="more">주간 계획 열기 →</Link>
          </div>
          {goals.length === 0 ? (
            <p className="hint">
              아직 이번 주 목표가 없습니다. <Link href="/week">주간 목표 세우기</Link>
            </p>
          ) : (
            <ul className="week-goals">
              {goals.map((g) => (
                <li key={g.id}>
                  <strong>{g.title}</strong>
                  <span className="chain"> › {yearTitle(g.yearGoalId) ?? '연결된 1년 목표 없음'}</span>
                  <ProgressBar value={weekGoalProgress(state, g.id)} label={`${g.title} 진행률`} />
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="card section">
          <h3>오늘 ({DAY_LABEL[today]}요일) 할 일</h3>
          {todayTasks.length === 0 ? (
            <p className="hint">오늘로 배치된 할 일이 없습니다.</p>
          ) : (
            <ul className="task-list">
              {todayTasks.map((t) => (
                <TaskCard key={t.id} task={t} draggable={false} />
              ))}
            </ul>
          )}
        </div>
      </div>

      {overdue.length > 0 && (
        <div className="card section">
          <h3>마감이 지난 할 일</h3>
          <ul className="task-list">
            {overdue.map((t) => (
              <TaskCard key={t.id} task={t} draggable={false} />
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
