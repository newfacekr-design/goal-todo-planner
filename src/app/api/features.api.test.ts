// @vitest-environment node
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { closeDb, getDb } from '../../lib/mongo';
import { loginAs } from '../../test/session';
import * as planner from './planner/route';
import * as threeYears from './three-year-goals/route';
import * as threeYear from './three-year-goals/[id]/route';
import * as yearGoals from './year-goals/route';
import * as yearGoal from './year-goals/[id]/route';
import * as recurrences from './recurrences/route';
import * as recurrence from './recurrences/[id]/route';
import * as materialize from './recurrences/[id]/materialize/route';
import * as carry from './tasks/carry-over/route';
import * as tasks from './tasks/route';
import * as task from './tasks/[id]/route';

const W = '2026-12-21';
const NEXT = '2026-12-28';
const PREV = '2026-12-14';
let mongo: MongoMemoryServer;

const req = (method: string, data?: unknown) =>
  new Request('http://test/api', { method, body: data === undefined ? undefined : JSON.stringify(data) });
const ctx = (id: string) => ({ params: Promise.resolve({ id }) });
const load = async () => (await planner.GET()).json();

beforeAll(async () => {
  mongo = await MongoMemoryServer.create();
  process.env.MONGODB_URI = mongo.getUri();
  process.env.MONGODB_DB = 'planner-features-test';
});
afterAll(async () => {
  await closeDb();
  await mongo?.stop();
});
beforeEach(async () => {
  await (await getDb()).dropDatabase();
  await closeDb();
  await loginAs('1');
});

describe('3년 목표 API', () => {
  it('만들고 1년 목표에 연결하며, 지우면 연결이 풀린다', async () => {
    let r = await threeYears.POST(req('POST', { id: 'z1', title: ' 개발자 ', startYear: 2027 }));
    expect(r.status).toBe(201);
    expect(await r.json()).toEqual({ id: 'z1', title: '개발자', description: '', startYear: 2027 });

    r = await yearGoals.POST(req('POST', { id: 'y1', title: '취업', year: 2027, threeYearGoalId: 'z1' }));
    expect(r.status).toBe(201);
    r = await yearGoals.POST(req('POST', { id: 'y2', title: '건강', year: 2027 }));
    expect((await r.json()).threeYearGoalId).toBeNull();

    r = await threeYear.PATCH(req('PATCH', { description: '3년 뒤 시니어' }), ctx('z1'));
    expect(await r.json()).toMatchObject({ title: '개발자', description: '3년 뒤 시니어' });

    expect((await threeYear.DELETE(req('DELETE'), ctx('z1'))).status).toBe(204);
    const data = await load();
    expect(data.threeYearGoals).toEqual([]);
    expect(data.yearGoals.map((g: { threeYearGoalId: unknown }) => g.threeYearGoalId)).toEqual([null, null]);
    expect((await threeYear.DELETE(req('DELETE'), ctx('z1'))).status).toBe(404);
  });

  it('없는 3년 목표 연결은 400 (생성·수정 모두)', async () => {
    expect((await yearGoals.POST(req('POST', { id: 'y', title: 'g', year: 2027, threeYearGoalId: 'nope' }))).status).toBe(400);
    await yearGoals.POST(req('POST', { id: 'y1', title: 'g', year: 2027 }));
    expect((await yearGoal.PATCH(req('PATCH', { threeYearGoalId: 'nope' }), ctx('y1'))).status).toBe(400);
  });

  it('PATCH 로 제목만 바꿔도 설명이 지워지지 않는다', async () => {
    await yearGoals.POST(req('POST', { id: 'y1', title: 'g', description: '중요한 설명', year: 2027 }));
    const r = await yearGoal.PATCH(req('PATCH', { title: '새 이름' }), ctx('y1'));
    expect(await r.json()).toMatchObject({ title: '새 이름', description: '중요한 설명' });
  });
});

