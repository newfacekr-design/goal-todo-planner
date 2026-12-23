'use client';

import { useState, type FormEvent } from 'react';
import { linkedYearGoalCount } from '../../domain/planner';
import { threeYearGoalProgress } from '../../domain/progress';
import { MAX_TITLE, MAX_YEAR, MIN_YEAR } from '../../domain/types';
import type { ThreeYearGoal } from '../../domain/types';
import { usePlanner } from '../../store/usePlanner';
import { ProgressBar } from '../ProgressBar';

function Form({
  initial,
  submitLabel,
  onSubmit,
  onCancel,
}: {
  initial?: ThreeYearGoal;
  submitLabel: string;
  onSubmit: (g: Omit<ThreeYearGoal, 'id'>) => string | null;
  onCancel?: () => void;
}) {
  const [title, setTitle] = useState(initial?.title ?? '');
  const [description, setDescription] = useState(initial?.description ?? '');
  const [startYear, setStartYear] = useState(initial?.startYear ?? new Date().getFullYear());
  const [error, setError] = useState<string | null>(null);

  function submit(e: FormEvent) {
    e.preventDefault();
    const err = onSubmit({ title, description, startYear });
    setError(err);
    if (!err && !initial) {
      setTitle('');
      setDescription('');
    }
  }

  return (
    <form className="goal-form" onSubmit={submit}>
      <div className="row">
        <input
          aria-label="3년 목표 이름"
          maxLength={MAX_TITLE}
          placeholder="예: 3년 안에 팀을 이끄는 개발자"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
        />
        <input
          aria-label="시작 연도"
          type="number"
          className="year"
          min={MIN_YEAR}
          max={MAX_YEAR}
          value={startYear}
          onChange={(e) => setStartYear(Number(e.target.value))}
        />
      </div>
      <textarea
        aria-label="3년 목표 설명"
        maxLength={5000}
        placeholder="3년 뒤 어떤 모습이고 싶은지 적어 보세요"
        value={description}
        onChange={(e) => setDescription(e.target.value)}
      />
      <div className="row">
        <button type="submit" className={initial ? undefined : 'soft'}>{submitLabel}</button>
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

export function ThreeYearGoals() {
  const state = usePlanner();
  const [editingId, setEditingId] = useState<string | null>(null);
  const goals = [...state.threeYearGoals].sort((a, b) => a.startYear - b.startYear);

  function remove(g: ThreeYearGoal) {
    const linked = linkedYearGoalCount(state, g.id);
    const msg =
      linked > 0
        ? `"${g.title}"에 연결된 1년 목표 ${linked}개의 연결이 해제됩니다. 삭제할까요?`
        : `"${g.title}"을(를) 삭제할까요?`;
    if (window.confirm(msg)) state.deleteThreeYearGoal(g.id);
  }

  return (
    <section className="page" aria-label="3년 목표 영역">
      <div className="page-head">
        <h2>3년 목표</h2>
        <p className="hint">가장 먼 방향입니다. 1년 목표를 여기에 연결할 수 있습니다(선택).</p>
      </div>
      <div className="card">
        <Form submitLabel="3년 목표 추가" onSubmit={(g) => state.addThreeYearGoal(g)} />
      </div>
      <ul className="goal-list">
        {goals.map((g) =>
          editingId === g.id ? (
            <li key={g.id} className="card">
              <Form
                initial={g}
                submitLabel="저장"
                onCancel={() => setEditingId(null)}
                onSubmit={(v) => {
                  const err = state.updateThreeYearGoal(g.id, v);
                  if (!err) setEditingId(null);
                  return err;
                }}
              />
            </li>
          ) : (
            <li key={g.id} className="card" aria-label={g.title}>
              <div className="row spread">
                <h3>
                  <span className="year-tag">
                    {g.startYear}–{g.startYear + 2}
                  </span>{' '}
                  {g.title}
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
              {g.description && <p className="description">{g.description}</p>}
              <ProgressBar value={threeYearGoalProgress(state, g.id)} label={`${g.title} 진행률`} />
              <p className="hint">연결된 1년 목표 {linkedYearGoalCount(state, g.id)}개</p>
            </li>
          ),
        )}
      </ul>
    </section>
  );
}
