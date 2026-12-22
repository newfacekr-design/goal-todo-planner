import type { Db, Document, Filter, FindOneAndUpdateOptions, FindOptions, UpdateFilter } from 'mongodb';

/**
 * 한 사용자의 문서만 보이는 Db. repo.ts 는 이것을 일반 Db 처럼 쓰므로 CRUD 로직은 사용자를 몰라도 된다.
 * - 읽기·수정·삭제: 조건에 항상 user_id 를 더한다 → 남의 문서는 "없는 문서"(404)가 된다
 * - 저장: 문서에 user_id 를 넣는다. 돌려줄 때는 뺀다
 * - 여기에 없는 메서드는 오류를 낸다. 격리되지 않은 채로 실행되는 것보다 낫다
 */

/** _id 가 사용자와 무관한 값(주 시작일)이라 사용자끼리 겹치는 컬렉션. 저장할 때 `사용자:_id` 로 바꾼다 */
const KEYED_BY_USER = new Set(['weekNotes']);

const userKey = (userId: string, id: string) => `${userId}:${id}`;

type Doc = Document & { _id: string };

function scopedCollection(db: Db, name: string, userId: string) {
  const c = db.collection<Doc>(name);
  const keyed = KEYED_BY_USER.has(name);

  const where = (filter: Filter<Doc> = {}): Filter<Doc> => {
    if (!keyed || filter._id === undefined) return { ...filter, user_id: userId };
    if (typeof filter._id !== 'string') throw new Error(`${name}: _id 는 문자열로만 찾을 수 있습니다.`);
    return { ...filter, _id: userKey(userId, filter._id), user_id: userId };
  };
  const store = (doc: Doc): Doc => ({ ...doc, _id: keyed ? userKey(userId, doc._id) : doc._id, user_id: userId });
  const show = (doc: Doc): Doc => {
    const shown: Doc = { ...doc, _id: keyed ? doc._id.slice(userKey(userId, '').length) : doc._id };
    delete shown.user_id;
    return shown;
  };

  const scoped = {
    find: (filter?: Filter<Doc>, options?: FindOptions) => ({
      toArray: async () => (await c.find(where(filter), options).toArray()).map((d) => show(d as Doc)),
    }),
    findOne: async (filter: Filter<Doc>) => {
      const d = await c.findOne(where(filter));
      return d && show(d as Doc);
    },
    insertOne: (doc: Doc) => c.insertOne(store(doc)),
    insertMany: (docs: Doc[], options?: { ordered?: boolean }) => c.insertMany(docs.map(store), options),
    replaceOne: (filter: Filter<Doc>, doc: Doc) => c.replaceOne(where(filter), store(doc)),
    updateOne: (filter: Filter<Doc>, update: UpdateFilter<Doc>) => c.updateOne(where(filter), update),
    updateMany: (filter: Filter<Doc>, update: UpdateFilter<Doc>) => c.updateMany(where(filter), update),
    deleteOne: (filter: Filter<Doc>) => c.deleteOne(where(filter)),
    findOneAndUpdate: async (filter: Filter<Doc>, update: UpdateFilter<Doc>, options: FindOneAndUpdateOptions) => {
      const d = await c.findOneAndUpdate(where(filter), update, options);
      return d && show(d as Doc);
    },
  };
  return new Proxy(scoped, {
    get(target, prop) {
      if (prop in target) return target[prop as keyof typeof target];
      throw new Error(`userDb: ${String(prop)} 은(는) 사용자 격리를 지원하지 않습니다.`);
    },
  });
}

export function userDb(db: Db, userId: string): Db {
  if (!userId) throw new Error('userDb: 사용자 id 가 필요합니다.');
  return { collection: (name: string) => scopedCollection(db, name, userId) } as unknown as Db;
}
