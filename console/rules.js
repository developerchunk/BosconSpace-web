// Outreach rules: which threads count as outreach and what status each one has. Pure functions, no I/O,
// used by the server (api/console/details.js) and the browser (console.js). Tests: tools/test_console.mjs.

export const STATUS_ORDER = ['waiting', 'replied', 'meeting', 'bounced', 'passed', 'closed', 'ignored'];
export const STATUS_NAMES = { waiting: 'No reply yet', replied: 'Replied', meeting: 'Meeting', bounced: 'Bounced',
  passed: 'Passed', closed: 'Closed', ignored: 'Ignored' };
const RANK = { bounced: 0, waiting: 1, replied: 2, meeting: 3 };
const MANUAL = new Set(['passed', 'closed', 'ignored']);

// Combines the status the Gmail label holds (null if none) with what the thread and calendar show now.
// Automatic statuses only move forward (waiting, replied, meeting); one set by hand (passed, closed,
// ignored) is never replaced. Bounced gives way to any real reply or meeting.
export function effectiveStatus(labelStatus, detected, hasMeeting) {
  const now = hasMeeting ? 'meeting' : detected;
  if (!labelStatus) return now;
  if (MANUAL.has(labelStatus)) return labelStatus;
  return (RANK[now] ?? 0) > (RANK[labelStatus] ?? 0) ? now : labelStatus;
}

// ---------- reading one message's headers ----------
export const HEADERS = ['From', 'To', 'Cc', 'Subject', 'Date', 'Auto-Submitted', 'Precedence', 'X-Autoreply', 'X-Autorespond',
  'X-Auto-Response-Suppress', 'X-Failed-Recipients', 'Content-Type', 'List-Id', 'List-Unsubscribe', 'Return-Path'];

export function header(msg, name) {
  const h = (msg.payload?.headers || []).find(x => x.name.toLowerCase() === name.toLowerCase());
  return h ? h.value : '';
}

