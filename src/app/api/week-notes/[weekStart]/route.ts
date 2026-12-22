import { handle, json, parseBody } from '../../../../lib/http';
import { getUserDb } from '../../../../lib/auth';
import { setWeekNote } from '../../../../lib/repo';
import { weekNotePatch, weekStartParam } from '../../../../lib/schemas';

type Ctx = { params: Promise<{ weekStart: string }> };

export function PATCH(req: Request, { params }: Ctx) {
  return handle(async () => {
    const weekStart = weekStartParam.parse((await params).weekStart);
    return json(await setWeekNote(await getUserDb(), weekStart, await parseBody(req, weekNotePatch)));
  });
}
