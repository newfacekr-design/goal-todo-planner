import { handle, json, parseBody } from '../../../../lib/http';
import { getUserDb } from '../../../../lib/auth';
import { updateYearGoal, deleteYearGoal } from '../../../../lib/repo';
import { yearGoalPatch } from '../../../../lib/schemas';

type Ctx = { params: Promise<{ id: string }> };

export function PATCH(req: Request, { params }: Ctx) {
  return handle(async () => {
    const { id } = await params;
    return json(await updateYearGoal(await getUserDb(), id, await parseBody(req, yearGoalPatch)));
  });
}

export function DELETE(_req: Request, { params }: Ctx) {
  return handle(async () => {
    const { id } = await params;
    await deleteYearGoal(await getUserDb(), id);
    return new Response(null, { status: 204 });
  });
}
