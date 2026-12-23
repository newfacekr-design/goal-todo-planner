'use client';

import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { formatWeekRange } from '../../domain/dates';
import { filterTasks, type DueFilter, type TaskFilter } from '../../domain/filter';
import { PRIORITY_LABEL, STATUSES, STATUS_LABEL } from '../../domain/types';
import type { Priority, Status } from '../../domain/types';
import { usePlanner } from '../../store/usePlanner';
import { TaskCard } from '../TaskCard';

const DUE_LABEL: Record<DueFilter, string> = { overdue: '마감 지남', thisWeek: '이번 주 마감', none: '마감 없음' };
const PRIORITIES = Object.keys(PRIORITY_LABEL) as Priority[];

/** URL 쿼리 ↔ 필터. 알 수 없는 값은 무시한다. */
function readFilter(q: URLSearchParams): TaskFilter {
  const pick = <T extends string>(v: string | null, allowed: readonly T[]) =>
    v && (allowed as readonly string[]).includes(v) ? (v as T) : undefined;
  return {
    query: q.get('q') ?? '',
    status: pick<Status>(q.get('status'), STATUSES),
    priority: pick<Priority>(q.get('priority'), PRIORITIES),
    due: pick<DueFilter>(q.get('due'), ['overdue', 'thisWeek', 'none']),
  };
}

/** 모든 주의 할 일 검색·필터. 조건은 URL 에 남아 새로고침·공유해도 유지된다. */
export function TaskSearch() {
  const pathname = usePathname();
  const params = useSearchParams();
  const state = usePlanner();
  const urlFilter = readFilter(params);
  // 검색어는 입력창이 직접 가진다. URL 로만 묶으면 useSearchParams 갱신이 전환(transition)이라
  // 글자를 칠 때마다 옛 값으로 되돌아가고, 한글 조합 입력도 깨진다. URL 에는 잠시 뒤 쓴다.
  const [query, setQuery] = useState(urlFilter.query ?? '');
  const filter: TaskFilter = { ...urlFilter, query };
  const results = filterTasks(state.tasks, filter);

  function update(key: string, value: string) {
    // 렌더 때의 params 가 아니라 지금 URL 에서 시작한다 (늦게 실행되는 검색어 쓰기가 다른 조건을 덮지 않도록)
    const next = new URLSearchParams(window.location.search);
    if (value) next.set(key, value);
    else next.delete(key);
    const qs = next.toString();
    // router.replace 는 서버 응답 뒤에야 URL 을 바꿔, 연달아 고르면 앞의 조건이 사라진다. 이것은 바로 바꾼다.
    window.history.replaceState(null, '', qs ? `${pathname}?${qs}` : pathname);
  }

  const urlQuery = urlFilter.query ?? '';
  /** 이 컴포넌트가 마지막으로 URL 에 쓴 검색어. 이것과 다른 URL 변화는 밖(뒤로 가기·링크)에서 온 것이다. */
  const lastWritten = useRef(urlQuery);

  // 뒤로/앞으로 가기나 링크로 URL 검색어가 바뀌면 입력창도 따라간다
  useEffect(() => {
    if (urlQuery === lastWritten.current) return;
    lastWritten.current = urlQuery;
    setQuery(urlQuery);
  }, [urlQuery]);

  useEffect(() => {
    if (query === urlQuery) return;
    const timer = setTimeout(() => {
      lastWritten.current = query;
      update('q', query);
    }, 300);
    return () => clearTimeout(timer);
    // update 는 렌더마다 새로 만들어지므로 의존성에서 뺀다 (query 가 바뀔 때만 쓴다)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query, urlQuery]);

  const active = Boolean(filter.query || filter.status || filter.priority || filter.due);

  return (
    <div className="page">
      <h2>전체 할 일</h2>
      <div className="card filters" role="search">
        <input
          aria-label="할 일 검색"
          type="search"
          placeholder="제목으로 검색"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <select aria-label="상태 필터" value={filter.status ?? ''} onChange={(e) => update('status', e.target.value)}>
          <option value="">모든 상태</option>
          {STATUSES.map((s) => (
            <option key={s} value={s}>
              {STATUS_LABEL[s]}
            </option>
          ))}
        </select>
        <select aria-label="우선순위 필터" value={filter.priority ?? ''} onChange={(e) => update('priority', e.target.value)}>
          <option value="">모든 우선순위</option>
          {PRIORITIES.map((p) => (
            <option key={p} value={p}>
              {PRIORITY_LABEL[p]}
            </option>
          ))}
        </select>
        <select aria-label="마감 필터" value={filter.due ?? ''} onChange={(e) => update('due', e.target.value)}>
          <option value="">마감 상관없음</option>
          {(Object.keys(DUE_LABEL) as DueFilter[]).map((d) => (
            <option key={d} value={d}>
              {DUE_LABEL[d]}
            </option>
          ))}
        </select>
        {active && (
          <button
            className="ghost"
            onClick={() => {
              setQuery('');
              window.history.replaceState(null, '', pathname);
            }}
          >
            조건 지우기
          </button>
        )}
      </div>

      <p className="hint" aria-live="polite" data-testid="result-count">
        {results.length}개
      </p>
      {results.length === 0 ? (
        <p className="empty">{active ? '조건에 맞는 할 일이 없습니다.' : '아직 할 일이 없습니다.'}</p>
      ) : (
        <ul className="task-list">
          {results.map((t) => (
            <li key={t.id} className="search-result">
              <Link href={`/week?w=${t.weekStart}`} className="hint">
                {formatWeekRange(t.weekStart)} 주간 계획 →
              </Link>
              <ul>
                <TaskCard task={t} draggable={false} />
              </ul>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
