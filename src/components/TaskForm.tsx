'use client';

import { useState, type FormEvent } from 'react';
import { DAY_LABEL, MAX_TITLE, PRIORITY_LABEL } from '../domain/types';
import type { Day, Priority, Task, WeekGoal } from '../domain/types';

export interface TaskFormValues {
  title: string;
  weekGoalId: string | null;
  day: Day | null;
  priority: Priority | null;
  dueDate: string | null;
}

interface Props {
  weekGoals: WeekGoal[];
  initial?: Task;
  submitLabel: string;
  /** 오류 문구를 돌려주면 폼에 표시하고 입력을 유지한다 */
  onSubmit: (v: TaskFormValues) => string | null;
  onCancel?: () => void;
}

export function TaskForm({ weekGoals, initial, submitLabel, onSubmit, onCancel }: Props) {
  const [title, setTitle] = useState(initial?.title ?? '');
  const [weekGoalId, setWeekGoalId] = useState(initial?.weekGoalId ?? '');
  const [day, setDay] = useState(initial?.day == null ? '' : String(initial.day));
  const [priority, setPriority] = useState(initial?.priority ?? '');
  const [dueDate, setDueDate] = useState(initial?.dueDate ?? '');
  const [error, setError] = useState<string | null>(null);

  function submit(e: FormEvent) {
    e.preventDefault();
    const err = onSubmit({
      title,
      weekGoalId: weekGoalId || null,
      day: day === '' ? null : (Number(day) as Day),
      priority: (priority || null) as Priority | null,
      dueDate: dueDate || null,
    });
    setError(err);
    if (!err && !initial) {
      setTitle('');
    }
  }

  return (
    <form className="task-form" onSubmit={submit}>
      <input
        aria-label="할 일 이름"
        maxLength={MAX_TITLE}
        placeholder="할 일을 입력하세요"
        value={title}
        onChange={(e) => setTitle(e.target.value)}
      />
      <select aria-label="주간 목표" value={weekGoalId} onChange={(e) => setWeekGoalId(e.target.value)}>
        <option value="">주간 목표 없음</option>
        {weekGoals.map((g) => (
          <option key={g.id} value={g.id}>
            {g.title}
          </option>
        ))}
      </select>
      <select aria-label="요일" value={day} onChange={(e) => setDay(e.target.value)}>
        <option value="">요일 미정</option>
        {DAY_LABEL.map((l, i) => (
          <option key={l} value={i}>
            {l}요일
          </option>
        ))}
      </select>
      <select aria-label="우선순위" value={priority} onChange={(e) => setPriority(e.target.value)}>
        <option value="">우선순위 없음</option>
        {(Object.keys(PRIORITY_LABEL) as Priority[]).map((p) => (
          <option key={p} value={p}>
            {PRIORITY_LABEL[p]}
          </option>
        ))}
      </select>
      <input aria-label="마감일" type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
      <button type="submit">{submitLabel}</button>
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