// "Ann Lee <ann@fund.vc>, bob@x.com" -> [{ name: 'Ann Lee', email: 'ann@fund.vc' }, { name: 'bob@x.com', email: 'bob@x.com' }]
// Splits on commas outside quotes and angle brackets, so '"Lee, Ann" <ann@fund.vc>' stays one address.
export function parseAddresses(value) {
  const parts = [];
  let cur = '', quoted = false, angle = false;
  for (const ch of String(value || '')) {
    if (ch === '"') quoted = !quoted;
    else if (ch === '<' && !quoted) angle = true;
    else if (ch === '>' && !quoted) angle = false;
    if ((ch === ',' || ch === ';') && !quoted && !angle) { parts.push(cur); cur = ''; } else cur += ch;
  }
  parts.push(cur);
  const out = [];
  for (const p of parts) {
    const m = p.match(/<\s*([^<>\s]+@[^<>\s]+)\s*>/) || p.match(/([^\s<>"]+@[^\s<>"]+)/);
    if (!m) continue;
    const email = m[1].toLowerCase().replace(/^mailto:/, '');
    const name = p.includes('<') ? p.slice(0, p.indexOf('<')).trim().replace(/^"|"$/g, '').replace(/\\"/g, '"').trim() : '';
    out.push({ name: name || email, email });
  }
  return out;
}

const BOUNCE_SENDER = /^(mailer-daemon|postmaster|mail-delivery-subsystem|mail-daemon|mailerdaemon)@/i;
const BOUNCE_SUBJECT = /(delivery status notification \(failure\)|undeliverable|undelivered mail|mail delivery (failed|failure|subsystem)|delivery (has )?failed|returned mail|failure notice|address not found|message not delivered|could not be delivered)/i;
// Senders that are machines or shared inboxes, never a person answering (pattern after twenty CRM's
// is-group-email check, written fresh here; twenty's server code is AGPL).
const SYSTEM_SENDER = /^(no-?reply|do-?not-?reply|notifications?|notify|alerts?|bounces?|automated|calendar-notification|drive-shares-dm-noreply)[-+._a-z0-9]*@/i;
const AUTO_SUBJECT = /^(automatic reply|auto(matic)?[- ]?(reply|response)|auto:|out of (the )?office|ooo\b|abwesenheitsnotiz|réponse automatique|respuesta automática)/i;

export function isBounce(msg) {
  const from = parseAddresses(header(msg, 'From'))[0]?.email || '';
  const subject = header(msg, 'Subject');
  if (/\(delay\)/i.test(subject)) return false;                 // "will keep trying": not a failure yet
  if (header(msg, 'X-Failed-Recipients')) return true;
  if (/multipart\/report/i.test(header(msg, 'Content-Type')) && /report-type="?delivery-status/i.test(header(msg, 'Content-Type'))) return true;
  return BOUNCE_SENDER.test(from) && BOUNCE_SUBJECT.test(subject);
}

export function isAutoReply(msg) {
  const from = parseAddresses(header(msg, 'From'))[0]?.email || '';
  if (BOUNCE_SENDER.test(from) || SYSTEM_SENDER.test(from)) return true;   // incl. delay notices
  const as = header(msg, 'Auto-Submitted').toLowerCase();
  if (as && as !== 'no') return true;                            // RFC 3834
  if (header(msg, 'X-Autoreply') || header(msg, 'X-Autorespond')) return true;
  if (/^(auto_reply|bulk|junk|list)$/i.test(header(msg, 'Precedence').trim())) return true;
  if (header(msg, 'List-Id') || header(msg, 'List-Unsubscribe')) return true;   // a newsletter or list, not a person
  return AUTO_SUBJECT.test(header(msg, 'Subject').trim());
}

// ---------- one thread ----------
// thread: Gmail threads.get (format=metadata). me: the signed-in address. domain: 'boscon.space'.
// Returns the summary the console shows, or { id, outreach: false } for threads that are not outreach.
export function classify(thread, me, domain) {
  const inDomain = email => email.endsWith('@' + domain);
  const msgs = (thread.messages || []).filter(m => !(m.labelIds || []).includes('DRAFT'))
    .sort((a, b) => Number(a.internalDate) - Number(b.internalDate));
  const base = { id: thread.id, historyId: thread.historyId, outreach: false };
  if (!msgs.length) return base;

  const fromOf = m => parseAddresses(header(m, 'From'))[0] || { name: '', email: '' };
  const ours = m => (m.labelIds || []).includes('SENT') || inDomain(fromOf(m).email) || fromOf(m).email === me;
  const first = msgs[0];
  if (!ours(first)) return base;                                 // someone else started it
  const contacts = new Map();
  for (const a of [...parseAddresses(header(first, 'To')), ...parseAddresses(header(first, 'Cc'))]) {
    if (!inDomain(a.email) && a.email !== me) contacts.set(a.email, a);
  }
  if (!contacts.size) return base;                               // internal mail only

  const labelStatus = null;
  const out = msgs.map(m => {
    const own = ours(m);
    const flag = own ? null : isBounce(m) ? 'bounce' : isAutoReply(m) ? 'auto' : null;
    const f = fromOf(m);
    if (!own && !flag && !inDomain(f.email) && !contacts.has(f.email)) contacts.set(f.email, f);   // a colleague of theirs answered
    return { id: m.id, at: Number(m.internalDate), ours: own, from: f.name && f.name !== f.email ? `${f.name} <${f.email}>` : f.email,
      flag, snippet: decode(m.snippet || ''), human: !own && !flag && !inDomain(f.email) };
  });

  const replies = out.filter(m => m.human);
  const bounces = out.filter(m => m.flag === 'bounce');
  let detected = 'waiting', detectReason = `${out.filter(m => m.ours).length} sent, no reply`;
  if (replies.length) { detected = 'replied'; detectReason = `${replies.length} repl${replies.length === 1 ? 'y' : 'ies'} from outside ${domain}`; }
  else if (bounces.length) {
    detected = 'bounced';
    const failed = msgs.filter(isBounce).map(m => header(m, 'X-Failed-Recipients')).filter(Boolean).join(', ');
    detectReason = failed ? `delivery failed to ${failed}` : 'delivery failure notice in the thread';
  }
  const lastHumanOrOurs = [...out].reverse().find(m => m.ours || m.human);
  return {
    ...base, outreach: true, labelStatus, detected, detectReason,
    subject: header(first, 'Subject').replace(/^\s*((re|fwd?|aw|wg)\s*:\s*)+/i, ''),
    contacts: [...contacts.values()],
    firstSentAt: out[0].at,
    lastMessageAt: out[out.length - 1].at,
    lastSnippet: (lastHumanOrOurs || out[out.length - 1]).snippet,
    awaitingUs: Boolean(lastHumanOrOurs && lastHumanOrOurs.human),   // they wrote last: your turn
    messageCount: out.length,
    messages: out.map(({ human, ...m }) => m),
  };
}

// Business days (Monday to Friday) from one time to another, counted in whole days.
export function businessDaysBetween(fromMs, toMs) {
  let n = 0;
  const d = new Date(fromMs); d.setHours(0, 0, 0, 0);
  const end = new Date(toMs); end.setHours(0, 0, 0, 0);
  while (d < end) { d.setDate(d.getDate() + 1); if (d.getDay() !== 0 && d.getDay() !== 6) n++; }
  return n;
}

// A thread needs a nudge when you wrote last, nobody has answered, and at least `days` business
// days have passed. Only for statuses where a nudge makes sense.
export function followUpDue(summary, status, days, nowMs = Date.now()) {
  if (!['waiting', 'replied'].includes(status) || summary.awaitingUs) return false;
  const lastOurs = [...(summary.messages || [])].reverse().find(m => m.ours);
  return Boolean(lastOurs) && businessDaysBetween(lastOurs.at, nowMs) >= days;
}

// Gmail snippets arrive HTML-escaped.
function decode(s) {
  return s.replace(/&(#\d+|#x[0-9a-f]+|amp|lt|gt|quot|apos|nbsp);/gi, (all, e) => {
    const k = e.toLowerCase();
    if (k[0] === '#') return String.fromCodePoint(k[1] === 'x' ? parseInt(k.slice(2), 16) : Number(k.slice(1)));
    return { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' }[k];
  });
}
