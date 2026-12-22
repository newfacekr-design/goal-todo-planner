import { randomBytes } from 'node:crypto';
import { cookies } from 'next/headers';
import { appUrl, authorizeUrl } from '../../../lib/github';
import { ConfigError } from '../../../lib/mongo';

const random = () => randomBytes(32).toString('base64url');

/** GitHub 로그인 시작. state(요청 위조 방지)와 PKCE verifier 를 쿠키에 두고 GitHub 으로 보낸다. */
export async function GET(req: Request) {
  const state = random();
  const verifier = random();
  let url: string;
  try {
    url = authorizeUrl(req, state, verifier);
  } catch (e) {
    if (!(e instanceof ConfigError)) throw e;
    console.error(e.message);
    return Response.redirect(`${appUrl(req)}/login?error=config`);
  }
  (await cookies()).set('oauth', `${state}.${verifier}`, {
    httpOnly: true,
    sameSite: 'lax',
    secure: appUrl(req).startsWith('https:'),
    path: '/auth/github',
    maxAge: 600,
  });
  return Response.redirect(url);
}
