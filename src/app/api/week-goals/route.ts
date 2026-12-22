import { handle, json, parseBody } from '../../../lib/http';
import { getUserDb } from '../../../lib/auth';
import { createWeekGoal } from '../../../lib/repo';
import { weekGoalCreate } from '../../../lib/schemas';

export function POST(req: Request) {
  return handle(async () => json(await createWeekGoal(await getUserDb(), await parseBody(req, weekGoalCreate)), 201));
}
