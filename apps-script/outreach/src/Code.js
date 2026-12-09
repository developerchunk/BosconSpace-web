// Outreach console: Google Apps Script server side. Deployed as a web app that runs as the person
// using it ("Execute as: User accessing the web app", "Who has access: anyone in boscon.space"), so
// each teammate sees only their own mailbox, Calendar and notes Sheet. No Google Cloud project,
// billing account or OAuth client is involved.
//
// The browser calls api(name, params) through google.script.run. Every answer is a JSON string,
// because google.script.run cannot return Date objects.
//
// The rules (what counts as outreach, replied, bounced, automatic) are in rules.js, which the build
// (tools/build_apps_script.mjs) puts in front of this file. GmailApp gives no REST-shaped thread, so
// toRestThread() builds one, and the same classify() that was tested before is reused unchanged.
//
// Quota (Google, "Quotas for Google Services", read 2026-12-07): Gmail read/write 50,000 per user per
// day on Workspace accounts. Google says quotas may change without notice.

const DOMAIN = 'boscon.space';
const STATUS_LABELS = {
  waiting: 'Outreach/Waiting', replied: 'Outreach/Replied', meeting: 'Outreach/Meeting', bounced: 'Outreach/Bounced',
  passed: 'Outreach/Passed', closed: 'Outreach/Closed', ignored: 'Outreach/Ignored',
};
const LABEL_PRIORITY = ['ignored', 'passed', 'closed', 'meeting', 'replied', 'bounced', 'waiting'];   // set by hand wins
const AUTO_HEADERS = ['Auto-Submitted', 'Precedence', 'X-Autoreply', 'X-Autorespond', 'X-Failed-Recipients', 'Content-Type', 'List-Id', 'List-Unsubscribe'];
const PAGE = 100;            // threads per listing call
const MAX_DETAILS = 25;      // threads per details call (keeps each call well inside the 6-minute script limit)
const SNIPPET = 180;         // characters of plain text kept per message
const NOTE_KEYS = ['threadId', 'contact', 'email', 'company', 'type', 'nextStep', 'followUp', 'notes', 'updated'];
const NOTE_HEADS = ['Thread ID', 'Contact', 'Email', 'Company', 'Type', 'Next step', 'Follow-up', 'Notes', 'Updated'];
const THREAD_ID = /^[0-9a-f]{6,24}$/;

function doGet() {
  return HtmlService.createHtmlOutputFromFile('Index')
    .setTitle('Boscon Outreach Console')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1')
    .setFaviconUrl('https://boscon.space/assets/favicon-32.png');
}

function api(name, params) {
  try {
    const me = currentUser_();
    const p = params || {};
    const handlers = { me: () => me, threads: () => listThreads_(p), details: () => threadDetails_(p, me),
      meetings: () => meetings_(p, me), applications: () => applications_(p), status: () => setStatus_(p), notes: () => notes_(p) };
    if (!handlers[name]) throw new Error(`unknown call ${name}`);
    return JSON.stringify(handlers[name]());
  } catch (e) {
    console.error(e);
    return JSON.stringify({ error: String((e && e.message) || e) });
  }
}

// The web app is limited to the domain when deployed; this check refuses anyone else all the same.
function currentUser_() {
  const email = String(Session.getActiveUser().getEmail() || '').toLowerCase();
  if (!email.endsWith('@' + DOMAIN)) throw new Error(`Only @${DOMAIN} accounts can use this console (signed in as ${email || 'unknown'}).`);
  return { email, name: email };
}

const sinceOk_ = s => /^\d{4}-\d{2}-\d{2}$/.test(String(s || ''));

