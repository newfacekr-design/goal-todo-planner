import { handle, json, parseBody } from '../../../../lib/http';
import { getUserDb } from '../../../../lib/auth';
import { updateWeekGoal, deleteWeekGoal } from '../../../../lib/repo';
import { weekGoalPatch } from '../../../../lib/schemas';

type Ctx = { params: Promise<{ id: string }> };

export function PATCH(req: Request, { params }: Ctx) {
  return handle(async () => {
    const { id } = await params;
    return json(await updateWeekGoal(await getUserDb(), id, await parseBody(req, weekGoalPatch)));
  });
}

export function DELETE(_req: Request, { params }: Ctx) {
  return handle(async () => {
    const { id } = await params;
    await deleteWeekGoal(await getUserDb(), id);
    return new Response(null, { status: 204 });
  });
}
