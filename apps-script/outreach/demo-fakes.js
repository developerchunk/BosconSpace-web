// Fake Apps Script services (GmailApp, CalendarApp, SpreadsheetApp, PropertiesService, Session,
// LockService, HtmlService) for the outreach console's tests and local demo. Plain script, no modules:
// tools/test_apps_script.mjs loads it in a Node vm, and the build puts it inside demo/index.html.
// Not deployed. Every name and address in demoData() is invented (.example domains cannot exist).
//
// Where real behaviour matters to the console, the fakes copy it: Sheets treats a value starting with
// "=" as a formula and stores "'text" as plain text without the apostrophe; GmailApp.search pages with
// (start, max); a thread's labels are user labels only.

function makeFakes(data) {
  const me = data.me;
  const labels = new Map();                              // name -> label
  const mkLabel = name => ({ getName: () => name });
  const calls = { search: 0, getThreadById: 0, getPlainBody: 0, setValues: 0 };

  const message = m => ({
    getId: () => m.id, getFrom: () => m.from, getTo: () => m.to || '', getCc: () => m.cc || '',
    getSubject: () => m.subject, getDate: () => new Date(m.at),
    getPlainBody: () => { calls.getPlainBody++; return m.body || ''; },
    getHeader: name => { const k = Object.keys(m.headers || {}).find(h => h.toLowerCase() === name.toLowerCase()); return k ? m.headers[k] : ''; },
    isDraft: () => Boolean(m.draft), isInTrash: () => Boolean(m.trash),
  });
  const thread = t => ({
    getId: () => t.id,
    getMessageCount: () => t.messages.length,
    getLastMessageDate: () => new Date(Math.max(...t.messages.map(m => m.at))),
    getMessages: () => t.messages.map(message),
    getLabels: () => [...t.labels].map(n => labels.get(n) || mkLabel(n)),
    addLabel(l) { t.labels.add(l.getName()); return this; },
    removeLabel(l) { t.labels.delete(l.getName()); return this; },
  });
  for (const t of data.threads) t.labels = new Set(t.labels || []);

  const fromMe = m => (m.from || '').toLowerCase().includes(me) || (data.aliases || []).some(a => (m.from || '').toLowerCase().includes(a));
  const GmailApp = {
    search(q, start, max) {
      calls.search++;
      const after = (q.match(/after:(\d{4})\/(\d{2})\/(\d{2})/) || []).slice(1).map(Number);
      const since = after.length ? Date.UTC(after[0], after[1] - 1, after[2]) : 0;
      const hits = data.threads.filter(t => q.includes('in:sent') && t.messages.some(m => fromMe(m) && !m.draft && m.at >= since))
        .sort((a, b) => Math.max(...b.messages.map(m => m.at)) - Math.max(...a.messages.map(m => m.at)));
      if (max > 500) throw new Error('Argument max cannot be more than 500');
      return hits.slice(start, start + max).map(thread);
    },
    getThreadById(id) { calls.getThreadById++; const t = data.threads.find(x => x.id === id); return t ? thread(t) : null; },
    getAliases: () => (data.aliases || []).slice(),
    getUserLabelByName: name => labels.get(name) || null,
    createLabel(name) { if (labels.has(name)) throw new Error('Label name exists or conflicts'); const l = mkLabel(name); labels.set(name, l); return l; },
  };
  for (const n of data.userLabels || []) labels.set(n, mkLabel(n));

  const GuestStatus = { NO: 'NO', YES: 'YES', MAYBE: 'MAYBE', INVITED: 'INVITED', OWNER: 'OWNER' };
  const CalendarApp = {
    GuestStatus,
    getDefaultCalendar: () => ({
      getEvents: (a, b) => (data.events || []).filter(e => e.start >= a.getTime() && e.start <= b.getTime()).map(e => ({
        getTitle: () => e.title, getStartTime: () => new Date(e.start), getCreators: () => e.creators || [],
        getGuestList: includeOwner => (e.guests || []).filter(g => includeOwner || g.status !== 'OWNER')
          .map(g => ({ getEmail: () => g.email, getGuestStatus: () => g.status })),
      })),
    }),
  };

  // Sheets: a cell holds { v } (a value) or { f } (a formula, which reads back as its result).
  const files = new Map();
  let nextFile = 1;
  const mkSheet = () => {
    const cells = [];                                    // rows of cells
    const sheet = {
      name: 'Sheet1', frozen: 0, cells,
      setName(n) { this.name = n; return this; },
      setFrozenRows(n) { this.frozen = n; },
      getLastRow: () => cells.length,
      getRange(row, col, nr = 1, nc = 1) {
        return {
          setNumberFormat() { return this; },
          setValues(values) {
            calls.setValues++;
            if (values.length !== nr || values.some(r => r.length !== nc)) throw new Error('The number of rows or columns in the data does not match the range');
            values.forEach((r, i) => r.forEach((v, j) => {
              const s = String(v);
              while (cells.length < row + i) cells.push([]);
              cells[row - 1 + i][col - 1 + j] = s.startsWith("'") ? { v: s.slice(1) } : s.startsWith('=') ? { f: s } : { v: s };
            }));
          },
        };
      },
      getDataRange: () => ({ getValues: () => cells.map(r => r.map(c => (c ? ('f' in c ? '#FORMULA-RAN' : c.v) : ''))) }),
    };
    return sheet;
  };
  const SpreadsheetApp = {
    create(name) {
      const id = `sheet${nextFile++}`;
      const sheets = [mkSheet()];
      const ss = { name, getId: () => id, getUrl: () => `https://docs.google.com/spreadsheets/d/${id}/edit`, getSheets: () => sheets };
      files.set(id, ss);
      return ss;
    },
    openById(id) { if (!files.has(id)) throw new Error(`Document ${id} is missing (perhaps it was deleted?)`); return files.get(id); },
  };

  const props = new Map();
  const PropertiesService = { getUserProperties: () => ({ getProperty: k => (props.has(k) ? props.get(k) : null), setProperty(k, v) { props.set(k, String(v)); return this; } }) };
  const Session = { getActiveUser: () => ({ getEmail: () => data.activeUser || me }) };
  const LockService = { getUserLock: () => ({ waitLock() {}, releaseLock() {} }) };
  const out = { setTitle() { return out; }, addMetaTag() { return out; }, setFaviconUrl() { return out; } };
  const HtmlService = { createHtmlOutputFromFile: () => out };

  return { GmailApp, CalendarApp, SpreadsheetApp, PropertiesService, Session, LockService, HtmlService, data, files, calls, labels };
}

