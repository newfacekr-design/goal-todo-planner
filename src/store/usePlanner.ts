'use client';

import { create } from 'zustand';
import * as P from '../domain/planner';
import * as R from '../domain/recurrence';
import type { PlannerData, Recurrence, Status, Task, ThreeYearGoal, WeekGoal, WeekNote, YearGoal } from '../domain/types';

/**
 * 클라이언트 상태. 변경은 domain 함수로 먼저 화면에 반영하고(낙관적 갱신),
 * 저장은 대기열로 순서대로 보내고, 실패하면 syncError 를 띄운 뒤 서버 상태로 맞춘다.
 * 반복 펼치기와 이월은 서버가 결과를 정하므로 응답을 받아 반영한다.
 */

/** 액션은 실패하면 오류 문구를, 성공하면 null 을 돌려준다. */
type Err = string | null;

interface Actions {
  load: () => Promise<void>;
  dismissSyncError: () => void;
  addThreeYearGoal: (g: Omit<ThreeYearGoal, 'id'>) => Err;
  updateThreeYearGoal: (id: string, patch: Partial<Omit<ThreeYearGoal, 'id'>>) => Err;
  deleteThreeYearGoal: (id: string) => void;
  addYearGoal: (g: P.NewYearGoal) => Err;
  updateYearGoal: (id: string, patch: Partial<Omit<YearGoal, 'id'>>) => Err;
  deleteYearGoal: (id: string) => void;
  addWeekGoal: (g: Omit<WeekGoal, 'id'>) => Err;
  updateWeekGoal: (id: string, patch: Partial<Pick<WeekGoal, 'title' | 'yearGoalId'>>) => Err;
  deleteWeekGoal: (id: string) => void;
  setWeekNote: (weekStart: string, patch: Partial<WeekNote>) => void;
  addTask: (t: P.NewTask) => Err;
  updateTask: (id: string, patch: Partial<Omit<Task, 'id'>>) => Err;
  moveTask: (id: string, status: Status) => void;
  deleteTask: (id: string) => void;
  /** 반복을 만든다. 할 일은 materializeWeek 가 서버에서 만든다. */
  addRecurrence: (r: R.NewRecurrence) => Err;
  deleteRecurrence: (id: string) => void;
  /** 이 주에 아직 펼치지 않은 반복들을 서버에서 펼쳐 할 일을 받아온다 */
  materializeWeek: (weekStart: string) => void;
  /** from 주의 미완료 할 일을 to 주로 옮긴다 (서버 응답 기준으로 반영) */
  carryOver: (from: string, to: string) => void;
}

interface Meta {
  loadState: 'idle' | 'loading' | 'ready' | 'error';
  loadError: string | null;
  syncError: string | null;
}

export type PlannerState = PlannerData & Meta & Actions;

/** 아직 끝나지 않은 저장 요청 수. 0 보다 크면 페이지를 떠날 때 경고한다. */
let inFlight = 0;

/**
 * 저장 요청은 보낸 순서대로 하나씩 처리한다.
 * (할 일을 만들자마자 옮기면 PATCH 가 POST 보다 먼저 도착하는 일을 막는다)
 */
let writeQueue: Promise<void> = Promise.resolve();
/** 지금까지 대기열에 넣은 저장 수. 다시 불러오는 동안 새 저장이 생겼는지 알아보는 데 쓴다. */
let writeSeq = 0;
/** 저장이 실패해 서버 상태를 다시 불러와야 하는지 */
let needsResync = false;
/** 스토어가 만들어질 때 채워진다 */
let runResync: () => void = () => {};

function enqueue(send: () => Promise<unknown>, onError: (e: Error) => void) {
  inFlight++;
  writeSeq++;
  writeQueue = writeQueue
    .then(send)
    .then(
      () => undefined,
      (e: Error) => onError(e),
    )
    .finally(() => {
      inFlight--;
      if (inFlight === 0 && needsResync) runResync();
    });
}

