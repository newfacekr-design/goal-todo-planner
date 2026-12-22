// @vitest-environment node
import { createHash } from 'node:crypto';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { closeDb, getDb } from '../../lib/mongo';
import { jar } from '../../test/cookies';
import * as planner from '../api/planner/route';
import * as start from './github/route';
import * as callback from './github/callback/route';
import * as logout from './logout/route';

let mongo: MongoMemoryServer;
const location = (r: Response) => new URL(r.headers.get('location')!);
const count = async (name: string) => (await getDb()).collection(name).countDocuments();

/** GitHub 응답을 흉내 낸다. 받은 요청을 돌려준다. */
function mockGithub(token: unknown = { access_token: 'gh-token' }, profile: object = {}) {
  const calls: { url: string; init?: RequestInit }[] = [];
  vi.stubGlobal('fetch', async (url: URL, init?: RequestInit) => {
    calls.push({ url: String(url), init });
    return Response.json(
      url.pathname === '/user' ? { id: 42, login: 'octocat', avatar_url: 'https://a.test/42', ...profile } : token,
    );
  });
  return calls;
}

async function begin() {
  const r = await start.GET(new Request('http://localhost:3000/auth/github'));
  return location(r).searchParams;
}
const finish = (query: Record<string, string>) =>
  callback.GET(new Request(`http://localhost:3000/auth/github/callback?${new URLSearchParams(query)}`));
const logIn = async () => finish({ code: 'c', state: (await begin()).get('state')! });

