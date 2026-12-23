'use client';

import { useState, type FormEvent } from 'react';
import { linkedWeekGoalCount } from '../../domain/planner';
import { yearGoalProgress } from '../../domain/progress';
import { MAX_TITLE, MAX_YEAR, MIN_YEAR } from '../../domain/types';
import type { YearGoal } from '../../domain/types';
import { usePlanner } from '../../store/usePlanner';
import { ProgressBar } from '../ProgressBar';
import { ThreeYearGoals } from './ThreeYearGoals';
import type { NewYearGoal } from '../../domain/planner';

function GoalForm({
  initial,
  submitLabel,
  onSubmit,
  onCancel,
}: {
  initial?: YearGoal;
  submitLabel: string;
  onSubmit: (g: NewYearGoal) => string | null;
  onCancel?: () => void;
}) {
  const [title, setTitle] = useState(initial?.title ?? '');
  const [description, setDescription] = useState(initial?.description ?? '');
  const [year, setYear] = useState(initial?.year ?? new Date().getFullYear());
  const threeYearGoals = usePlanner((s) => s.threeYearGoals);
  const [threeYearGoalId, setThreeYearGoalId] = useState(initial?.threeYearGoalId ?? '');
  const [error, setError] = useState<string | null>(null);

  function submit(e: FormEvent) {
    e.preventDefault();
    const err = onSubmit({ title, description, year, threeYearGoalId: threeYearGoalId || null });
    setError(err);
    if (!err && !initial) {
      setTitle('');
      setDescription('');
    }
  }

  return (
    <form className="goal-form" onSubmit={submit}>
      <div className="row">
        <input aria-label="1년 목표 이름" maxLength={MAX_TITLE} placeholder="예: 백엔드 개발자로 취업하기" value={title} onChange={(e) => setTitle(e.target.value)} />
        <input
          aria-label="연도"
          type="number"
          className="year"
          min={MIN_YEAR}
          max={MAX_YEAR}
          value={year}
          onChange={(e) => setYear(Number(e.target.value))}
        />
      </div>
      {threeYearGoals.length > 0 && (
        <select aria-label="연결할 3년 목표" value={threeYearGoalId} onChange={(e) => setThreeYearGoalId(e.target.value)}>
          <option value="">3년 목표 연결 안 함</option>
          {threeYearGoals.map((g) => (
            <option key={g.id} value={g.id}>
              {g.startYear}–{g.startYear + 2} · {g.title}
            </option>
          ))}
        </select>
      )}
      <textarea
        aria-label="목표 설명"
        maxLength={5000}
        placeholder="왜 이 목표가 중요한지, 1년 뒤 어떤 모습이면 성공인지 적어 보세요"
        value={description}
        onChange={(e) => setDescription(e.target.value)}
      />
      <div className="row">
        <button type="submit">{submitLabel}</button>
        {onCancel && (
          <button type="button" className="ghost" onClick={onCancel}>
            취소
          </button>
        )}
      </div>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
    </form>
  );
}

export function YearGoals() {
  const state = usePlanner();
  const [editingId, setEditingId] = useState<string | null>(null);

  function remove(g: YearGoal) {
    const linked = linkedWeekGoalCount(state, g.id);
    const msg = linked > 0
      ? `"${g.title}"에 연결된 주간 목표 ${linked}개의 연결이 해제됩니다. 삭제할까요?`
      : `"${g.title}"을(를) 삭제할까요?`;
    if (window.confirm(msg)) state.deleteYearGoal(g.id);
  }

  const goals = [...state.yearGoals].sort((a, b) => a.year - b.year);

  const threeTitle = (id: string | null) => state.threeYearGoals.find((g) => g.id === id)?.title;

  return (
    <div className="page">
      <ThreeYearGoals />
      <div className="page-head goals-divider">
        <h2>1년 목표</h2>
        <p className="hint">1년 동안 이루고 싶은 큰 방향입니다. 주간 목표는 여기서 만든 목표에 연결됩니다.</p>
      </div>
      <div className="card">
        <GoalForm submitLabel="1년 목표 추가" onSubmit={(g) => state.addYearGoal(g)} />
      </div>
      {goals.length === 0 && <p className="empty">아직 1년 목표가 없습니다.</p>}
      <ul className="goal-list">
        {goals.map((g) =>
          editingId === g.id ? (
            <li key={g.id} className="card">
              <GoalForm
                initial={g}
                submitLabel="저장"
                onCancel={() => setEditingId(null)}
                onSubmit={(v) => {
                  const err = state.updateYearGoal(g.id, v);
                  if (!err) setEditingId(null);
                  return err;
                }}
              />
            </li>
          ) : (
            <li key={g.id} className="card" aria-label={g.title}>
              <div className="row spread">
                <h3>
                  <span className="year-tag">{g.year}</span> {g.title}
                </h3>
                <div className="actions">
                  <button className="quiet" onClick={() => setEditingId(g.id)}>
                    수정
                  </button>
                  <button className="quiet danger" onClick={() => remove(g)}>
                    삭제
                  </button>
                </div>
              </div>
              {threeTitle(g.threeYearGoalId) && <p className="chain">› 3년 목표: {threeTitle(g.threeYearGoalId)}</p>}
              {g.description && <p className="description">{g.description}</p>}
              <ProgressBar value={yearGoalProgress(state, g.id)} label={`${g.title} 진행률`} />
              <p className="hint">연결된 주간 목표 {linkedWeekGoalCount(state, g.id)}개</p>
            </li>
          ),
        )}
      </ul>
    </div>
  );
}
