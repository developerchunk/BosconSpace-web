// GET /api/console/threads?since=YYYY-MM-DD[&pageToken=]: ids and historyIds of threads with mail you
// sent since that date. Cheap (threads.list, 10 quota units per page of up to 500); the browser then
// re-reads only threads whose historyId changed.
import { api, json, route } from '../_lib/http.js';
import { gjson, HOSTS } from '../_lib/google.js';

export const GET = api(async (request, s) => {
  const u = new URL(request.url);
  const since = u.searchParams.get('since') || '';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(since)) return json({ error: 'since must be YYYY-MM-DD' }, 400);
  const p = new URLSearchParams({ q: `in:sent after:${since.replace(/-/g, '/')} -in:chats`, maxResults: '500',
    fields: 'threads(id,historyId),nextPageToken' });
  const tok = u.searchParams.get('pageToken');
  if (tok) p.set('pageToken', tok);
  const r = await gjson(s, `${HOSTS.gmail}/users/me/threads?${p}`);
  return json({ threads: (r.threads || []).map(t => ({ id: t.id, historyId: t.historyId })), nextPageToken: r.nextPageToken || null });
});

export default route({ GET });
