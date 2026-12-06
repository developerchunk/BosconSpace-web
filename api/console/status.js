// POST /api/console/status {threadId, status}: sets a thread's Outreach/* label by hand.
import { api, json, route } from '../_lib/http.js';
import { STATUSES, ensureLabels, setThreadStatus } from '../_lib/labels.js';

export const POST = api(async (request, s) => {
  const { threadId, status } = await request.json().catch(() => ({}));
  if (typeof threadId !== 'string' || !/^[0-9a-f]{6,24}$/.test(threadId)) return json({ error: 'bad threadId' }, 400);
  if (!STATUSES[status]) return json({ error: 'bad status' }, 400);
  await setThreadStatus(s, await ensureLabels(s), threadId, status);
  return json({ threadId, status });
});

export default route({ POST });
