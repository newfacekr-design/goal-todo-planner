import type { Db, Document } from 'mongodb';
import * as P from '../domain/planner';
import * as R from '../domain/recurrence';
import type { PlannerData, Recurrence, Task, ThreeYearGoal, WeekGoal, WeekNote, YearGoal } from '../domain/types';

/**
 * MongoDB 저장소. 문서의 _id 는 클라이언트가 만든 문자열 id 를 그대로 쓴다.
 * 검증은 domain/planner.ts 의 순수 함수를 재사용한다.
 */

export class ValidationError extends Error {}
export class NotFoundError extends Error {}

type Doc<T extends { id: string }> = Omit<T, 'id'> & { _id: string };

const col = <T extends { id: string }>(db: Db, name: string) => db.collection<Doc<T>>(name);
const threeYearGoals = (db: Db) => col<ThreeYearGoal>(db, 'threeYearGoals');
const yearGoals = (db: Db) => col<YearGoal>(db, 'yearGoals');
const recurrences = (db: Db) => col<Recurrence>(db, 'recurrences');
const weekGoals = (db: Db) => col<WeekGoal>(db, 'weekGoals');
const tasks = (db: Db) => col<Task>(db, 'tasks');
const weekNotes = (db: Db) => db.collection<{ _id: string } & WeekNote>('weekNotes');

function fromDoc<T>(d: Document): T {
  const { _id, ...rest } = d;
  return { id: _id, ...rest } as T;
}

/** 기능 추가 전에 저장된 문서에는 새 필드가 없으므로 null 로 채운다 */
function toYearGoal(d: Document): YearGoal {
  const g = fromDoc<YearGoal>(d);
  return { ...g, threeYearGoalId: g.threeYearGoalId ?? null };
}
function toTask(d: Document): Task {
  const t = fromDoc<Task>(d);
  return { ...t, recurrenceId: t.recurrenceId ?? null };
}

function toDoc<T extends { id: string }>(x: T): Doc<T> {
  const { id, ...rest } = x;
  return { _id: id, ...rest } as Doc<T>;
}

function unwrap(r: P.Result): PlannerData {
  if (!r.ok) throw new ValidationError(r.error);
  return r.data;
}

const empty = P.emptyData;

export async function loadAll(db: Db): Promise<PlannerData> {
  const [zg, yg, rc, wg, t, wn] = await Promise.all([
    threeYearGoals(db).find().toArray(),
    yearGoals(db).find().toArray(),
    recurrences(db).find().toArray(),
    weekGoals(db).find().toArray(),
    tasks(db).find().toArray(),
    weekNotes(db).find().toArray(),
  ]);
  return {
    threeYearGoals: zg.map((d) => fromDoc<ThreeYearGoal>(d)),
    yearGoals: yg.map(toYearGoal),
    recurrences: rc.map((d) => fromDoc<Recurrence>(d)),
    weekGoals: wg.map((d) => fromDoc<WeekGoal>(d)),
    tasks: t.map(toTask),
    weekNotes: Object.fromEntries(wn.map(({ _id, memo, retrospective }) => [_id, { memo, retrospective }])),
  };
}

// ── 3년 목표 ────────────────────────────────────────────

export async function createThreeYearGoal(db: Db, input: ThreeYearGoal): Promise<ThreeYearGoal> {
  const { id, ...rest } = input;
  const goal = unwrap(P.addThreeYearGoal(empty(), rest, id)).threeYearGoals[0];
  await threeYearGoals(db).insertOne(toDoc(goal));
  return goal;
}

export async function updateThreeYearGoal(
  db: Db,
  id: string,
  patch: Partial<Omit<ThreeYearGoal, 'id'>>,
): Promise<ThreeYearGoal> {
  const current = await threeYearGoals(db).findOne({ _id: id });
  if (!current) throw new NotFoundError('3년 목표를 찾을 수 없습니다.');
  const goal = unwrap(P.updateThreeYearGoal({ ...empty(), threeYearGoals: [fromDoc(current)] }, id, patch))
    .threeYearGoals[0];
  await threeYearGoals(db).replaceOne({ _id: id }, toDoc(goal));
  return goal;
}

/** 연결된 1년 목표의 threeYearGoalId 는 null 로 푼다 */
export async function deleteThreeYearGoal(db: Db, id: string): Promise<void> {
  const r = await threeYearGoals(db).deleteOne({ _id: id });
  if (r.deletedCount === 0) throw new NotFoundError('3년 목표를 찾을 수 없습니다.');
  await yearGoals(db).updateMany({ threeYearGoalId: id }, { $set: { threeYearGoalId: null } });
}

async function threeYearGoalsById(db: Db, id: string | null | undefined): Promise<ThreeYearGoal[]> {
  if (!id) return [];
  const g = await threeYearGoals(db).findOne({ _id: id });
  return g ? [fromDoc<ThreeYearGoal>(g)] : [];
}

