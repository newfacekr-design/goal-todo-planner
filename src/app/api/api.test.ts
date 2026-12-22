// @vitest-environment node
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { closeDb, getDb } from '../../lib/mongo';
import { loginAs } from '../../test/session';
import * as planner from './planner/route';
import * as yearGoals from './year-goals/route';
import * as yearGoal from './year-goals/[id]/route';
import * as weekGoals from './week-goals/route';
import * as weekGoal from './week-goals/[id]/route';
import * as tasks from './tasks/route';
import * as task from './tasks/[id]/route';
import * as weekNote from './week-notes/[weekStart]/route';

const W = '2026-12-21';
let mongo: MongoMemoryServer;

const body = (method: string, data?: unknown) =>
  new Request('http://test/api', {
    method,
    headers: { 'content-type': 'application/json' },
    body: data === undefined ? undefined : JSON.stringify(data),
  });
const ctx = <K extends string>(k: K, v: string) => ({ params: Promise.resolve({ [k]: v } as Record<K, string>) });

async function load() {
  return (await planner.GET()).json();
}

beforeAll(async () => {
  mongo = await MongoMemoryServer.create();
  process.env.MONGODB_URI = mongo.getUri();
  process.env.MONGODB_DB = 'planner-test';
});

afterAll(async () => {
  await closeDb();
  await mongo?.stop();
});

beforeEach(async () => {
  await (await getDb()).dropDatabase();
  await closeDb(); // 인덱스를 다시 만들도록
  await loginAs('1');
});