function demoData() {
  const me = 'aditya@boscon.space';
  const now = Date.now(), D = 86400000;
  let n = 0;
  const pitch = 'Sharing a short note on Boscon Space: compute hosted in the stratosphere, then in orbit.';
  const thread = (to, subject, steps, extra = {}) => {
    const id = `18c00000000000${(++n).toString(16).padStart(2, '0')}`;
    return { id, ...extra, messages: steps.map(([daysAgo, who, m = {}], i) => ({
      id: `${id}m${i}`, at: now - daysAgo * D, from: who === 'me' ? `Aditya Shinde <${me}>` : who, to: who === 'me' ? to : me,
      subject: i ? `Re: ${subject}` : subject, body: m.body || (who === 'me' ? pitch : ''), headers: m.headers || {}, ...m.flags,
    })) };
  };
  return {
    me, userLabels: ['Investors'],
    threads: [
      thread('"Mehta, Riya" <riya@northstar-vc.example>', 'Boscon Space: pre-seed intro', [[21, 'me'], [18, 'Riya Mehta <riya@northstar-vc.example>', { body: 'Thanks Aditya, can you send the deck and a few times next week?' }], [17, 'me', { body: 'Deck attached. Tuesday or Wednesday afternoon both work.' }]]),
      thread('Arjun Rao <arjun@orbitfund.example>', 'Compute in the stratosphere', [[12, 'me']]),
      thread('Sana Iqbal <sana@deeptechangels.example>', 'HAB-1 flight data and next steps', [[9, 'me'], [8, 'Sana Iqbal <sana@deeptechangels.example>', { body: 'Interesting. Who else is on the round so far?' }]]),
      thread('ops@closedfund.example', 'Boscon Space: pre-seed intro', [[6, 'me'], [6, 'Mail Delivery Subsystem <mailer-daemon@googlemail.com>', { body: "Address not found. Your message wasn't delivered to ops@closedfund.example", headers: { 'X-Failed-Recipients': 'ops@closedfund.example', 'Content-Type': 'multipart/report; report-type=delivery-status; boundary="x"' } }]]),
      thread('Lena Park <lena@heliosventures.example>', 'Boscon Space x Helios', [[15, 'me'], [15, 'Lena Park <lena@heliosventures.example>', { body: 'I am out of office until 10 December with limited access to email.', headers: { 'Auto-Submitted': 'auto-replied' } }]]),
      thread('Vikram Das <vikram@founderstudio.example>', 'Founder to founder: power and heat at altitude', [[30, 'me'], [27, 'Vikram Das <vikram@founderstudio.example>', { body: 'Happy to share what we learned. Calendar invite sent.' }]]),
      thread('Maya Chen <maya@lowearth.example>', 'Boscon Space: pre-seed intro', [[3, 'me']]),
      thread('Tom Becker <tom@pragmacap.example>', 'Following up: Boscon Space', [[40, 'me'], [25, 'me'], [24, 'Tom Becker <tom@pragmacap.example>', { body: 'We are going to pass for now, too early for our fund. Keep us posted.' }]]),
    ],
    events: [{ title: 'Boscon Space x Founder Studio', start: now + 3 * D, creators: [me],
      guests: [{ email: 'vikram@founderstudio.example', status: 'YES' }, { email: me, status: 'OWNER' }] }],
  };
}