// ── 1년 목표 ────────────────────────────────────────────

export async function createYearGoal(db: Db, input: P.NewYearGoal & { id: string }): Promise<YearGoal> {
  const { id, ...rest } = input;
  const data = { ...empty(), threeYearGoals: await threeYearGoalsById(db, input.threeYearGoalId) };
  const goal = unwrap(P.addYearGoal(data, rest, id)).yearGoals[0];
  await yearGoals(db).insertOne(toDoc(goal));
  return goal;
}

export async function updateYearGoal(db: Db, id: string, patch: Partial<Omit<YearGoal, 'id'>>): Promise<YearGoal> {
  const current = await yearGoals(db).findOne({ _id: id });
  if (!current) throw new NotFoundError('1년 목표를 찾을 수 없습니다.');
  const data = {
    ...empty(),
    threeYearGoals: await threeYearGoalsById(db, patch.threeYearGoalId),
    yearGoals: [toYearGoal(current)],
  };
  const goal = unwrap(P.updateYearGoal(data, id, patch)).yearGoals[0];
  await yearGoals(db).replaceOne({ _id: id }, toDoc(goal));
  return goal;
}

/** 연결된 주간 목표의 yearGoalId 는 null 로 푼다 */
export async function deleteYearGoal(db: Db, id: string): Promise<void> {
  const r = await yearGoals(db).deleteOne({ _id: id });
  if (r.deletedCount === 0) throw new NotFoundError('1년 목표를 찾을 수 없습니다.');
  await weekGoals(db).updateMany({ yearGoalId: id }, { $set: { yearGoalId: null } });
}

// ── 주간 목표 ────────────────────────────────────────────

async function yearGoalsById(db: Db, id: string | null | undefined): Promise<YearGoal[]> {
  if (!id) return [];
  const g = await yearGoals(db).findOne({ _id: id });
  return g ? [toYearGoal(g)] : [];
}

export async function createWeekGoal(db: Db, input: WeekGoal): Promise<WeekGoal> {
  const { id, ...rest } = input;
  const data: PlannerData = {
    ...empty(),
    yearGoals: await yearGoalsById(db, input.yearGoalId),
    weekGoals: (await weekGoals(db).find({ weekStart: input.weekStart }).toArray()).map((d) => fromDoc<WeekGoal>(d)),
  };
  const goal = unwrap(P.addWeekGoal(data, rest, id)).weekGoals.at(-1)!;
  await weekGoals(db).insertOne(toDoc(goal));
  return goal;
}

export async function updateWeekGoal(
  db: Db,
  id: string,
  patch: Partial<Pick<WeekGoal, 'title' | 'yearGoalId'>>,
): Promise<WeekGoal> {
  const current = await weekGoals(db).findOne({ _id: id });
  if (!current) throw new NotFoundError('주간 목표를 찾을 수 없습니다.');
  const data: PlannerData = {
    ...empty(),
    yearGoals: await yearGoalsById(db, patch.yearGoalId),
    weekGoals: [fromDoc(current)],
  };
  const goal = unwrap(P.updateWeekGoal(data, id, patch)).weekGoals[0];
  await weekGoals(db).replaceOne({ _id: id }, toDoc(goal));
  return goal;
}

/** 연결된 할 일의 weekGoalId 는 null 로 푼다 */
export async function deleteWeekGoal(db: Db, id: string): Promise<void> {
  const r = await weekGoals(db).deleteOne({ _id: id });
  if (r.deletedCount === 0) throw new NotFoundError('주간 목표를 찾을 수 없습니다.');
  await tasks(db).updateMany({ weekGoalId: id }, { $set: { weekGoalId: null } });
}

// ── 주간 메모 / 회고 ────────────────────────────────────

export async function setWeekNote(db: Db, weekStart: string, patch: Partial<WeekNote>): Promise<WeekNote> {
  if (Object.keys(patch).length === 0) throw new ValidationError('바꿀 내용이 없습니다.');
  // $set 과 $setOnInsert 가 같은 필드를 건드리면 충돌하므로, 기본값은 patch 에 없는 필드만 채운다
  const defaults = Object.fromEntries(
    (['memo', 'retrospective'] as const).filter((k) => patch[k] === undefined).map((k) => [k, '']),
  );
  const r = await weekNotes(db).findOneAndUpdate(
    { _id: weekStart },
    { $set: patch, $setOnInsert: defaults },
    { upsert: true, returnDocument: 'after' },
  );
  return { memo: r?.memo ?? '', retrospective: r?.retrospective ?? '' };
}

// ── 할 일 ────────────────────────────────────────────────

