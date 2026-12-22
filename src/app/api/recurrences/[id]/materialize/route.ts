import { handle, json, parseBody } from '../../../../../lib/http';
import { getUserDb } from '../../../../../lib/auth';
import { materializeRecurrence } from '../../../../../lib/repo';
import { materializeBody } from '../../../../../lib/schemas';

type Ctx = { params: Promise<{ id: string }> };

/** 반복을 한 주에 펼친다. 응답: { recurrence, created: Task[] } */
export function POST(req: Request, { params }: Ctx) {
  return handle(async () => {
    const { id } = await params;
    const { weekStart } = await parseBody(req, materializeBody);
    return json(await materializeRecurrence(await getUserDb(), id, weekStart));
  });
}
