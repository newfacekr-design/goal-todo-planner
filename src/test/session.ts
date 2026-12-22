import { saveUser, startSession } from '../lib/auth';
import { getDb } from '../lib/mongo';
import { jar } from './cookies';

/** 새 브라우저에서 이 사용자로 로그인한 상태를 만든다 */
export async function loginAs(id: string) {
  jar.values.clear();
  const db = await getDb();
  await saveUser(db, { id, username: `user${id}`, avatarUrl: `https://avatars.test/${id}` });
  await startSession(db, id, false);
}
