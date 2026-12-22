import { cookies } from 'next/headers';
import { saveUser, startSession } from '../../../../lib/auth';
import { appUrl, fetchGithubUser } from '../../../../lib/github';
import { getDb } from '../../../../lib/mongo';

/** GitHub 이 돌려보내는 주소. 실패하면 세션을 만들지 않고 로그인 화면에 이유를 보여준다. */
export async function GET(req: Request) {
  const origin = appUrl(req);
  const fail = (reason: string) => Response.redirect(`${origin}/login?error=${reason}`);

  const jar = await cookies();
  const [state, verifier] = (jar.get('oauth')?.value ?? '').split('.');
  jar.delete({ name: 'oauth', path: '/auth/github' }); // 한 번만 쓴다

  const query = new URL(req.url).searchParams;
  if (!state || !verifier || query.get('state') !== state) return fail('state');
  if (query.get('error') === 'access_denied') return fail('denied');
  const code = query.get('code');
  if (!code) return fail('github');

  try {
    const user = await fetchGithubUser(req, code, verifier);
    const db = await getDb();
    await saveUser(db, user);
    await startSession(db, user.id, origin.startsWith('https:'));
  } catch (e) {
    console.error(e);
    return fail('github');
  }
  return Response.redirect(`${origin}/`);
}
