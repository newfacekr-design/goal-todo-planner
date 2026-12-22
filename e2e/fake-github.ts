/** e2e 용 가짜 GitHub. 실제처럼 client_secret, 일회용 code, PKCE 를 확인한다. */
import { createHash, randomUUID } from 'node:crypto';
import { createServer } from 'node:http';

const USERS: Record<string, { id: number; login: string; avatar_url: string }> = {
  alice: { id: 101, login: 'alice', avatar_url: 'https://avatars.githubusercontent.com/u/101' },
  bob: { id: 102, login: 'bob', avatar_url: 'https://avatars.githubusercontent.com/u/102' },
};
const codes = new Map<string, { login: string; challenge: string; redirectUri: string }>();
const tokens = new Map<string, string>();

createServer(async (req, res) => {
  const url = new URL(req.url ?? '/', 'http://localhost');
  const q = url.searchParams;
  const json = (status: number, data: unknown) =>
    res.writeHead(status, { 'content-type': 'application/json' }).end(JSON.stringify(data));

  if (url.pathname === '/health') return json(200, {});

  if (url.pathname === '/login/oauth/authorize') {
    const back = (params: Record<string, string>) => {
      const to = new URL(q.get('redirect_uri')!);
      to.search = new URLSearchParams({ ...params, state: q.get('state')! }).toString();
      return to.toString().replaceAll('&', '&amp;');
    };
    const links = Object.keys(USERS).map((login) => {
      const code = randomUUID();
      codes.set(code, { login, challenge: q.get('code_challenge')!, redirectUri: q.get('redirect_uri')! });
      return `<a href="${back({ code })}">${login}</a>`;
    });
    links.push(`<a href="${back({ error: 'access_denied' })}">cancel</a>`);
    return res.writeHead(200, { 'content-type': 'text/html' }).end(links.join(' '));
  }

  if (url.pathname === '/login/oauth/access_token' && req.method === 'POST') {
    let body = '';
    for await (const chunk of req) body += chunk;
    const b = JSON.parse(body);
    const grant = codes.get(b.code);
    codes.delete(b.code);
    const ok =
      grant &&
      b.client_id === 'e2e-client' &&
      b.client_secret === 'e2e-secret' &&
      b.redirect_uri === grant.redirectUri &&
      createHash('sha256').update(b.code_verifier).digest('base64url') === grant.challenge;
    if (!ok) return json(200, { error: 'bad_verification_code' });
    const token = randomUUID();
    tokens.set(token, grant.login);
    return json(200, { access_token: token, token_type: 'bearer', scope: '' });
  }

  if (url.pathname === '/user') {
    const login = tokens.get((req.headers.authorization ?? '').replace('Bearer ', ''));
    return login ? json(200, USERS[login]) : json(401, { message: 'Bad credentials' });
  }
  return json(404, {});
}).listen(Number(process.argv[2]));
