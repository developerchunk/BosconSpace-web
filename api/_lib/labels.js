// Outreach statuses as nested Gmail labels ("Outreach/Replied" and so on), so a thread's status is
// visible in Gmail itself. The console only ever adds or removes labels under "Outreach/"; it never
// touches any other label on a thread.
import { gjson, HOSTS } from './google.js';
import { STATUS_ORDER, STATUS_NAMES } from '../../console/rules.js';

export const STATUSES = Object.fromEntries(STATUS_ORDER.map(k => [k, { label: `Outreach/${STATUS_NAMES[k] === 'No reply yet' ? 'Waiting' : STATUS_NAMES[k]}` }]));
const MANUAL_FIRST = ['ignored', 'passed', 'closed', 'meeting', 'replied', 'bounced', 'waiting'];

// Label ids by name, creating any missing ones. One labels.list per call (1 quota unit).
export async function ensureLabels(session) {
  const have = new Map(((await gjson(session, `${HOSTS.gmail}/users/me/labels`)).labels || []).map(l => [l.name, l.id]));
  for (const name of ['Outreach', ...Object.values(STATUSES).map(s => s.label)]) {
    if (have.has(name)) continue;
    try {
      const l = await gjson(session, `${HOSTS.gmail}/users/me/labels`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, labelListVisibility: 'labelShow', messageListVisibility: 'show' }),
      });
      have.set(name, l.id);
    } catch (e) {
      // Another tab made it a moment ago, or labels.list left it out: look it up again by name.
      if (e.status !== 409) throw e;
      const again = ((await gjson(session, `${HOSTS.gmail}/users/me/labels`)).labels || []).find(l => l.name === name);
      if (!again) throw e;
      have.set(name, again.id);
    }
  }
  return have;
}

// The status a thread's labels say it has, or null. If a thread somehow carries two Outreach labels,
// one set by hand wins, then the furthest automatic one.
export function statusFromLabels(labelIds, idsByName) {
  const ids = new Set(labelIds || []);
  return MANUAL_FIRST.find(k => ids.has(idsByName.get(STATUSES[k].label))) || null;
}

export async function setThreadStatus(session, idsByName, threadId, status) {
  const add = STATUSES[status].label;
  const remove = Object.values(STATUSES).map(s => s.label).filter(n => n !== add).map(n => idsByName.get(n)).filter(Boolean);
  return gjson(session, `${HOSTS.gmail}/users/me/threads/${encodeURIComponent(threadId)}/modify`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ addLabelIds: [idsByName.get(add), idsByName.get('Outreach')].filter(Boolean), removeLabelIds: remove }),
  });
}
