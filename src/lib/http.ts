import { ZodError, type ZodType } from 'zod';
import { UnauthorizedError } from './auth';
import { ConfigError } from './mongo';
import { NotFoundError, ValidationError } from './repo';

export function json(data: unknown, status = 200): Response {
  return Response.json(data, { status });
}

export async function parseBody<T>(req: Request, schema: ZodType<T>): Promise<T> {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    throw new ValidationError('요청 본문이 올바른 JSON 이 아닙니다.');
  }
  return schema.parse(body);
}

/** 라우트 핸들러 공통 오류 처리 */
export async function handle(fn: () => Promise<Response>): Promise<Response> {
  try {
    return await fn();
  } catch (e) {
    if (e instanceof ZodError) return json({ error: e.issues[0]?.message ?? '잘못된 요청입니다.' }, 400);
    if (e instanceof UnauthorizedError) return json({ error: e.message }, 401);
    if (e instanceof ValidationError) return json({ error: e.message }, 400);
    if (e instanceof NotFoundError) return json({ error: e.message }, 404);
    if (e instanceof ConfigError) return json({ error: e.message }, 500);
    if (isDuplicateKey(e)) return json({ error: '이미 존재하는 id 입니다.' }, 409);
    console.error(e);
    return json({ error: '서버 오류가 발생했습니다.' }, 500);
  }
}

function isDuplicateKey(e: unknown): boolean {
  return typeof e === 'object' && e !== null && 'code' in e && (e as { code: unknown }).code === 11000;
}
