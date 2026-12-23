'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { CarryOverBar } from '../CarryOverBar';
import { RecurrencePanel } from '../RecurrencePanel';
import { Board, type Column } from '../Board';
import { ProgressBar } from '../ProgressBar';
import { TaskForm } from '../TaskForm';
import { addWeeks, formatWeekRange, weekStartOf } from '../../domain/dates';
import { weekGoalsOf } from '../../domain/planner';
import { weekGoalProgress, weekProgress } from '../../domain/progress';
import { DAY_LABEL, MAX_NOTE, MAX_TITLE, MAX_WEEK_GOALS, STATUSES, STATUS_LABEL } from '../../domain/types';
import type { Day, Status, WeekGoal } from '../../domain/types';
import { usePlanner } from '../../store/usePlanner';

interface Props {
  weekStart: string;
  onChangeWeek: (w: string) => void;
  onGoYearGoals: () => void;
}

const STATUS_COLUMNS: Column[] = STATUSES.map((s) => ({ id: s, label: STATUS_LABEL[s] }));
const DAY_COLUMNS: Column[] = [
  ...DAY_LABEL.map((l, i) => ({ id: String(i), label: l })),
  { id: 'none', label: '미정' },
];

function WeekGoalForm({
  initial,
  submitLabel,
  onSubmit,
  onCancel,
}: {
  initial?: WeekGoal;
  submitLabel: string;
  onSubmit: (title: string, yearGoalId: string | null) => string | null;
  onCancel?: () => void;
}) {
  const yearGoals = usePlanner((s) => s.yearGoals);
  const [title, setTitle] = useState(initial?.title ?? '');
  const [yearGoalId, setYearGoalId] = useState(initial?.yearGoalId ?? yearGoals[0]?.id ?? '');
  const [error, setError] = useState<string | null>(null);

  function submit(e: FormEvent) {
    e.preventDefault();
    const err = onSubmit(title, yearGoalId || null);
    setError(err);
    if (!err && !initial) setTitle('');
  }

  return (
    <form className="row wrap week-goal-form" onSubmit={submit}>
      <input aria-label="주간 목표 이름" maxLength={MAX_TITLE} placeholder="이번 주 목표" value={title} onChange={(e) => setTitle(e.target.value)} />
      <select aria-label="연결할 1년 목표" value={yearGoalId} onChange={(e) => setYearGoalId(e.target.value)}>
        <option value="">1년 목표 선택</option>
        {yearGoals.map((g) => (
          <option key={g.id} value={g.id}>
            {g.year} · {g.title}
          </option>
        ))}
      </select>
      <button type="submit" className={initial ? undefined : 'soft'}>{submitLabel}</button>
      {onCancel && (
        <button type="button" className="ghost" onClick={onCancel}>
          취소
        </button>
      )}
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
    </form>
  );
}

