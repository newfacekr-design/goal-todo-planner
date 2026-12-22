import { handle } from '../../../../lib/http';
import { getUserDb } from '../../../../lib/auth';
import { deleteRecurrence } from '../../../../lib/repo';

type Ctx = { params: Promise<{ id: string }> };

export function DELETE(_req: Request, { params }: Ctx) {
  return handle(async () => {
    const { id } = await params;
    await deleteRecurrence(await getUserDb(), id);
    return new Response(null, { status: 204 });
  });
}