describe('API (MongoDB)', () => {
  it('1년 목표 → 주간 목표 → 할 일 연결과 진행률 데이터가 저장된다', async () => {
    let r = await yearGoals.POST(body('POST', { id: 'y1', title: ' 취업 ', description: '백엔드', year: 2027 }));
    expect(r.status).toBe(201);
    expect((await r.json()).title).toBe('취업');

    r = await weekGoals.POST(body('POST', { id: 'w1', weekStart: W, title: '알고리즘', yearGoalId: 'y1' }));
    expect(r.status).toBe(201);

    r = await tasks.POST(body('POST', { id: 't1', title: '문제 3개', weekStart: W, weekGoalId: 'w1', day: 0 }));
    expect(r.status).toBe(201);

    r = await task.PATCH(body('PATCH', { status: 'done', priority: 'high' }), ctx('id', 't1'));
    expect(await r.json()).toMatchObject({ id: 't1', status: 'done', priority: 'high', day: 0 });

    const data = await load();
    expect(data.yearGoals).toEqual([{ id: 'y1', title: '취업', description: '백엔드', year: 2027, threeYearGoalId: null }]);
    expect(data.weekGoals).toEqual([{ id: 'w1', weekStart: W, title: '알고리즘', yearGoalId: 'y1' }]);
    expect(data.tasks[0]).toMatchObject({ id: 't1', weekGoalId: 'w1', status: 'done' });
  });

  it('주간 목표는 6번째부터 400 으로 거부된다', async () => {
    await yearGoals.POST(body('POST', { id: 'y1', title: 'g', year: 2027 }));
    for (let i = 0; i < 5; i++) {
      const r = await weekGoals.POST(body('POST', { id: `w${i}`, weekStart: W, title: `g${i}`, yearGoalId: 'y1' }));
      expect(r.status).toBe(201);
    }
    const r = await weekGoals.POST(body('POST', { id: 'w6', weekStart: W, title: 'g6', yearGoalId: 'y1' }));
    expect(r.status).toBe(400);
    expect((await r.json()).error).toBe('주간 목표는 최대 5개까지 만들 수 있습니다.');
  });

  it('없는 1년 목표에는 연결할 수 없다', async () => {
    const r = await weekGoals.POST(body('POST', { id: 'w1', weekStart: W, title: 'x', yearGoalId: 'nope' }));
    expect(r.status).toBe(400);
  });

  it('1년 목표를 지우면 주간 목표 연결이, 주간 목표를 지우면 할 일 연결이 풀린다', async () => {
    await yearGoals.POST(body('POST', { id: 'y1', title: 'g', year: 2027 }));
    await weekGoals.POST(body('POST', { id: 'w1', weekStart: W, title: 'w', yearGoalId: 'y1' }));
    await tasks.POST(body('POST', { id: 't1', title: 't', weekStart: W, weekGoalId: 'w1' }));

    expect((await yearGoal.DELETE(body('DELETE'), ctx('id', 'y1'))).status).toBe(204);
    let data = await load();
    expect(data.weekGoals[0].yearGoalId).toBeNull();

    expect((await weekGoal.DELETE(body('DELETE'), ctx('id', 'w1'))).status).toBe(204);
    data = await load();
    expect(data.tasks[0].weekGoalId).toBeNull();

    expect((await yearGoal.DELETE(body('DELETE'), ctx('id', 'y1'))).status).toBe(404);
  });

  it('주간 메모와 회고는 따로 저장된다', async () => {
    let r = await weekNote.PATCH(body('PATCH', { memo: '메모' }), ctx('weekStart', W));
    expect(await r.json()).toEqual({ memo: '메모', retrospective: '' });
    r = await weekNote.PATCH(body('PATCH', { retrospective: '회고' }), ctx('weekStart', W));
    expect(await r.json()).toEqual({ memo: '메모', retrospective: '회고' });
    expect((await load()).weekNotes).toEqual({ [W]: { memo: '메모', retrospective: '회고' } });
  });

  it('형식이 틀린 요청은 400', async () => {
    expect((await tasks.POST(body('POST', { id: 't', title: 'x', weekStart: '2026-12-22' }))).status).toBe(400); // 화요일
    expect((await tasks.POST(body('POST', { id: 't', title: 'x', weekStart: W, status: 'nope' }))).status).toBe(400);
    expect((await task.PATCH(body('PATCH', { foo: 1 }), ctx('id', 't'))).status).toBe(400);
    expect((await weekNote.PATCH(body('PATCH', { memo: 'x' }), ctx('weekStart', 'bad'))).status).toBe(400);
    const bad = new Request('http://test', { method: 'POST', body: '{' });
    expect((await yearGoals.POST(bad)).status).toBe(400);
  });

  it('없는 날짜와 다른 주의 주간 목표 연결은 400', async () => {
    expect((await tasks.POST(body('POST', { id: 't', title: 'x', weekStart: W, dueDate: '2026-02-31' }))).status).toBe(400);
    await yearGoals.POST(body('POST', { id: 'y1', title: 'g', year: 2027 }));
    await weekGoals.POST(body('POST', { id: 'w1', weekStart: W, title: 'w', yearGoalId: 'y1' }));
    const other = '2026-12-28';
    expect((await tasks.POST(body('POST', { id: 't1', title: 'x', weekStart: other, weekGoalId: 'w1' }))).status).toBe(400);
    expect((await tasks.POST(body('POST', { id: 't2', title: 'x', weekStart: W, weekGoalId: 'w1' }))).status).toBe(201);
    // 주를 옮기면서 연결을 그대로 두면 거부
    expect((await task.PATCH(body('PATCH', { weekStart: other }), ctx('id', 't2'))).status).toBe(400);
    expect((await task.PATCH(body('PATCH', { weekStart: other, weekGoalId: null }), ctx('id', 't2'))).status).toBe(200);
  });

  it('메모와 회고를 한 번에 보내도 저장된다', async () => {
    const r = await weekNote.PATCH(body('PATCH', { memo: 'm', retrospective: 'r' }), ctx('weekStart', W));
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({ memo: 'm', retrospective: 'r' });
  });

  it('같은 id 로 두 번 만들면 409', async () => {
    await yearGoals.POST(body('POST', { id: 'y1', title: 'g', year: 2027 }));
    expect((await yearGoals.POST(body('POST', { id: 'y1', title: 'g', year: 2027 }))).status).toBe(409);
  });
});
