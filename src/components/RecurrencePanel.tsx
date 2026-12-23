'use client';

import { useState, type FormEvent } from 'react';
import { DAY_LABEL, MAX_TITLE, PRIORITY_LABEL } from '../domain/types';
import type { Priority } from '../domain/types';
import { usePlanner } from '../store/usePlanner';

const ALL_DAYS = [0, 1, 2, 3, 4, 5, 6];

/** 반복 할 일 만들기·목록. startWeek: 새 반복이 시작할 주 */
export function RecurrencePanel({ startWeek }: { startWeek: string }) {
  const recurrences = usePlanner((s) => s.recurrences);
  const { addRecurrence, deleteRecurrence } = usePlanner();
  const [title, setTitle] = useState('');
  const [days, setDays] = useState<number[]>([]);
  const [priority, setPriority] = useState('');
  const [error, setError] = useState<string | null>(null);

  const toggle = (d: number) => setDays((cur) => (cur.includes(d) ? cur.filter((x) => x !== d) : [...cur, d]));

  function submit(e: FormEvent) {
    e.preventDefault();
    const err = addRecurrence({ title, days, priority: (priority || null) as Priority | null, startWeek });
    setError(err);
    if (!err) {
      setTitle('');
      setDays([]);
    }
  }

  const describe = (ds: number[]) => (ds.length === 7 ? '매일' : `매주 ${ds.map((d) => DAY_LABEL[d]).join('·')}`);

  return (
    <div className="card section">
      <div>
        <h3>반복 할 일</h3>
        <p className="hint">한 번 만들면 이번 주부터 매주 고른 요일에 할 일이 생깁니다. 지난 주에는 만들지 않습니다.</p>
      </div>
      <form className="recurrence-form" onSubmit={submit}>
        <input
          aria-label="반복 할 일 이름"
          maxLength={MAX_TITLE}
          placeholder="예: 아침 운동"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
        />
        <fieldset className="days">
          <legend className="sr-only">반복 요일</legend>
          {DAY_LABEL.map((l, i) => (
            <label key={l}>
              <input type="checkbox" checked={days.includes(i)} onChange={() => toggle(i)} />
              {l}
            </label>
          ))}
          <button type="button" className="quiet" onClick={() => setDays(days.length === 7 ? [] : ALL_DAYS)}>
            매일
          </button>
        </fieldset>
        <select aria-label="반복 우선순위" value={priority} onChange={(e) => setPriority(e.target.value)}>
          <option value="">우선순위 없음</option>
          {(Object.keys(PRIORITY_LABEL) as Priority[]).map((p) => (
            <option key={p} value={p}>
              {PRIORITY_LABEL[p]}
            </option>
          ))}
        </select>
        <button type="submit" className="soft">반복 추가</button>
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
      </form>
      {recurrences.length > 0 && (
        <ul className="recurrence-list">
          {recurrences.map((r) => (
            <li key={r.id} aria-label={`반복: ${r.title}`} className="row spread">
              <span>
                <strong>{r.title}</strong> <span className="hint">{describe(r.days)}</span>
              </span>
              <button
                className="quiet danger"
                onClick={() => {
                  if (window.confirm(`"${r.title}" 반복을 멈출까요? 이미 만든 할 일은 남습니다.`)) deleteRecurrence(r.id);
                }}
              >
                반복 삭제
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