beforeAll(async () => {
  mongo = await MongoMemoryServer.create();
  process.env.MONGODB_URI = mongo.getUri();
  process.env.MONGODB_DB = 'planner-auth-test';
});
afterAll(async () => {
  await closeDb();
  await mongo?.stop();
});
beforeEach(async () => {
  await (await getDb()).dropDatabase();
  await closeDb();
  jar.values.clear();
  vi.stubEnv('GITHUB_CLIENT_ID', 'id');
  vi.stubEnv('GITHUB_CLIENT_SECRET', 'secret');
  vi.stubEnv('APP_URL', '');
  vi.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('GitHub 로그인', () => {
  it('state 와 PKCE 를 붙여 GitHub 으로 보내고, 주소에 비밀값을 넣지 않는다', async () => {
    const r = await start.GET(new Request('http://localhost:3000/auth/github'));
    const url = location(r);
    expect(url.origin + url.pathname).toBe('https://github.com/login/oauth/authorize');
    const [state, verifier] = jar.get('oauth')!.value.split('.');
    expect(Object.fromEntries(url.searchParams)).toEqual({
      client_id: 'id',
      redirect_uri: 'http://localhost:3000/auth/github/callback',
      state,
      code_challenge: createHash('sha256').update(verifier).digest('base64url'),
      code_challenge_method: 'S256',
    });
    expect(url.href).not.toContain('secret');
    expect(jar.values.get('oauth')!.options).toMatchObject({ httpOnly: true, sameSite: 'lax' });
  });

  it('성공하면 username, avatar_url 을 저장하고 세션을 만든다. DB 에는 토큰의 해시만 있다', async () => {
    const calls = mockGithub();
    const state = (await begin()).get('state')!;
    const verifier = jar.get('oauth')!.value.split('.')[1];
    const r = await finish({ code: 'the-code', state });
    expect(location(r).href).toBe('http://localhost:3000/');
    expect(JSON.parse(calls[0].init!.body as string)).toEqual({
      client_id: 'id', client_secret: 'secret', code: 'the-code', code_verifier: verifier,
      redirect_uri: 'http://localhost:3000/auth/github/callback',
    });
    expect(new Headers(calls[1].init!.headers).get('authorization')).toBe('Bearer gh-token');

    const db = await getDb();
    expect(await db.collection('users').find().toArray()).toEqual([
      expect.objectContaining({ _id: '42', username: 'octocat', avatar_url: 'https://a.test/42' }),
    ]);
    const cookie = jar.values.get('session')!;
    expect(cookie.options).toMatchObject({ httpOnly: true, sameSite: 'lax', secure: false, path: '/' });
    const [session] = await db.collection('sessions').find().toArray();
    expect(session._id).toBe(createHash('sha256').update(cookie.value).digest('hex'));
    expect(JSON.stringify(session)).not.toContain(cookie.value);
    expect(jar.get('oauth')).toBeUndefined();
    expect((await planner.GET()).status).toBe(200);
  });

  it('다시 로그인하면 바뀐 username 을 갱신하고, 이 브라우저의 이전 세션은 지운다', async () => {
    mockGithub();
    await logIn();
    const old = jar.get('session')!.value;
    mockGithub(undefined, { login: 'renamed' });
    await logIn();
    expect(jar.get('session')!.value).not.toBe(old);
    expect(await count('sessions')).toBe(1);
    expect(await (await getDb()).collection('users').find().toArray()).toEqual([
      expect.objectContaining({ _id: '42', username: 'renamed' }),
    ]);
  });

  it.each([
    ['state 불일치', { code: 'c', state: 'forged' }, 'state'],
    ['state 없음', { code: 'c' }, 'state'],
  ])('%s 이면 GitHub 을 부르지 않고 거부한다', async (_name, query, reason) => {
    const calls = mockGithub();
    await begin();
    const r = await finish(query as Record<string, string>);
    expect(location(r).search).toBe(`?error=${reason}`);
    expect(calls).toEqual([]);
    expect(await count('sessions')).toBe(0);
  });

  it('쿠키 없이 온 콜백과 이미 쓴 state 는 거부한다', async () => {
    mockGithub();
    expect(location(await finish({ code: 'c', state: '' })).search).toBe('?error=state');
    const state = (await begin()).get('state')!;
    await finish({ code: 'c', state });
    expect(location(await finish({ code: 'c', state })).search).toBe('?error=state');
  });

  it('거부하거나 교환·조회가 실패하면 세션도 사용자도 만들지 않는다', async () => {
    mockGithub();
    let state = (await begin()).get('state')!;
    expect(location(await finish({ error: 'access_denied', state })).search).toBe('?error=denied');

    mockGithub({ error: 'bad_verification_code' });
    expect(location(await logIn()).search).toBe('?error=github');

    mockGithub(undefined, { login: undefined });
    expect(location(await logIn()).search).toBe('?error=github');

    vi.stubGlobal('fetch', async () => {
      throw new Error('network');
    });
    state = (await begin()).get('state')!;
    expect(location(await finish({ code: 'c', state })).search).toBe('?error=github');
    expect(await count('sessions')).toBe(0);
    expect(await count('users')).toBe(0);
  });

  it.each(['GITHUB_CLIENT_ID', 'GITHUB_CLIENT_SECRET'])('%s 가 없으면 설정 오류를 보여준다', async (name) => {
    vi.stubEnv(name, '');
    const r = await start.GET(new Request('http://localhost:3000/auth/github'));
    expect(location(r).href).toBe('http://localhost:3000/login?error=config');
  });

  it('APP_URL 이 https 면 그 주소를 쓰고 쿠키에 Secure 를 붙인다', async () => {
    vi.stubEnv('APP_URL', 'https://planner.example.com/');
    mockGithub();
    const q = await begin();
    expect(q.get('redirect_uri')).toBe('https://planner.example.com/auth/github/callback');
    expect(location(await finish({ code: 'c', state: q.get('state')! })).href).toBe('https://planner.example.com/');
    expect(jar.values.get('session')!.options.secure).toBe(true);
  });
});

describe('세션 종료', () => {
  it('로그아웃하면 DB 세션과 쿠키가 사라지고 예전 토큰은 401', async () => {
    mockGithub();
    await logIn();
    const token = jar.get('session')!.value;
    const r = await logout.POST(new Request('http://localhost:3000/auth/logout', { method: 'POST' }));
    expect(r.status).toBe(303);
    expect(location(r).pathname).toBe('/login');
    expect(jar.get('session')).toBeUndefined();
    expect(await count('sessions')).toBe(0);
    jar.set('session', token);
    expect((await planner.GET()).status).toBe(401);
  });

  it('만료된 세션은 문서가 남아 있어도 401', async () => {
    mockGithub();
    await logIn();
    await (await getDb()).collection('sessions').updateMany({}, { $set: { expires_at: new Date(Date.now() - 1) } });
    expect((await planner.GET()).status).toBe(401);
  });
});
