// @vitest-environment node
import { afterAll, beforeAll, beforeEach, expect, it } from 'vitest';
import { MongoClient, type Db } from 'mongodb';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { migrateUserId } from '../../scripts/migrate-user-id';
import { loadAll } from './repo';
import { userDb } from './userDb';

const NAMES = ['threeYearGoals', 'yearGoals', 'recurrences', 'weekGoals', 'tasks', 'weekNotes'];
let mongo: MongoMemoryServer;
let client: MongoClient;
let db: Db;

const put = (name: string, doc: { _id: string; [k: string]: unknown }) => db.collection<{ _id: string }>(name).insertOne(doc);
const dump = () => Promise.all(NAMES.map((n) => db.collection(n).find().sort({ _id: 1 }).toArray()));

beforeAll(async () => {
  mongo = await MongoMemoryServer.create();
  client = await new MongoClient(mongo.getUri()).connect();
  db = client.db('migrate-test');
});
afterAll(async () => {
  await client?.close();
  await mongo?.stop();
});
beforeEach(async () => {
  await db.dropDatabase();
  await put('users', { _id: '1', username: 'me' });
  for (const n of NAMES.slice(0, 5)) await put(n, { _id: `old-${n}`, title: n });
  await put('weekNotes', { _id: '2026-12-14', memo: '예전 메모', retrospective: '예전 회고' });
  await put('tasks', { _id: 'other', title: '남의 것', user_id: '2' });
});

it('미리보기는 개수만 세고 아무것도 쓰지 않는다', async () => {
  const before = await dump();
  const r = await migrateUserId(db, 'me', false);
  expect(r).toEqual({ moved: Object.fromEntries(NAMES.map((n) => [n, 1])), skippedNotes: [] });
  expect(await dump()).toEqual(before);
});

it('주인 없는 문서만 넘기고, 앱에서 읽히며, 두 번 실행해도 같다', async () => {
  const r = await migrateUserId(db, 'me', true);
  expect(r.moved).toEqual(Object.fromEntries(NAMES.map((n) => [n, 1])));
  const data = await loadAll(userDb(db, '1'));
  expect(data.tasks.map((t) => t.id)).toEqual(['old-tasks']);
  expect(data.recurrences).toHaveLength(1);
  expect(data.weekNotes).toEqual({ '2026-12-14': { memo: '예전 메모', retrospective: '예전 회고' } });
  expect((await loadAll(userDb(db, '2'))).tasks.map((t) => t.id)).toEqual(['other']);

  const after = await dump();
  const again = await migrateUserId(db, 'me', true);
  expect(Object.values(again.moved)).toEqual([0, 0, 0, 0, 0, 0]);
  expect(await dump()).toEqual(after);
});

it('이미 쓴 메모는 덮어쓰지 않고 옛 메모도 지우지 않는다', async () => {
  await put('weekNotes', { _id: '1:2026-12-14', memo: '새 메모', retrospective: '', user_id: '1' });
  const r = await migrateUserId(db, 'me', true);
  expect(r.skippedNotes).toEqual(['2026-12-14']);
  expect((await loadAll(userDb(db, '1'))).weekNotes['2026-12-14'].memo).toBe('새 메모');
  expect(await db.collection('weekNotes').countDocuments()).toBe(2);
});

it('메모를 옮기다 중간에 멈췄어도 다시 실행하면 끝난다', async () => {
  await put('weekNotes', { _id: '1:2026-12-14', memo: '예전 메모', retrospective: '예전 회고', user_id: '1' });
  expect((await migrateUserId(db, 'me', true)).skippedNotes).toEqual([]);
  expect(await db.collection('weekNotes').countDocuments()).toBe(1);
});

it('username 의 대소문자는 구분하지 않고, 같은 이름이 여럿이면 쓰지 않고 실패한다', async () => {
  expect((await migrateUserId(db, 'ME', false)).moved.tasks).toBe(1);
  await put('users', { _id: '9', username: 'Me' });
  const before = await dump();
  await expect(migrateUserId(db, 'me', true)).rejects.toThrow('여럿');
  expect(await dump()).toEqual(before);
});

it('로그인한 적 없는 사용자면 아무것도 하지 않고 실패한다', async () => {
  const before = await dump();
  await expect(migrateUserId(db, 'nobody', true)).rejects.toThrow('로그인');
  expect(await dump()).toEqual(before);
});