// ---------- listing ----------
// Threads with mail you sent since the date, each with a change key: message count and the time of
// the last message. The browser re-reads only threads whose key changed.
function listThreads_(p) {
  if (!sinceOk_(p.since)) throw new Error('since must be YYYY-MM-DD');
  const start = Math.max(0, Number(p.pageToken) || 0);
  const found = GmailApp.search(`in:sent after:${p.since.replace(/-/g, '/')} -in:chats`, start, PAGE);
  return {
    threads: found.map(t => ({ id: t.getId(), historyId: `${t.getMessageCount()}:${t.getLastMessageDate().getTime()}` })),
    nextPageToken: found.length === PAGE ? String(start + PAGE) : null,
  };
}

// ---------- one thread ----------
function threadDetails_(p, me) {
  const ids = p.ids;
  if (!Array.isArray(ids) || !ids.length || ids.length > MAX_DETAILS || !ids.every(i => THREAD_ID.test(String(i)))) {
    throw new Error(`ids: 1 to ${MAX_DETAILS} Gmail thread ids`);
  }
  const mine = new Set([me.email, ...GmailApp.getAliases().map(a => a.toLowerCase())]);
  return {
    threads: ids.map(id => {
      const t = GmailApp.getThreadById(id);
      if (!t) return { id, outreach: false };
      const summary = classify(toRestThread_(t, mine), me.email, DOMAIN);
      if (summary.outreach) summary.labelStatus = statusFromLabels_(t.getLabels().map(l => l.getName()));
      return summary;
    }),
  };
}

const addressOf_ = v => (parseAddresses(v)[0] || { email: '' }).email;

// GmailApp thread -> the Gmail REST shape classify() reads (payload.headers, labelIds, internalDate, snippet).
// Messages you sent get the SENT label; automation headers are read only from other people's messages.
function toRestThread_(t, mine) {
  const messages = t.getMessages().filter(m => !m.isInTrash()).map(m => {
    const from = m.getFrom();
    const ours = mine.has(addressOf_(from));
    const headers = [['From', from], ['To', m.getTo()], ['Cc', m.getCc()], ['Subject', m.getSubject()]];
    if (!ours) for (const h of AUTO_HEADERS) { const v = m.getHeader(h); if (v) headers.push([h, v]); }
    return {
      id: m.getId(),
      internalDate: String(m.getDate().getTime()),
      labelIds: [...(ours ? ['SENT'] : []), ...(m.isDraft() ? ['DRAFT'] : [])],
      snippet: escapeHtml_(String(m.getPlainBody() || '').replace(/\s+/g, ' ').trim().slice(0, SNIPPET)),
      payload: { headers: headers.filter(([, v]) => v).map(([name, value]) => ({ name, value: String(value) })) },
    };
  });
  return { id: t.getId(), historyId: `${t.getMessageCount()}:${t.getLastMessageDate().getTime()}`, messages };
}

// classify() decodes HTML entities in snippets (the REST API sends them escaped); escape to match.
const escapeHtml_ = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

function statusFromLabels_(names) {
  const have = new Set(names);
  return LABEL_PRIORITY.find(k => have.has(STATUS_LABELS[k])) || null;
}

// ---------- status labels ----------
function label_(name) {
  return GmailApp.getUserLabelByName(name) || GmailApp.createLabel(name);
}

// Adds the one Outreach/* label for the status and removes any other Outreach/* label from the thread.
// No other label is touched.
function setStatus_(p) {
  if (!THREAD_ID.test(String(p.threadId || ''))) throw new Error('bad threadId');
  // 'clear' removes the thread's Outreach/* label without setting another (used to unhide an application).
  if (!STATUS_LABELS[p.status] && p.status !== 'clear') throw new Error('bad status');
  const t = GmailApp.getThreadById(p.threadId);
  if (!t) throw new Error('thread not found');
  label_('Outreach');                                    // parent first, so Gmail nests the status labels
  for (const l of t.getLabels()) {
    const n = l.getName();
    if (n.startsWith('Outreach/') && n !== STATUS_LABELS[p.status]) t.removeLabel(l);
  }
  if (p.status !== 'clear') t.addLabel(label_(STATUS_LABELS[p.status]));
  return { threadId: p.threadId, status: p.status };
}

