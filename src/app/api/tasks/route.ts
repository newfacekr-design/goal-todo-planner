import { handle, json, parseBody } from '../../../lib/http';
import { getUserDb } from '../../../lib/auth';
import { createTask } from '../../../lib/repo';
import { taskCreate } from '../../../lib/schemas';

export function POST(req: Request) {
  return handle(async () => json(await createTask(await getUserDb(), await parseBody(req, taskCreate)), 201));
}
