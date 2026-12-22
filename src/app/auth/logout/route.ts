import { endSession } from '../../../lib/auth';
import { appUrl } from '../../../lib/github';
import { handle } from '../../../lib/http';
import { getDb } from '../../../lib/mongo';

/** POST 만 받는다: 링크 미리 가져오기나 다른 사이트의 이미지 태그로 로그아웃되지 않게 */
export function POST(req: Request) {
  return handle(async () => {
    await endSession(await getDb());
    return Response.redirect(`${appUrl(req)}/login`, 303);
  });
}