// ---------- calendar ----------
// Every event on your default calendar from the date to 180 days ahead. Outside guests and organisers
// are listed so the page can link an event to a conversation or an application; teammates inside the
// domain (not counting you) are only counted. byEmail keeps the old shape: outside address -> events, for "Meeting".
const CAL_AHEAD_DAYS = 180;
const CAL_MAX = 2500;
function meetings_(p, me) {
  if (!sinceOk_(p.since)) throw new Error('since must be YYYY-MM-DD');
  const byEmail = {}, events = [];
  const self = String((me && me.email) || '').toLowerCase();
  const all = CalendarApp.getDefaultCalendar().getEvents(new Date(`${p.since}T00:00:00Z`), new Date(Date.now() + CAL_AHEAD_DAYS * 86400000));
  for (const ev of all.slice(0, CAL_MAX)) {
    const guests = ev.getGuestList(true);
    const outside = [], declined = new Set();
    let inside = 0;
    for (const g of guests) {
      const e = String(g.getEmail() || '').toLowerCase();
      if (!e) continue;
      if (e.endsWith('@' + DOMAIN)) { if (e !== self) inside++; continue; }   // teammates, not you
      if (e.endsWith('calendar.google.com')) continue;
      if (g.getGuestStatus() === CalendarApp.GuestStatus.NO) declined.add(e);
      outside.push(e);
    }
    const organiser = String(ev.getCreators()[0] || '').toLowerCase();
    const start = ev.getStartTime().toISOString();
    const item = { id: ev.getId(), title: ev.getTitle() || '(no title)', start, end: ev.getEndTime().toISOString(),
      allDay: ev.isAllDayEvent(), location: String(ev.getLocation() || '').slice(0, 200), organiser,
      guests: outside, insideGuests: inside, declinedBy: [...declined], myStatus: String(ev.getMyStatus() || '') };
    events.push(item);
    const people = new Set([...outside.filter(e => !declined.has(e)), ...(organiser && !organiser.endsWith('@' + DOMAIN) ? [organiser] : [])]);
    for (const e of people) (byEmail[e] = byEmail[e] || []).push({ summary: item.title, start });
  }
  return { byEmail, events, truncated: all.length > CAL_MAX };
}

// ---------- applications made through platforms ----------
// Found from the platform's confirmation email; later emails in that thread, and from the same sender
// domain unless it is a shared form or mailing service, move the status on. Reads up to APP_MAX
// candidate threads per call.
const APP_MAX = 60;
const APP_UPDATES_MAX = 15;
const APP_QUERY = '("thank you for applying" OR "thanks for applying" OR "application received" OR "received your application" ' +
  'OR "your application" OR "submission received" OR "received your submission" OR "application confirmation" OR "successfully submitted")';