/** 할 일이 연결하는 주간 목표는 있어야 하고, 같은 주의 목표여야 한다 */
async function assertWeekGoalFits(db: Db, weekGoalId: string | null | undefined, weekStart: string) {
  if (!weekGoalId) return;
  const goal = await weekGoals(db).findOne({ _id: weekGoalId });
  if (!goal) throw new ValidationError('연결할 주간 목표를 찾을 수 없습니다.');
  if (goal.weekStart !== weekStart) throw new ValidationError('다른 주의 주간 목표에는 연결할 수 없습니다.');
}

export async function createTask(db: Db, input: P.NewTask & { id: string }): Promise<Task> {
  const { id, ...rest } = input;
  await assertWeekGoalFits(db, input.weekGoalId, input.weekStart);
  const task = unwrap(P.addTask(empty(), rest, id)).tasks[0];
  await tasks(db).insertOne(toDoc(task));
  return task;
}

export async function updateTask(db: Db, id: string, patch: Partial<Omit<Task, 'id'>>): Promise<Task> {
  const current = await tasks(db).findOne({ _id: id });
  if (!current) throw new NotFoundError('할 일을 찾을 수 없습니다.');
  const task = unwrap(P.updateTask({ ...empty(), tasks: [toTask(current)] }, id, patch)).tasks[0];
  await assertWeekGoalFits(db, task.weekGoalId, task.weekStart);
  await tasks(db).replaceOne({ _id: id }, toDoc(task));
  return task;
}

export async function deleteTask(db: Db, id: string): Promise<void> {
  const r = await tasks(db).deleteOne({ _id: id });
  if (r.deletedCount === 0) throw new NotFoundError('할 일을 찾을 수 없습니다.');
}


// ── 반복 할 일 ──────────────────────────────────────────

export async function createRecurrence(db: Db, input: R.NewRecurrence & { id: string }): Promise<Recurrence> {
  const { id, ...rest } = input;
  const recurrence = unwrap(R.addRecurrence(empty(), rest, id)).recurrences[0];
  await recurrences(db).insertOne(toDoc(recurrence));
  return recurrence;
}

/** 반복만 지운다. 이미 만든 할 일은 남는다. */
export async function deleteRecurrence(db: Db, id: string): Promise<void> {
  const r = await recurrences(db).deleteOne({ _id: id });
  if (r.deletedCount === 0) throw new NotFoundError('반복 할 일을 찾을 수 없습니다.');
}

/**
 * 반복을 weekStart 주에 펼친다. 그 주를 먼저 기록(원자적)하므로
 * 동시에 두 번 불려도, 만든 할 일을 지운 뒤 다시 불려도 할 일이 다시 생기지 않는다.
 */
export async function materializeRecurrence(
  db: Db,
  id: string,
  weekStart: string,
): Promise<{ recurrence: Recurrence; created: Task[] }> {
  const claimed = await recurrences(db).findOneAndUpdate(
    { _id: id, startWeek: { $lte: weekStart }, materializedWeeks: { $ne: weekStart } },
    { $addToSet: { materializedWeeks: weekStart } },
    { returnDocument: 'before' },
  );
  if (!claimed) {
    const current = await recurrences(db).findOne({ _id: id });
    if (!current) throw new NotFoundError('반복 할 일을 찾을 수 없습니다.');
    return { recurrence: fromDoc<Recurrence>(current), created: [] };
  }
  const before = fromDoc<Recurrence>(claimed);
  const created = R.recurrenceInstances(before, weekStart);
  if (created.length > 0) {
    try {
      await tasks(db).insertMany(created.map(toDoc), { ordered: false });
    } catch (e) {
      // 같은 id 의 할 일이 이미 있으면(드문 재시도) 그 건만 건너뛴다
      if (!(typeof e === 'object' && e !== null && 'code' in e && e.code === 11000)) {
        // 다른 오류면 주 기록을 되돌려 다음 호출이 다시 만들 수 있게 한다
        await recurrences(db).updateOne({ _id: id }, { $pull: { materializedWeeks: weekStart } });
        throw e;
      }
    }
  }
  return { recurrence: { ...before, materializedWeeks: [...before.materializedWeeks, weekStart] }, created };
}

// ── 미완료 이월 ──────────────────────────────────────────

/** from 주의 미완료·비반복 할 일을 to 주로 옮기고, 옮긴 할 일 id 를 돌려준다 */
export async function carryOverTasks(db: Db, from: string, to: string): Promise<string[]> {
  if (from >= to) throw new ValidationError('이전 주의 할 일만 뒤의 주로 옮길 수 있습니다.');
  // recurrenceId: null 은 필드가 없는 예전 문서도 함께 찾는다
  const filter = { weekStart: from, status: { $ne: 'done' as const }, recurrenceId: null };
  const ids = (await tasks(db).find(filter, { projection: { _id: 1 } }).toArray()).map((d) => d._id);
  if (ids.length === 0) return [];
  await tasks(db).updateMany(
    { ...filter, _id: { $in: ids } },
    { $set: { weekStart: to, day: null, weekGoalId: null } },
  );
  return ids;
}
