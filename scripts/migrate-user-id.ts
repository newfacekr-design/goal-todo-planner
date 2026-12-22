/**
 * 로그인 기능 이전에 만든 데이터(user_id 없음)를 한 사용자에게 넘긴다.
 *
 *   npm run migrate:user-id -- --user <GitHub username>           # 미리보기 (쓰지 않음)
 *   npm run migrate:user-id -- --user <GitHub username> --apply   # 실제 적용
 *
 * 그 사용자가 앱에 한 번 로그인한 뒤 실행한다. 여러 번 실행해도 결과가 같다.
 */
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { MongoClient, type Db } from 'mongodb';

const COLLECTIONS = ['threeYearGoals', 'yearGoals', 'recurrences', 'weekGoals', 'tasks'];
const UNOWNED = { user_id: { $exists: false } };

export interface MigrationResult {
  /** 컬렉션별로 옮긴(미리보기면 옮길) 문서 수 */
  moved: Record<string, number>;
  /** 이미 그 사용자의 메모가 있어 그대로 둔 주 */
  skippedNotes: string[];
}

export async function migrateUserId(db: Db, username: string, apply: boolean): Promise<MigrationResult> {
  // GitHub username 은 대소문자를 구분하지 않는다
  const owners = await db
    .collection<{ _id: string }>('users')
    .find({ username }, { collation: { locale: 'en', strength: 2 } })
    .toArray();
  if (owners.length > 1) {
    throw new Error(`"${username}" 이름의 사용자가 여럿입니다(이름을 바꾼 계정). 옮겨 받을 계정으로 다시 로그인하거나 users 를 확인하세요.`);
  }
  if (owners.length === 0) {
    throw new Error(`사용자 "${username}" 를 찾을 수 없습니다. 앱에 GitHub 으로 한 번 로그인한 뒤 다시 실행하세요.`);
  }
  const userId = owners[0]._id;
  const moved: Record<string, number> = {};
  for (const name of COLLECTIONS) {
    const c = db.collection(name);
    moved[name] = apply
      ? (await c.updateMany(UNOWNED, { $set: { user_id: userId } })).modifiedCount
      : await c.countDocuments(UNOWNED);
  }

  // weekNotes 는 _id 를 `사용자:주` 로 바꿔야 한다(src/lib/userDb.ts). _id 는 고칠 수 없어 새로 넣고 옛 문서를 지운다.
  const notes = db.collection<{ _id: string; user_id?: string }>('weekNotes');
  const skippedNotes: string[] = [];
  moved.weekNotes = 0;
  for (const note of await notes.find(UNOWNED).toArray()) {
    const next = { ...note, _id: `${userId}:${note._id}`, user_id: userId };
    const existing = await notes.findOne({ _id: next._id });
    // 넣은 뒤 지우기 전에 멈췄던 실행이면 내용이 같다 → 옛 문서만 지운다
    const sameContent = existing && JSON.stringify(contentOf(existing)) === JSON.stringify(contentOf(next));
    if (existing && !sameContent) {
      skippedNotes.push(note._id);
      continue;
    }
    if (apply) {
      if (!existing) await notes.insertOne(next);
      await notes.deleteOne({ _id: note._id });
    }
    moved.weekNotes++;
  }
  return { moved, skippedNotes };
}

const contentOf = (d: object) => {
  const { memo, retrospective } = d as { memo?: string; retrospective?: string };
  return [memo ?? '', retrospective ?? ''];
};

async function main() {
  const { values } = parseArgs({ options: { user: { type: 'string' }, apply: { type: 'boolean', default: false } } });
  if (!values.user) throw new Error('사용법: npm run migrate:user-id -- --user <GitHub username> [--apply]');
  const uri = process.env.MONGODB_URI;
  if (!uri) throw new Error('MONGODB_URI 환경변수가 설정되지 않았습니다.');

  const client = await new MongoClient(uri).connect();
  try {
    const dbName = process.env.MONGODB_DB ?? 'planner';
    const { moved, skippedNotes } = await migrateUserId(client.db(dbName), values.user, values.apply);
    console.log(`${values.apply ? '적용함' : '미리보기 (쓰지 않음)'} — DB "${dbName}", 사용자 "${values.user}"`);
    console.table(moved);
    if (skippedNotes.length > 0) {
      console.log(`이미 메모가 있어 그대로 둔 주: ${skippedNotes.join(', ')} (weekNotes 에 옛 문서가 남아 있습니다)`);
    }
    if (!values.apply) console.log('적용하려면 --apply 를 붙여 다시 실행하세요.');
  } finally {
    await client.close();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((e: Error) => {
    console.error(e.message);
    process.exitCode = 1;
  });
}