async function request(method: string, url: string, body?: unknown): Promise<unknown> {
  const res = await fetch(url, {
    method,
    headers: body === undefined ? undefined : { 'content-type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  // 세션이 끝났으면 로그인 화면으로. 저장(GET 이 아닌 요청)은 배너를 먼저 띄우고 이어지는 다시 불러오기가 여기로 온다
  // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- 메모리에 남은 데이터까지 지우려고 새로 연다
  if (res.status === 401 && method === 'GET') window.location.assign('/login');
  if (!res.ok) {
    const msg = await res.json().then((j: { error?: string }) => j.error, () => undefined);
    throw new Error(msg ?? `서버 오류 (${res.status})`);
  }
  return res.status === 204 ? null : res.json();
}

/** 메모 입력은 키마다 저장하지 않고 잠시 모아서 보낸다 */
const NOTE_DEBOUNCE_MS = 400;
/** 같은 (반복, 주) 펼치기 요청을 두 번 보내지 않기 위해 (StrictMode 의 이펙트 두 번 실행 등) */
const pendingMaterialize = new Set<string>();
const noteTimers = new Map<string, { timer: ReturnType<typeof setTimeout>; patch: Partial<WeekNote> }>();

export const usePlanner = create<PlannerState>()((set, get) => {
  const data = (): PlannerData => {
    const { threeYearGoals, yearGoals, recurrences, weekGoals, weekNotes, tasks } = get();
    return { threeYearGoals, yearGoals, recurrences, weekGoals, weekNotes, tasks };
  };

  /**
   * 저장이 실패하면 서버 상태를 다시 불러온다.
   * 이전 화면 전체로 되돌리면 그 사이 성공한 다른 변경까지 지워지므로 되돌리지 않는다.
   * 대기 중인 저장이 없을 때만 불러오고, 불러오는 사이 새 변경이 생기면 결과를 버린 뒤
   * 그 저장이 끝났을 때 다시 불러온다 (새 변경을 옛 서버 상태로 덮지 않도록).
   */
  runResync = () => {
    const seq = writeSeq;
    request('GET', '/api/planner').then(
      (d) => {
        if (seq === writeSeq && inFlight === 0 && noteTimers.size === 0) {
          needsResync = false;
          set(d as PlannerData);
        }
      },
      () => {
        // 불러오기도 실패하면 화면은 그대로 두고 배너만 남긴다
      },
    );
  };
  const resync = (message: string) => {
    set({ syncError: message });
    needsResync = true;
  };

  /** next 를 즉시 반영하고 저장 대기열에 넣는다. 실패하면 서버 상태로 맞춘다. */
  const commit = (next: PlannerData, send: () => Promise<unknown>) => {
    set(next);
    enqueue(send, (e) => resync(`저장하지 못했습니다: ${e.message}`));
  };

  const apply = (r: P.Result, send: () => Promise<unknown>): Err => {
    if (!r.ok) return r.error;
    commit(r.data, send);
    return null;
  };

  return {
    ...P.emptyData(),
    loadState: 'idle',
    loadError: null,
    syncError: null,

    load: async () => {
      set({ loadState: 'loading', loadError: null });
      try {
        const d = (await request('GET', '/api/planner')) as PlannerData;
        set({ ...d, loadState: 'ready' });
      } catch (e) {
        set({ loadState: 'error', loadError: (e as Error).message });
      }
    },
    dismissSyncError: () => set({ syncError: null }),

    addThreeYearGoal: (g) => {
      const id = P.newId();
      const r = P.addThreeYearGoal(data(), g, id);
      return apply(r, () => request('POST', '/api/three-year-goals', r.ok ? r.data.threeYearGoals.at(-1) : null));
    },
    updateThreeYearGoal: (id, patch) =>
      apply(P.updateThreeYearGoal(data(), id, patch), () => request('PATCH', `/api/three-year-goals/${id}`, patch)),
    deleteThreeYearGoal: (id) =>
      commit(P.deleteThreeYearGoal(data(), id), () => request('DELETE', `/api/three-year-goals/${id}`)),

    addYearGoal: (g) => {
      const id = P.newId();
      const r = P.addYearGoal(data(), g, id);
      return apply(r, () => request('POST', '/api/year-goals', r.ok ? r.data.yearGoals.at(-1) : null));
    },
    updateYearGoal: (id, patch) => apply(P.updateYearGoal(data(), id, patch), () => request('PATCH', `/api/year-goals/${id}`, patch)),
    deleteYearGoal: (id) => commit(P.deleteYearGoal(data(), id), () => request('DELETE', `/api/year-goals/${id}`)),

    addWeekGoal: (g) => {
      const id = P.newId();
      const r = P.addWeekGoal(data(), g, id);
      return apply(r, () => request('POST', '/api/week-goals', r.ok ? r.data.weekGoals.at(-1) : null));
    },
    updateWeekGoal: (id, patch) => apply(P.updateWeekGoal(data(), id, patch), () => request('PATCH', `/api/week-goals/${id}`, patch)),
    deleteWeekGoal: (id) => commit(P.deleteWeekGoal(data(), id), () => request('DELETE', `/api/week-goals/${id}`)),

    setWeekNote: (weekStart, patch) => {
      set(P.setWeekNote(data(), weekStart, patch));
      const pending = noteTimers.get(weekStart);
      if (pending) clearTimeout(pending.timer);
      const merged = { ...pending?.patch, ...patch };
      const timer = setTimeout(() => {
        noteTimers.delete(weekStart);
        enqueue(
          () => request('PATCH', `/api/week-notes/${weekStart}`, merged),
          (e) => resync(`메모를 저장하지 못했습니다: ${e.message}`),
        );
      }, NOTE_DEBOUNCE_MS);
      noteTimers.set(weekStart, { timer, patch: merged });
    },

    addTask: (t) => {
      const id = P.newId();
      const r = P.addTask(data(), t, id);
      return apply(r, () => request('POST', '/api/tasks', r.ok ? r.data.tasks.at(-1) : null));
    },
    updateTask: (id, patch) => apply(P.updateTask(data(), id, patch), () => request('PATCH', `/api/tasks/${id}`, patch)),
    moveTask: (id, status) => commit(P.moveTask(data(), id, status), () => request('PATCH', `/api/tasks/${id}`, { status })),
    deleteTask: (id) => commit(P.deleteTask(data(), id), () => request('DELETE', `/api/tasks/${id}`)),

    addRecurrence: (input) => {
      const id = P.newId();
      const r = R.addRecurrence(data(), input, id);
      // materializedWeeks 는 서버 스키마가 버린다 (서버가 관리)
      return apply(r, () => request('POST', '/api/recurrences', r.ok ? r.data.recurrences.at(-1) : null));
    },
    deleteRecurrence: (id) => commit(R.deleteRecurrence(data(), id), () => request('DELETE', `/api/recurrences/${id}`)),

    materializeWeek: (weekStart) => {
      for (const rec of get().recurrences) {
        const key = `${rec.id}:${weekStart}`;
        if (!R.needsMaterialize(rec, weekStart) || pendingMaterialize.has(key)) continue;
        pendingMaterialize.add(key);
        enqueue(
          async () => {
            try {
              const res = (await request('POST', `/api/recurrences/${rec.id}/materialize`, { weekStart })) as {
                recurrence: Recurrence;
                created: Task[];
              };
              const cur = data();
              const known = new Set(cur.tasks.map((t) => t.id));
              set({
                recurrences: cur.recurrences.map((x) => (x.id === rec.id ? res.recurrence : x)),
                tasks: [...cur.tasks, ...res.created.filter((t) => !known.has(t.id))],
              });
            } finally {
              pendingMaterialize.delete(key);
            }
          },
          (e) => resync(`반복 할 일을 만들지 못했습니다: ${e.message}`),
        );
      }
    },

    carryOver: (from, to) => {
      enqueue(
        async () => {
          const { movedIds } = (await request('POST', '/api/tasks/carry-over', { from, to })) as { movedIds: string[] };
          const moved = new Set(movedIds);
          set({
            tasks: data().tasks.map((t) => (moved.has(t.id) ? { ...t, weekStart: to, day: null, weekGoalId: null } : t)),
          });
        },
        (e) => resync(`할 일을 옮기지 못했습니다: ${e.message}`),
      );
    },
  };
});

/** 탭을 닫거나 다른 페이지로 갈 때 대기 중인 메모를 바로 보낸다 */
if (typeof window !== 'undefined') {
  window.addEventListener('beforeunload', (e) => {
    if (inFlight > 0) e.preventDefault();
  });
  window.addEventListener('pagehide', () => {
    for (const [weekStart, { timer, patch }] of noteTimers) {
      clearTimeout(timer);
      void fetch(`/api/week-notes/${weekStart}`, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(patch),
        keepalive: true,
      });
    }
    noteTimers.clear();
  });
}
