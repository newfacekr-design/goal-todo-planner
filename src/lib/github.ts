import { createHash } from 'node:crypto';
import { z } from 'zod';
import { ConfigError } from './mongo';

/** GitHub OAuth (web application flow + PKCE). 설정 방법은 docs/GITHUB_OAUTH.md */

function env(name: string): string {
  const v = process.env[name];
  if (!v) throw new ConfigError(`${name} 환경변수가 설정되지 않았습니다. docs/GITHUB_OAUTH.md 를 확인하세요.`);
  return v;
}
// 주소를 바꾸는 것은 e2e 의 가짜 GitHub 서버를 위해서다
const siteUrl = () => process.env.GITHUB_URL || 'https://github.com';
const apiUrl = () => process.env.GITHUB_API_URL || 'https://api.github.com';

/** 이 앱의 바깥 주소. 리버스 프록시 뒤에서는 요청 주소가 내부 주소이므로 APP_URL 이 필요하다. */
export const appUrl = (req: Request): string => new URL(process.env.APP_URL || req.url).origin;

const callbackUrl = (req: Request) => `${appUrl(req)}/auth/github/callback`;

export function authorizeUrl(req: Request, state: string, verifier: string): string {
  env('GITHUB_CLIENT_SECRET'); // 없으면 GitHub 까지 갔다가 실패하지 않게 먼저 알린다
  const url = new URL('/login/oauth/authorize', siteUrl());
  // scope 는 요청하지 않는다: 공개 프로필만 필요하다
  url.search = new URLSearchParams({
    client_id: env('GITHUB_CLIENT_ID'),
    redirect_uri: callbackUrl(req),
    state,
    code_challenge: createHash('sha256').update(verifier).digest('base64url'),
    code_challenge_method: 'S256',
  }).toString();
  return url.toString();
}

const tokenResponse = z.object({ access_token: z.string().min(1) });
const userResponse = z.object({ id: z.number().int(), login: z.string().min(1), avatar_url: z.url() });

/** code 를 토큰으로 바꿔 프로필을 읽는다. 토큰은 저장하지 않는다. */
export async function fetchGithubUser(req: Request, code: string, verifier: string) {
  const signal = AbortSignal.timeout(10_000);
  const tokenRes = await fetch(new URL('/login/oauth/access_token', siteUrl()), {
    method: 'POST',
    headers: { accept: 'application/json', 'content-type': 'application/json' },
    body: JSON.stringify({
      client_id: env('GITHUB_CLIENT_ID'),
      client_secret: env('GITHUB_CLIENT_SECRET'),
      code,
      redirect_uri: callbackUrl(req),
      code_verifier: verifier,
    }),
    signal,
  });
  // GitHub 은 code 가 틀려도 200 과 { error } 를 준다
  const token = tokenResponse.safeParse(await tokenRes.json());
  if (!tokenRes.ok || !token.success) throw new Error(`GitHub 토큰 교환 실패 (${tokenRes.status})`);

  const userRes = await fetch(new URL('/user', apiUrl()), {
    headers: {
      accept: 'application/vnd.github+json',
      authorization: `Bearer ${token.data.access_token}`,
      'user-agent': 'goal-todo-planner',
    },
    signal,
  });
  if (!userRes.ok) throw new Error(`GitHub 사용자 조회 실패 (${userRes.status})`);
  const u = userResponse.parse(await userRes.json());
  return { id: String(u.id), username: u.login, avatarUrl: u.avatar_url };
}