export function Week({ weekStart, onChangeWeek, onGoYearGoals }: Props) {
  const state = usePlanner();
  const [view, setView] = useState<'status' | 'day'>('status');
  const [editingGoal, setEditingGoal] = useState<string | null>(null);

  const goals = weekGoalsOf(state, weekStart);
  const tasks = state.tasks.filter((t) => t.weekStart === weekStart);
  const note = state.weekNotes[weekStart] ?? { memo: '', retrospective: '' };
  const thisWeek = weekStartOf(new Date());
  const yearTitle = (id: string | null) => state.yearGoals.find((g) => g.id === id)?.title;
  const { materializeWeek } = state;
  const recurrenceCount = state.recurrences.length;

  // 이번 주 이후를 볼 때 반복 할 일을 펼친다 (지난 주에는 만들지 않음)
  useEffect(() => {
    if (weekStart >= thisWeek) materializeWeek(weekStart);
  }, [weekStart, thisWeek, materializeWeek, recurrenceCount]);

  function removeGoal(g: WeekGoal) {
    if (window.confirm(`"${g.title}"을(를) 삭제할까요? 연결된 할 일은 남고 연결만 해제됩니다.`)) state.deleteWeekGoal(g.id);
  }

  return (
    <div className="page">
      <div className="row spread week-nav">
        <h2>
          {formatWeekRange(weekStart)}
          {weekStart === thisWeek && <span className="badge now">이번 주</span>}
        </h2>
        <div className="row">
          <button className="ghost" onClick={() => onChangeWeek(addWeeks(weekStart, -1))}>
            ← 이전 주
          </button>
          {weekStart !== thisWeek && (
            <button className="ghost" onClick={() => onChangeWeek(thisWeek)}>
              이번 주로
            </button>
          )}
          <button className="ghost" onClick={() => onChangeWeek(addWeeks(weekStart, 1))}>
            다음 주 →
          </button>
        </div>
      </div>

      <CarryOverBar weekStart={weekStart} />

      <div className="card section hero">
        <h3>주간 진행률</h3>
        <ProgressBar value={weekProgress(state, weekStart)} label="주간 진행률" />
      </div>

      <div className="card section">
        <h3>
          주간 목표 <span className="count">{goals.length}/{MAX_WEEK_GOALS}</span>
        </h3>
        {goals.length < 3 && <p className="hint">한 주에 3~5개의 목표를 권장합니다.</p>}
        <ul className="week-goals">
          {goals.map((g) =>
            editingGoal === g.id ? (
              <li key={g.id}>
                <WeekGoalForm
                  initial={g}
                  submitLabel="저장"
                  onCancel={() => setEditingGoal(null)}
                  onSubmit={(title, yearGoalId) => {
                    const err = state.updateWeekGoal(g.id, { title, yearGoalId });
                    if (!err) setEditingGoal(null);
                    return err;
                  }}
                />
              </li>
            ) : (
              <li key={g.id} aria-label={g.title}>
                <div className="row spread">
                  <div>
                    <strong>{g.title}</strong>
                    <span className="chain">
                      {' '}
                      › {yearTitle(g.yearGoalId) ?? '연결된 1년 목표 없음'}
                    </span>
                  </div>
                  <div className="actions">
                    <button className="quiet" onClick={() => setEditingGoal(g.id)}>
                      수정
                    </button>
                    <button className="quiet danger" onClick={() => removeGoal(g)}>
                      삭제
                    </button>
                  </div>
                </div>
                <ProgressBar value={weekGoalProgress(state, g.id)} label={`${g.title} 진행률`} />
              </li>
            ),
          )}
        </ul>
        {state.yearGoals.length === 0 ? (
          <p className="hint">
            주간 목표는 1년 목표에 연결됩니다.{' '}
            <button className="link" onClick={onGoYearGoals}>
              1년 목표 먼저 만들기
            </button>
          </p>
        ) : (
          <WeekGoalForm
            submitLabel="주간 목표 추가"
            onSubmit={(title, yearGoalId) => state.addWeekGoal({ weekStart, title, yearGoalId })}
          />
        )}
      </div>

      <div className="card section">
        <div className="row spread">
          <h3>할 일</h3>
          <div className="segmented" role="group" aria-label="보기 방식">
            <button aria-pressed={view === 'status'} onClick={() => setView('status')}>
              상태별
            </button>
            <button aria-pressed={view === 'day'} onClick={() => setView('day')}>
              요일별
            </button>
          </div>
        </div>
        <TaskForm
          weekGoals={goals}
          submitLabel="할 일 추가"
          onSubmit={(v) => state.addTask({ ...v, weekStart })}
        />
        {view === 'status' ? (
          <Board
            name="상태"
            columns={STATUS_COLUMNS}
            tasks={tasks}
            columnOf={(t) => t.status}
            onMove={(id, col) => state.moveTask(id, col as Status)}
          />
        ) : (
          <Board
            name="요일"
            compact
            columns={DAY_COLUMNS}
            tasks={tasks}
            columnOf={(t) => (t.day === null ? 'none' : String(t.day))}
            onMove={(id, col) => state.updateTask(id, { day: col === 'none' ? null : (Number(col) as Day) })}
          />
        )}
      </div>

      <RecurrencePanel startWeek={weekStart > thisWeek ? weekStart : thisWeek} />

      <div className="two-col">
        <div className="card section">
          <h3>주간 메모</h3>
          <textarea
            aria-label="주간 메모"
            maxLength={MAX_NOTE}
            placeholder="이번 주에 기억할 것"
            value={note.memo}
            onChange={(e) => state.setWeekNote(weekStart, { memo: e.target.value })}
          />
        </div>
        <div className="card section">
          <h3>주간 회고</h3>
          <textarea
            aria-label="주간 회고"
            maxLength={MAX_NOTE}
            placeholder="잘한 점, 아쉬운 점, 다음 주에 바꿀 것"
            value={note.retrospective}
            onChange={(e) => state.setWeekNote(weekStart, { retrospective: e.target.value })}
          />
        </div>
      </div>
    </div>
  );
}
