import { handle, json } from '../../../lib/http';
import { getUserDb } from '../../../lib/auth';
import { loadAll } from '../../../lib/repo';

export const dynamic = 'force-dynamic';

export function GET() {
  return handle(async () => json(await loadAll(await getUserDb())));
}
