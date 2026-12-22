import { handle, json, parseBody } from '../../../lib/http';
import { getUserDb } from '../../../lib/auth';
import { createRecurrence } from '../../../lib/repo';
import { recurrenceCreate } from '../../../lib/schemas';

export function POST(req: Request) {
  return handle(async () => json(await createRecurrence(await getUserDb(), await parseBody(req, recurrenceCreate)), 201));
}
