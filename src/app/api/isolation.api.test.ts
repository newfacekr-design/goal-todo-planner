// @vitest-environment node
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { closeDb, getDb } from '../../lib/mongo';
import { userDb } from '../../lib/userDb';
import { jar } from '../../test/cookies';
import { loginAs } from '../../test/session';
import * as planner from './planner/route';
import * as recurrence from './recurrences/[id]/route';
import * as materialize from './recurrences/[id]/materialize/route';
import * as recurrences from './recurrences/route';
import * as task from './tasks/[id]/route';
import * as carry from './tasks/carry-over/route';
import * as tasks from './tasks/route';
import * as threeYear from './three-year-goals/[id]/route';
import * as threeYears from './three-year-goals/route';
import * as weekGoal from './week-goals/[id]/route';
import * as weekGoals from './week-goals/route';
import * as weekNote from './week-notes/[weekStart]/route';
import * as yearGoal from './year-goals/[id]/route';
import * as yearGoals from './year-goals/route';

const W = '2026-12-21';
const NEXT = '2026-12-28';
const COLLECTIONS = ['threeYearGoals', 'yearGoals', 'recurrences', 'weekGoals', 'tasks', 'weekNotes'];
let mongo: MongoMemoryServer;

const req = (method: string, data?: unknown) =>
  new Request('http://test/api', { method, body: data === undefined ? undefined : JSON.stringify(data) });
const ctx = (id: string) => ({ params: Promise.resolve({ id }) });
const week = { params: Promise.resolve({ weekStart: W }) };
const load = async () => (await planner.GET()).json();
const dump = async () => {
  const db = await getDb();
  return Promise.all(COLLECTIONS.map((c) => db.collection(c).find().sort({ _id: 1 }).toArray()));
};

/** 지금 로그인한 사용자로 컬렉션마다 문서를 하나씩 만든다 */
async function seed() {
  const all = [
    await threeYears.POST(req('POST', { id: 'z', title: '3년', startYear: 2027 })),
    await yearGoals.POST(req('POST', { id: 'y', title: '1년', year: 2027, threeYearGoalId: 'z' })),
    await weekGoals.POST(req('POST', { id: 'w', weekStart: W, title: '주간', yearGoalId: 'y' })),
    await tasks.POST(req('POST', { id: 't', title: '할 일', weekStart: W, weekGoalId: 'w' })),
    await recurrences.POST(req('POST', { id: 'r', title: '반복', days: [0], startWeek: W })),
  ];
  expect(all.map((r) => r.status)).toEqual([201, 201, 201, 201, 201]);
  for (const r of all) expect(await r.json()).not.toHaveProperty('user_id');
  const note = await weekNote.PATCH(req('PATCH', { memo: 'A 의 메모' }), week);
  expect(await note.json()).toEqual({ memo: 'A 의 메모', retrospective: '' });
}

beforeAll(async () => {
  mongo = await MongoMemoryServer.create();
  process.env.MONGODB_URI = mongo.getUri();
  process.env.MONGODB_DB = 'planner-isolation-test';
});
afterAll(async () => {
  await closeDb();
  await mongo?.stop();
});
beforeEach(async () => {
  await (await getDb()).dropDatabase();
  await closeDb();
  await loginAs('A');
  await seed();
});

