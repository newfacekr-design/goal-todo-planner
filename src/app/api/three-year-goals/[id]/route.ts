import { handle, json, parseBody } from '../../../../lib/http';
import { getUserDb } from '../../../../lib/auth';
import { deleteThreeYearGoal, updateThreeYearGoal } from '../../../../lib/repo';
import { threeYearGoalPatch } from '../../../../lib/schemas';

type Ctx = { params: Promise<{ id: string }> };

export function PATCH(req: Request, { params }: Ctx) {
  return handle(async () => {
    const { id } = await params;
    return json(await updateThreeYearGoal(await getUserDb(), id, await parseBody(req, threeYearGoalPatch)));
  });
}

export function DELETE(_req: Request, { params }: Ctx) {
  return handle(async () => {
    const { id } = await params;
    await deleteThreeYearGoal(await getUserDb(), id);
    return new Response(null, { status: 204 });
  });
}