describe('반복 할 일 API', () => {
  it('주마다 한 번만 펼치고, 지운 할 일을 되살리지 않는다', async () => {
    let r = await recurrences.POST(req('POST', { id: 'r1', title: '운동', days: [4, 0], priority: 'high', startWeek: W }));
    expect(r.status).toBe(201);
    expect((await r.json()).days).toEqual([0, 4]);

    r = await materialize.POST(req('POST', { weekStart: W }), ctx('r1'));
    const first = await r.json();
    expect(first.created.map((t: { id: string; day: number }) => [t.id, t.day])).toEqual([
      [`r1:${W}:0`, 0],
      [`r1:${W}:4`, 4],
    ]);
    expect(first.recurrence.materializedWeeks).toEqual([W]);

    r = await materialize.POST(req('POST', { weekStart: W }), ctx('r1'));
    expect((await r.json()).created).toEqual([]);

    await task.DELETE(req('DELETE'), ctx(`r1:${W}:0`));
    r = await materialize.POST(req('POST', { weekStart: W }), ctx('r1'));
    expect((await r.json()).created).toEqual([]);
    expect((await load()).tasks).toHaveLength(1);

    // 시작 주 이전에는 만들지 않는다
    r = await materialize.POST(req('POST', { weekStart: PREV }), ctx('r1'));
    expect((await r.json()).created).toEqual([]);

    // 동시에 두 번 불러도 한 번만 만든다
    const [a, b] = await Promise.all([
      materialize.POST(req('POST', { weekStart: NEXT }), ctx('r1')),
      materialize.POST(req('POST', { weekStart: NEXT }), ctx('r1')),
    ]);
    const createdCounts = [(await a.json()).created.length, (await b.json()).created.length].sort();
    expect(createdCounts).toEqual([0, 2]);

    // 반복을 지워도 할 일은 남는다
    expect((await recurrence.DELETE(req('DELETE'), ctx('r1'))).status).toBe(204);
    const data = await load();
    expect(data.recurrences).toEqual([]);
    expect(data.tasks).toHaveLength(3);
    expect(data.tasks.every((t: { recurrenceId: string }) => t.recurrenceId === 'r1')).toBe(true);
    expect((await materialize.POST(req('POST', { weekStart: W }), ctx('r1'))).status).toBe(404);
  });

  it('잘못된 반복은 400', async () => {
    const bad = [
      { id: 'a', title: '', days: [0], startWeek: W },
      { id: 'b', title: 'x', days: [], startWeek: W },
      { id: 'c', title: 'x', days: [7], startWeek: W },
      { id: 'd', title: 'x', days: [1, 1], startWeek: W },
      { id: 'e', title: 'x', days: [1], startWeek: '2026-12-22' },
    ];
    for (const body of bad) expect((await recurrences.POST(req('POST', body))).status).toBe(400);
    await recurrences.POST(req('POST', { id: 'r', title: 'x', days: [1], startWeek: W }));
    expect((await materialize.POST(req('POST', { weekStart: '2026-12-23' }), ctx('r'))).status).toBe(400);
  });
});

describe('미완료 이월 API', () => {
  it('미완료·비반복만 옮기고 요일·주간 목표를 풀며, 옮긴 id 를 돌려준다', async () => {
    await yearGoals.POST(req('POST', { id: 'y1', title: 'y', year: 2026 }));
    const { POST: wg } = await import('./week-goals/route');
    await wg(req('POST', { id: 'w1', weekStart: PREV, title: 'w', yearGoalId: 'y1' }));
    await tasks.POST(req('POST', { id: 'a', title: 'a', weekStart: PREV, day: 1, weekGoalId: 'w1' }));
    await tasks.POST(req('POST', { id: 'b', title: 'b', weekStart: PREV, status: 'doing' }));
    await tasks.POST(req('POST', { id: 'c', title: 'c', weekStart: PREV, status: 'done' }));
    await recurrences.POST(req('POST', { id: 'r', title: 'r', days: [2], startWeek: PREV }));
    await materialize.POST(req('POST', { weekStart: PREV }), ctx('r'));

    const r = await carry.POST(req('POST', { from: PREV, to: W }));
    expect(r.status).toBe(200);
    expect((await r.json()).movedIds.sort()).toEqual(['a', 'b']);
    const byId = Object.fromEntries((await load()).tasks.map((t: { id: string }) => [t.id, t]));
    expect(byId.a).toMatchObject({ weekStart: W, day: null, weekGoalId: null });
    expect(byId.b).toMatchObject({ weekStart: W, status: 'doing' });
    expect(byId.c.weekStart).toBe(PREV);
    expect(byId[`r:${PREV}:2`].weekStart).toBe(PREV);

    // 다시 하면 옮길 것이 없다
    expect((await (await carry.POST(req('POST', { from: PREV, to: W }))).json()).movedIds).toEqual([]);
  });

  it('뒤로 옮기기·월요일이 아닌 날은 400', async () => {
    expect((await carry.POST(req('POST', { from: W, to: W }))).status).toBe(400);
    expect((await carry.POST(req('POST', { from: W, to: PREV }))).status).toBe(400);
    expect((await carry.POST(req('POST', { from: '2026-12-15', to: W }))).status).toBe(400);
  });
});

describe('기존 데이터 호환', () => {
  it('새 필드가 없는 예전 문서는 null 로 채워 돌려주고, 이월 대상에도 들어간다', async () => {
    const db = await getDb();
    await db.collection('yearGoals').insertOne({ _id: 'old-y' as never, title: '예전', description: '', year: 2026, user_id: '1' });
    await db.collection('tasks').insertOne({
      _id: 'old-t' as never, title: '예전 할 일', status: 'todo', weekStart: PREV, day: null, weekGoalId: null, priority: null, dueDate: null, user_id: '1',
    });
    const data = await load();
    expect(data.threeYearGoals).toEqual([]);
    expect(data.recurrences).toEqual([]);
    expect(data.yearGoals[0].threeYearGoalId).toBeNull();
    expect(data.tasks[0].recurrenceId).toBeNull();
    expect((await (await carry.POST(req('POST', { from: PREV, to: W }))).json()).movedIds).toEqual(['old-t']);
  });
});