describe('사용자별 격리', () => {
  it('모든 문서에 user_id 가 저장되고(수정 뒤에도) 응답에는 나오지 않는다', async () => {
    expect((await task.PATCH(req('PATCH', { title: '바꿈' }), ctx('t'))).status).toBe(200);
    for (const docs of await dump()) {
      expect(docs).toHaveLength(1);
      expect(docs[0].user_id).toBe('A');
    }
    const data = await load();
    expect(JSON.stringify(data)).not.toContain('user_id');
    expect(data.weekNotes).toEqual({ [W]: { memo: 'A 의 메모', retrospective: '' } });
  });

  it('다른 사용자는 볼 수도, 고칠 수도, 지울 수도 없다', async () => {
    const before = await dump();
    await loginAs('B');
    expect(await load()).toEqual({
      threeYearGoals: [], yearGoals: [], recurrences: [], weekGoals: [], tasks: [], weekNotes: {},
    });
    const patch = req.bind(null, 'PATCH', { title: '훔침' });
    const results = [
      await threeYear.PATCH(patch(), ctx('z')),
      await yearGoal.PATCH(patch(), ctx('y')),
      await weekGoal.PATCH(patch(), ctx('w')),
      await task.PATCH(patch(), ctx('t')),
      await threeYear.DELETE(req('DELETE'), ctx('z')),
      await yearGoal.DELETE(req('DELETE'), ctx('y')),
      await weekGoal.DELETE(req('DELETE'), ctx('w')),
      await task.DELETE(req('DELETE'), ctx('t')),
      await recurrence.DELETE(req('DELETE'), ctx('r')),
      await materialize.POST(req('POST', { weekStart: W }), ctx('r')),
    ];
    expect(results.map((r) => r.status)).toEqual(Array(10).fill(404));
    // 남의 목표에 연결하거나 남의 할 일을 이월할 수도 없다
    expect((await tasks.POST(req('POST', { id: 't2', title: 'x', weekStart: W, weekGoalId: 'w' }))).status).toBe(400);
    expect(await (await carry.POST(req('POST', { from: W, to: NEXT }))).json()).toEqual({ movedIds: [] });
    // 같은 id 로 만들어 덮어쓸 수도 없다
    expect((await tasks.POST(req('POST', { id: 't', title: '덮어쓰기', weekStart: W }))).status).toBe(409);
    expect(await dump()).toEqual(before);
  });

  it('요청 본문의 user_id 로 주인을 바꿀 수 없다', async () => {
    await tasks.POST(req('POST', { id: 't2', title: 'x', weekStart: W, user_id: 'B' }));
    await task.PATCH(req('PATCH', { title: 'y', user_id: 'B' }), ctx('t'));
    await weekNote.PATCH(req('PATCH', { memo: 'm', user_id: 'B' }), week);
    const owners = (await dump()).flat().map((d) => d.user_id);
    expect(new Set(owners)).toEqual(new Set(['A']));
  });

  it('두 사용자가 같은 주의 메모를 각각 가진다', async () => {
    await loginAs('B');
    await weekNote.PATCH(req('PATCH', { memo: 'B 의 메모' }), week);
    expect((await load()).weekNotes[W].memo).toBe('B 의 메모');
    await loginAs('A');
    expect((await load()).weekNotes[W].memo).toBe('A 의 메모');
  });

  it('로그인하지 않으면 모든 API 가 401 이고 아무것도 바뀌지 않는다', async () => {
    const before = await dump();
    jar.values.clear();
    const goal = { title: 'g' };
    const results = [
      await planner.GET(),
      await threeYears.POST(req('POST', { id: 'n', ...goal, startYear: 2027 })),
      await yearGoals.POST(req('POST', { id: 'n', ...goal, year: 2027 })),
      await weekGoals.POST(req('POST', { id: 'n', ...goal, weekStart: W, yearGoalId: 'y' })),
      await tasks.POST(req('POST', { id: 'n', ...goal, weekStart: W })),
      await recurrences.POST(req('POST', { id: 'n', ...goal, days: [0], startWeek: W })),
      await threeYear.PATCH(req('PATCH', goal), ctx('z')),
      await yearGoal.PATCH(req('PATCH', goal), ctx('y')),
      await weekGoal.PATCH(req('PATCH', goal), ctx('w')),
      await task.PATCH(req('PATCH', goal), ctx('t')),
      await weekNote.PATCH(req('PATCH', { memo: 'x' }), week),
      await threeYear.DELETE(req('DELETE'), ctx('z')),
      await yearGoal.DELETE(req('DELETE'), ctx('y')),
      await weekGoal.DELETE(req('DELETE'), ctx('w')),
      await task.DELETE(req('DELETE'), ctx('t')),
      await recurrence.DELETE(req('DELETE'), ctx('r')),
      await materialize.POST(req('POST', { weekStart: W }), ctx('r')),
      await carry.POST(req('POST', { from: W, to: NEXT })),
    ];
    expect(results.map((r) => r.status)).toEqual(Array(18).fill(401));
    expect(await dump()).toEqual(before);
  });

  it('userDb 는 격리하지 않는 메서드를 거부한다', async () => {
    const c = userDb(await getDb(), 'A').collection('tasks');
    expect(() => c.aggregate([])).toThrow('격리');
    expect(() => c.deleteMany({})).toThrow('격리');
    expect(() => userDb({} as never, '')).toThrow();
  });
});
