// POST /api/console/details {ids: [...up to 25]}: reads each thread's headers and snippets (never
// bodies) and returns the console's summary of it. threads.get costs 10 quota units; 5 run at once.
import { api, json, route } from '../_lib/http.js';
import { gjson, HOSTS } from '../_lib/google.js';
import { consoleConfig } from '../_lib/session.js';
import { ensureLabels, statusFromLabels } from '../_lib/labels.js';
import { classify, HEADERS } from '../../console/rules.js';

const MAX = 25;

export const POST = api(async (request, s) => {
  const { ids } = await request.json().catch(() => ({}));
  if (!Array.isArray(ids) || !ids.length || ids.length > MAX || !ids.every(i => typeof i === 'string' && /^[0-9a-f]{6,24}$/.test(i))) {
    return json({ error: `ids: 1 to ${MAX} Gmail thread ids` }, 400);
  }
  const labels = await ensureLabels(s);
  const domain = consoleConfig().domain;
  const query = new URLSearchParams({ format: 'metadata' });
  for (const h of HEADERS) query.append('metadataHeaders', h);
  const out = [];
  const queue = [...ids];
  await Promise.all(Array.from({ length: 5 }, async () => {
    while (queue.length) {
      const id = queue.shift();
      try {
        const t = await gjson(s, `${HOSTS.gmail}/users/me/threads/${id}?${query}`);
        const c = classify(t, s.email, domain);
        if (c.outreach) c.labelStatus = statusFromLabels((t.messages || []).flatMap(m => m.labelIds || []), labels);
        out.push(c);
      } catch (e) {
        if (e.status === 404) out.push({ id, outreach: false });   // deleted since it was listed
        else throw e;
      }
    }
  }));
  return json({ threads: out });
});

export default route({ POST });
