import { createHash, randomBytes } from 'node:crypto';
import type { Db } from 'mongodb';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { cache } from 'react';
import { getDb } from './mongo';
import { userDb } from './userDb';

/**
 * 로그인 세션. 쿠키에는 난수 토큰만, DB(sessions)에는 그 해시만 둔다.
 * DB 가 새어 나가도 세션을 훔칠 수 없고, 로그아웃하면 문서를 지워 토큰이 바로 무효가 된다.
 */

const SESSION_COOKIE = 'session';
const SESSION_SECONDS = 60 * 60 * 24 * 30;

export class UnauthorizedError extends Error {}

/** users 문서. _id 는 바뀌지 않는 GitHub 숫자 id (username 은 바뀔 수 있다) */
interface UserDoc {
  _id: string;
  username: string;
  avatar_url: string;
  created_at: Date;
  updated_at: Date;
}
interface SessionDoc {
  _id: string;
  user_id: string;
  created_at: Date;
  expires_at: Date;
}
interface CurrentUser {
  id: string;
  username: string;
  avatarUrl: string;
}

const users = (db: Db) => db.collection<UserDoc>('users');
const sessions = (db: Db) => db.collection<SessionDoc>('sessions');
const hash = (token: string) => createHash('sha256').update(token).digest('hex');

export async function saveUser(db: Db, u: { id: string; username: string; avatarUrl: string }): Promise<void> {
  const now = new Date();
  await users(db).updateOne(
    { _id: u.id },
    { $set: { username: u.username, avatar_url: u.avatarUrl, updated_at: now }, $setOnInsert: { created_at: now } },
    { upsert: true },
  );
}

/** 새 세션을 만들고 쿠키를 심는다. 이 브라우저의 이전 세션은 지운다. */
export async function startSession(db: Db, userId: string, secure: boolean): Promise<void> {
  await endSession(db);
  const token = randomBytes(32).toString('base64url');
  const now = Date.now();
  await sessions(db).insertOne({
    _id: hash(token),
    user_id: userId,
    created_at: new Date(now),
    expires_at: new Date(now + SESSION_SECONDS * 1000),
  });
  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure,
    path: '/',
    maxAge: SESSION_SECONDS,
  });
}

/** DB 의 세션과 쿠키를 모두 지운다 */
export async function endSession(db: Db): Promise<void> {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (!token) return;
  await sessions(db).deleteOne({ _id: hash(token) });
  jar.delete(SESSION_COOKIE);
}

/** cache: 한 번 화면을 그리는 동안 레이아웃과 페이지가 같이 불러도 DB 는 한 번만 읽는다 */
export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const db = await getDb();
  // TTL 인덱스는 늦게 지울 수 있으므로 만료 시각을 직접 확인한다
  const session = await sessions(db).findOne({ _id: hash(token), expires_at: { $gt: new Date() } });
  const user = session && (await users(db).findOne({ _id: session.user_id }));
  return user ? { id: user._id, username: user.username, avatarUrl: user.avatar_url } : null;
});

/** 페이지용: 로그인하지 않았으면 로그인 화면으로 보낸다 */
export async function requireUser(): Promise<CurrentUser> {
  return (await getCurrentUser()) ?? redirect('/login');
}

/** API 용: 로그인한 사용자의 데이터만 보이는 Db. 로그인하지 않았으면 401 */
export async function getUserDb(): Promise<Db> {
  const user = await getCurrentUser();
  if (!user) throw new UnauthorizedError('로그인이 필요합니다.');
  return userDb(await getDb(), user.id);
}
