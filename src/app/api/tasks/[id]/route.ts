import { handle, json, parseBody } from '../../../../lib/http';
import { getUserDb } from '../../../../lib/auth';
import { updateTask, deleteTask } from '../../../../lib/repo';
import { taskPatch } from '../../../../lib/schemas';

type Ctx = { params: Promise<{ id: string }> };

export function PATCH(req: Request, { params }: Ctx) {
  return handle(async () => {
    const { id } = await params;
    return json(await updateTask(await getUserDb(), id, await parseBody(req, taskPatch)));
  });
}

export function DELETE(_req: Request, { params }: Ctx) {
  return handle(async () => {
    const { id } = await params;
    await deleteTask(await getUserDb(), id);
    return new Response(null, { status: 204 });
  });
}
