import { handle, json, parseBody } from '../../../lib/http';
import { getUserDb } from '../../../lib/auth';
import { createYearGoal } from '../../../lib/repo';
import { yearGoalCreate } from '../../../lib/schemas';

export function POST(req: Request) {
  return handle(async () => json(await createYearGoal(await getUserDb(), await parseBody(req, yearGoalCreate)), 201));
}
