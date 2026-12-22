import { handle, json, parseBody } from '../../../../lib/http';
import { getUserDb } from '../../../../lib/auth';
import { carryOverTasks } from '../../../../lib/repo';
import { carryOverBody } from '../../../../lib/schemas';

/** 미완료 이월. 응답: { movedIds: string[] } */
export function POST(req: Request) {
  return handle(async () => {
    const { from, to } = await parseBody(req, carryOverBody);
    return json({ movedIds: await carryOverTasks(await getUserDb(), from, to) });
  });
}
