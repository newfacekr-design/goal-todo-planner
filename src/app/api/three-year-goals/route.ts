import { handle, json, parseBody } from '../../../lib/http';
import { getUserDb } from '../../../lib/auth';
import { createThreeYearGoal } from '../../../lib/repo';
import { threeYearGoalCreate } from '../../../lib/schemas';

export function POST(req: Request) {
  return handle(async () => json(await createThreeYearGoal(await getUserDb(), await parseBody(req, threeYearGoalCreate)), 201));
}
