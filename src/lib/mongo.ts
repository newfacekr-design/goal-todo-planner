import { MongoClient, type Db } from 'mongodb';

/**
 * MongoDB 연결. MONGODB_URI(필수), MONGODB_DB(기본 "planner").
 * 개발 서버의 핫 리로드마다 연결이 새로 생기지 않도록 globalThis 에 캐시한다.
 */
const cache = globalThis as unknown as { __mongoClient?: Promise<MongoClient>; __mongoIndexes?: Promise<void> };

export class ConfigError extends Error {}

export function getClient(): Promise<MongoClient> {
  const uri = process.env.MONGODB_URI;
  if (!uri) throw new ConfigError('MONGODB_URI 환경변수가 설정되지 않았습니다. .env.local 을 확인하세요.');
  cache.__mongoClient ??= new MongoClient(uri).connect().catch((e) => {
    cache.__mongoClient = undefined;
    throw e;
  });
  return cache.__mongoClient;
}

export async function getDb(): Promise<Db> {
  const db = (await getClient()).db(process.env.MONGODB_DB ?? 'planner');
  cache.__mongoIndexes ??= ensureIndexes(db).catch((e) => {
    cache.__mongoIndexes = undefined;
    throw e;
  });
  await cache.__mongoIndexes;
  return db;
}

async function ensureIndexes(db: Db): Promise<void> {
  await Promise.all([
    db.collection('weekGoals').createIndex({ weekStart: 1 }),
    db.collection('weekGoals').createIndex({ yearGoalId: 1 }),
    db.collection('tasks').createIndex({ weekStart: 1 }),
    db.collection('tasks').createIndex({ weekGoalId: 1 }),
    ...['threeYearGoals', 'yearGoals', 'recurrences', 'weekGoals', 'tasks', 'weekNotes'].map((name) =>
      db.collection(name).createIndex({ user_id: 1 }),
    ),
    // 만료된 세션을 MongoDB 가 스스로 지운다
    db.collection('sessions').createIndex({ expires_at: 1 }, { expireAfterSeconds: 0 }),
  ]);
}

/** 테스트용: 캐시된 연결을 닫는다 */
export async function closeDb(): Promise<void> {
  const c = cache.__mongoClient;
  cache.__mongoClient = undefined;
  cache.__mongoIndexes = undefined;
  if (c) await (await c).close();
}
