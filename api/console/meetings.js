// GET /api/console/meetings?since=YYYY-MM-DD: events on your primary calendar from that date to 180 days
// ahead, keyed by each outside attendee's email, so the console can mark a contact "Meeting".
import { api, json, route } from '../_lib/http.js';
import { gjson, HOSTS } from '../_lib/google.js';
import { consoleConfig } from '../_lib/session.js';

export const GET = api(async (request, s) => {
  const since = new URL(request.url).searchParams.get('since') || '';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(since)) return json({ error: 'since must be YYYY-MM-DD' }, 400);
  const domain = consoleConfig().domain;
  const byEmail = {};
  let pageToken = '';
  let pages = 0;
  do {
    const p = new URLSearchParams({ timeMin: `${since}T00:00:00Z`, timeMax: new Date(Date.now() + 180 * 86400000).toISOString(),
      singleEvents: 'true', orderBy: 'startTime', maxResults: '2500',
      fields: 'items(status,summary,start,attendees(email,responseStatus),organizer(email)),nextPageToken' });
    if (pageToken) p.set('pageToken', pageToken);
    const r = await gjson(s, `${HOSTS.calendar}/calendars/primary/events?${p}`);
    for (const ev of r.items || []) {
      if (ev.status === 'cancelled') continue;
      const start = ev.start?.dateTime || ev.start?.date;
      const people = [...(ev.attendees || []).filter(a => a.responseStatus !== 'declined').map(a => a.email), ev.organizer?.email];
      for (const e of new Set(people.filter(Boolean).map(x => x.toLowerCase()))) {
        if (e.endsWith('@' + domain) || e.endsWith('calendar.google.com')) continue;
        (byEmail[e] ||= []).push({ summary: ev.summary || '', start });
      }
    }
    pageToken = r.nextPageToken || '';
  } while (pageToken && ++pages < 5);
  return json({ byEmail });
});

export default route({ GET });