function applications_(p) {
  if (!sinceOk_(p.since)) throw new Error('since must be YYYY-MM-DD');
  const after = p.since.replace(/-/g, '/');
  const found = GmailApp.search(`after:${after} -in:sent -in:chats -from:${DOMAIN} ${APP_QUERY}`, 0, APP_MAX);
  const apps = new Map();
  for (const t of found) {
    const msgs = t.getMessages().filter(m => !m.isInTrash());
    const first = msgs[0];
    if (!first) continue;
    const from = parseAddresses(first.getFrom())[0] || { name: '', email: '' };
    const body = String(first.getPlainBody() || '');
    if (!isApplicationConfirmation(first.getSubject(), body, from.email, DOMAIN)) continue;
    const confirm = { id: t.getId(), at: first.getDate().getTime(), subject: first.getSubject(), body, from };
    const updates = msgs.slice(1).filter(m => !String(m.getFrom()).toLowerCase().includes('@' + DOMAIN))
      .map(m => ({ at: m.getDate().getTime(), subject: m.getSubject(), body: String(m.getPlainBody() || '') }));
    if (!isSharedSender(from.email)) {
      const day = new Date(confirm.at).toISOString().slice(0, 10).replace(/-/g, '/');
      for (const u of GmailApp.search(`from:${senderDomain(from.email)} after:${day} -in:sent`, 0, APP_UPDATES_MAX)) {
        if (u.getId() === t.getId()) continue;
        for (const m of u.getMessages()) {
          if (m.getDate().getTime() > confirm.at && senderDomain(addressOf_(m.getFrom())) === senderDomain(from.email)) {
            updates.push({ at: m.getDate().getTime(), subject: m.getSubject(), body: String(m.getPlainBody() || '') });
          }
        }
      }
    }
    const a = summarizeApplication(confirm, updates);
    a.ignored = t.getLabels().some(l => l.getName() === STATUS_LABELS.ignored);
    // The same programme confirmed twice (a resubmission): keep the first application.
    const key = `${senderDomain(from.email)}|${a.program.toLowerCase()}`;
    if (!apps.has(key) || apps.get(key).appliedAt > a.appliedAt) apps.set(key, a);
  }
  return { applications: [...apps.values()].sort((x, y) => y.appliedAt - x.appliedAt), capped: found.length === APP_MAX };
}

// ---------- notes Sheet ----------
// One Sheet per person in their own Drive, made on first use; its id is kept in the person's own
// script properties. Every cell is plain text and values that start with = + - @ get a leading
// apostrophe, so nothing typed into a note runs as a formula.
function notesSheet_() {
  const props = PropertiesService.getUserProperties();
  const id = props.getProperty('notesSheetId');
  if (id) {
    try { const ss = SpreadsheetApp.openById(id); return { ss, sheet: ss.getSheets()[0] }; } catch (e) { /* deleted: make a new one */ }
  }
  const ss = SpreadsheetApp.create('Boscon outreach console notes');
  const sheet = ss.getSheets()[0].setName('Outreach');
  sheet.getRange(1, 1, 1000, NOTE_KEYS.length).setNumberFormat('@');
  sheet.getRange(1, 1, 1, NOTE_HEADS.length).setValues([NOTE_HEADS]);
  sheet.setFrozenRows(1);
  props.setProperty('notesSheetId', ss.getId());
  return { ss, sheet };
}

const asText_ = v => { const s = String(v == null ? '' : v).slice(0, 5000); return /^[=+\-@]/.test(s) ? `'${s}` : s; };
const fromText_ = v => String(v == null ? '' : v).replace(/^'(?=[=+\-@])/, '');

function readNotes_(sheet) {
  const rows = sheet.getDataRange().getValues().slice(1);
  return rows.map((r, i) => ({ row: i + 2, ...Object.fromEntries(NOTE_KEYS.map((k, j) => [k, fromText_(r[j])])) })).filter(n => n.threadId);
}

function notes_(p) {
  const { ss, sheet } = notesSheet_();
  const sheetUrl = ss.getUrl();
  if (!p.note) return { sheetUrl, notes: readNotes_(sheet) };
  const note = p.note;
  if (!THREAD_ID.test(String(note.threadId || ''))) throw new Error('bad threadId');
  const lock = LockService.getUserLock();
  lock.waitLock(10000);
  try {
    const existing = readNotes_(sheet).find(n => n.threadId === note.threadId);
    const row = NOTE_KEYS.map(k => k === 'updated' ? new Date().toISOString() : String(note[k] != null ? note[k] : existing ? existing[k] : ''));
    const at = existing ? existing.row : sheet.getLastRow() + 1;
    const range = sheet.getRange(at, 1, 1, NOTE_KEYS.length);
    range.setNumberFormat('@');
    range.setValues([row.map(asText_)]);
    return { sheetUrl, note: Object.fromEntries(NOTE_KEYS.map((k, j) => [k, row[j]])) };
  } finally { lock.releaseLock(); }
}
