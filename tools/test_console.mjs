// Tests for the outreach console: the rules in console/rules.js and every /api/console route, run
// against tools/mock_google.mjs. No network, no real Google account.
//
//   node website/tools/test_console.mjs           # all must PASS
//   node website/tools/test_console.mjs --break   # domain check and auto-reply filter disabled: must FAIL
import { readFileSync, writeFileSync, mkdtempSync, cpSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { randomBytes } from 'node:crypto';
import { startMockGoogle } from './mock_google.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const BREAK = process.argv.includes('--break');

// Copy api/ and console/ to a temp dir so --break can alter them without touching the real files.
const tmp = mkdtempSync(join(tmpdir(), 'console-'));
cpSync(join(ROOT, 'api'), join(tmp, 'api'), { recursive: true });
mkdirSync(join(tmp, 'console'));
cpSync(join(ROOT, 'console', 'rules.js'), join(tmp, 'console', 'rules.js'));
const patch = (file, from, to) => {
  const p = join(tmp, file); const s = readFileSync(p, 'utf8');
  if (!s.includes(from)) throw new Error(`break target not found in ${file}`);
  writeFileSync(p, s.replace(from, to));
};
if (BREAK) {
  patch('api/_lib/google.js', "if (claims.hd !== c.domain || !email.endsWith('@' + c.domain))", 'if (false)');
  patch('console/rules.js', 'export function isAutoReply(msg) {', 'export function isAutoReply(msg) { return false;');
}

const DOMAIN = 'boscon.space';
const T = s => `18c00000000000${s}`;   // real Gmail thread ids are 16 hex characters
const ME = `aditya@${DOMAIN}`;
const day = n => Date.UTC(2026, 10, n, 9);
const msg = (id, at, headers, extra = {}) => ({ id, internalDate: at, headers: { Subject: 'Boscon Space: compute in the stratosphere', ...headers }, ...extra });
const SENT = ['SENT'];
const threads = [
  { id: T('a1'), historyId: '10', messages: [   // reply from the VC
    msg('m1', day(1), { From: `Aditya <${ME}>`, To: '"Lee, Ann" <ann@fund.vc>' }, { labelIds: SENT }),
    msg('m2', day(3), { From: 'Ann Lee <ann@fund.vc>', To: ME, Subject: 'Re: Boscon Space: compute in the stratosphere' }, { snippet: 'Happy to talk &amp; see the deck' }),
  ] },
  { id: T('a2'), historyId: '11', messages: [   // only an out-of-office answer
    msg('m3', day(2), { From: ME, To: 'raj@vc.in' }, { labelIds: SENT }),
    msg('m4', day(2), { From: 'raj@vc.in', To: ME, Subject: 'Automatic reply: Boscon', 'Auto-Submitted': 'auto-replied' }),
  ] },
  { id: T('a3'), historyId: '12', messages: [   // bounced
    msg('m5', day(4), { From: ME, To: 'nobody@gone.io' }, { labelIds: SENT }),
    msg('m6', day(4), { From: 'Mail Delivery Subsystem <mailer-daemon@googlemail.com>', To: ME,
      Subject: 'Delivery Status Notification (Failure)', 'X-Failed-Recipients': 'nobody@gone.io',
      'Content-Type': 'multipart/report; report-type=delivery-status; boundary="x"' }),
  ] },
  { id: T('a4'), historyId: '13', messages: [   // a delay notice is not a bounce
    msg('m7', day(5), { From: ME, To: 'slow@mx.org' }, { labelIds: SENT }),
    msg('m8', day(5), { From: 'mailer-daemon@googlemail.com', To: ME, Subject: 'Delivery Status Notification (Delay)' }),
  ] },
  { id: T('a5'), historyId: '14', messages: [   // they started it: not outreach
    msg('m9', day(5), { From: 'pitch@startup.com', To: ME }),
    msg('m10', day(6), { From: ME, To: 'pitch@startup.com' }, { labelIds: SENT }),
  ] },
  { id: T('a6'), historyId: '15', messages: [   // internal only: not outreach
    msg('m11', day(6), { From: ME, To: `team@${DOMAIN}` }, { labelIds: SENT }),
  ] },
  { id: T('a7'), historyId: '16', messages: [   // no reply; meeting comes from the calendar
    msg('m12', day(7), { From: ME, To: 'Priya <priya@angel.co>', Cc: `cofounder@${DOMAIN}` }, { labelIds: [...SENT, 'Label_user1'] }),
  ] },
  { id: T('a8'), historyId: '17', messages: [   // newsletter-style auto mail from them
    msg('m13', day(8), { From: ME, To: 'hello@bigfund.com' }, { labelIds: SENT }),
    msg('m14', day(8), { From: 'hello@bigfund.com', To: ME, 'List-Unsubscribe': '<mailto:u@bigfund.com>' }),
  ] },
];
const events = [{ status: 'confirmed', summary: 'Boscon x Priya', start: { dateTime: '2026-11-20T10:00:00+05:30' },
  attendees: [{ email: 'priya@angel.co', responseStatus: 'accepted' }, { email: ME }], organizer: { email: ME } }];

const g = await startMockGoogle({ email: ME, threads, events });
Object.assign(process.env, { GOOGLE_TEST_ORIGIN: g.origin, GOOGLE_CLIENT_ID: 'test-client', GOOGLE_CLIENT_SECRET: 'x',
  CONSOLE_SECRET: randomBytes(32).toString('hex'), CONSOLE_DOMAIN: DOMAIN });
delete process.env.VERCEL;

const load = name => import(pathToFileURL(join(tmp, 'api', 'console', `${name}.js`)).href);
const rules = await import(pathToFileURL(join(tmp, 'console', 'rules.js')).href);
const R = Object.fromEntries(await Promise.all(['login', 'callback', 'logout', 'me', 'threads', 'details', 'meetings', 'status', 'notes'].map(async n => [n, await load(n)])));

let failed = 0, n = 0;
const check = (name, ok, detail = '') => { n++; if (!ok) failed++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok || !detail ? '' : `  (${detail})`}`); };
const BASE = 'https://boscon.space';
const req = (path, { cookie, method = 'GET', body, xc = true } = {}) => new Request(BASE + path, {
  method, body: body && JSON.stringify(body),
  headers: { ...(cookie ? { cookie } : {}), ...(body ? { 'content-type': 'application/json' } : {}), ...(xc && method !== 'GET' ? { 'x-console': '1' } : {}) } });
const cookies = r => r.headers.getSetCookie().map(c => c.split(';')[0]).filter(c => !c.endsWith('='));
const cookieVal = (r, name) => cookies(r).find(c => c.startsWith(name + '='));

// ---------- pure rules ----------
const sum = Object.fromEntries(threads.map(t => [t.id, rules.classify(g.state.threads.find(x => x.id === t.id) && toGmail(t), ME, DOMAIN)]));
function toGmail(t) {   // the same shape the mock returns from threads.get
  return { id: t.id, historyId: t.historyId, messages: t.messages.map(m => ({ id: m.id, labelIds: m.labelIds || [], internalDate: String(m.internalDate),
    snippet: m.snippet || '', payload: { headers: Object.entries(m.headers).map(([name, value]) => ({ name, value })) } })) };
}
check('reply from an outside person is Replied', sum[T('a1')].detected === 'replied', sum[T('a1')].detected);
check('their reply leaves the next move with us', sum[T('a1')].awaitingUs === true);
check('contact name keeps its comma', sum[T('a1')].contacts[0]?.name === 'Lee, Ann', JSON.stringify(sum[T('a1')].contacts));
check('snippet entities decoded', sum[T('a1')].lastSnippet === 'Happy to talk & see the deck', sum[T('a1')].lastSnippet);
check('out-of-office answer is not a reply', sum[T('a2')].detected === 'waiting', sum[T('a2')].detected);
check('delivery failure is Bounced', sum[T('a3')].detected === 'bounced' && /nobody@gone\.io/.test(sum[T('a3')].detectReason), sum[T('a3')].detectReason);
check('delivery delay is not a bounce', sum[T('a4')].detected === 'waiting', sum[T('a4')].detected);
check('thread someone else started is not outreach', sum[T('a5')].outreach === false);
check('internal-only thread is not outreach', sum[T('a6')].outreach === false);
check('Cc to a colleague is not a contact', sum[T('a7')].contacts.length === 1 && sum[T('a7')].contacts[0].email === 'priya@angel.co', JSON.stringify(sum[T('a7')].contacts));
check('list mail from them is not a reply', sum[T('a8')].detected === 'waiting', sum[T('a8')].detected);
{
  const nr = { From: 'GitHub <noreply@github.com>', To: ME };
  const t = toGmail({ id: T('b1'), historyId: '1', messages: [msg('n1', day(9), { From: ME, To: 'x@vc.com' }, { labelIds: SENT }), msg('n2', day(9), nr)] });
  check('a noreply@ sender is not a reply', rules.classify(t, ME, DOMAIN).detected === 'waiting');
}
{
  // last sent Monday 2 Nov 2026 09:00 UTC; Mon 9 Nov is 5 business days later, Fri 6 Nov is 4
  const s7 = rules.classify(toGmail({ id: T('b2'), historyId: '1', messages: [msg('n3', Date.UTC(2026, 10, 2, 9), { From: ME, To: 'x@vc.com' }, { labelIds: SENT })] }), ME, DOMAIN);
  check('follow-up due after 5 business days', rules.followUpDue(s7, 'waiting', 5, Date.UTC(2026, 10, 9, 12)) === true);
  check('not due after 4 business days over a weekend', rules.followUpDue(s7, 'waiting', 5, Date.UTC(2026, 10, 8, 12)) === false);
  check('no follow-up for a thread marked Passed', rules.followUpDue(s7, 'passed', 5, Date.UTC(2026, 10, 20)) === false);
  check('no follow-up when they wrote last', rules.followUpDue(sum[T('a1')], 'replied', 1, Date.UTC(2026, 11, 30)) === false);
}
check('auto status moves forward: label Replied, now waiting -> Replied', rules.effectiveStatus('replied', 'waiting', false) === 'replied');
check('a calendar meeting makes it Meeting', rules.effectiveStatus('waiting', 'waiting', true) === 'meeting');
check('Passed set by hand survives a new reply', rules.effectiveStatus('passed', 'replied', true) === 'passed');
check('a real reply replaces Bounced', rules.effectiveStatus('bounced', 'replied', false) === 'replied');

// ---------- sign-in ----------
check('/me without a session is 401', (await R.me.GET(req('/api/console/me'))).status === 401);
const login = await R.login.GET(req('/api/console/login'));
const loc = new URL(login.headers.get('location'));
check('login redirects to Google with hd, PKCE, offline access',
  loc.searchParams.get('hd') === DOMAIN && loc.searchParams.get('code_challenge_method') === 'S256' && loc.searchParams.get('access_type') === 'offline');
check('login asks for gmail.modify and not gmail.send', /gmail\.modify/.test(loc.searchParams.get('scope')) && !/gmail\.send/.test(loc.searchParams.get('scope')));
const stateCookie = cookieVal(login, 'bcs_console_oauth');
const state = loc.searchParams.get('state');

const bad = await R.callback.GET(req(`/api/console/callback?code=good-code&state=wrong`, { cookie: stateCookie }));
check('callback with a wrong state sets no session', !cookieVal(bad, 'bcs_console') && /error=/.test(bad.headers.get('location')));

g.state.claims = { ...g.state.claims, email: 'someone@gmail.com', hd: undefined };
const outsider = await R.callback.GET(req(`/api/console/callback?code=good-code&state=${state}`, { cookie: stateCookie }));
check('an account outside boscon.space is refused', !cookieVal(outsider, 'bcs_console'), outsider.headers.get('location'));
g.state.claims = { ...g.state.claims, email: 'mallory@boscon.space.evil.com', hd: 'boscon.space.evil.com' };
const lookalike = await R.callback.GET(req(`/api/console/callback?code=good-code&state=${state}`, { cookie: stateCookie }));
check('a look-alike domain is refused', !cookieVal(lookalike, 'bcs_console'));
g.state.claims = { ...g.state.claims, email: ME, hd: DOMAIN };

const cb = await R.callback.GET(req(`/api/console/callback?code=good-code&state=${state}`, { cookie: stateCookie }));
const session = cookieVal(cb, 'bcs_console');
check('callback sets an HttpOnly Secure session cookie', Boolean(session) && cb.headers.getSetCookie().some(c => c.startsWith('bcs_console=') && /HttpOnly/.test(c) && /Secure/.test(c)));
check('session cookie does not show the refresh token', session && !session.includes('rt-1'));
const me = await (await R.me.GET(req('/api/console/me', { cookie: session }))).json();
check('/me answers the signed-in address and no token', me.email === ME && !JSON.stringify(me).includes('at-'), JSON.stringify(me));
const tampered = session.slice(0, -4) + (session.endsWith('AAAA') ? 'BBBB' : 'AAAA');
check('a tampered cookie is refused', (await R.me.GET(req('/api/console/me', { cookie: tampered }))).status === 401);

// ---------- data routes ----------
const list = await (await R.threads.GET(req('/api/console/threads?since=2026-11-01', { cookie: session }))).json();
check('threads lists ids with historyIds', list.threads?.length === threads.length && list.threads.every(t => t.historyId));
check('POST without the X-Console header is refused', (await R.details.POST(req('/api/console/details', { cookie: session, method: 'POST', body: { ids: [T('a1')] }, xc: false }))).status === 400);
const det = await (await R.details.POST(req('/api/console/details', { cookie: session, method: 'POST', body: { ids: threads.map(t => t.id) } }))).json();
const byId = Object.fromEntries(det.threads.map(t => [t.id, t]));
check('details returns 6 outreach threads of 8', det.threads.filter(t => t.outreach).length === 6, String(det.threads.filter(t => t.outreach).length));
check('details found the reply and the bounce', byId[T('a1')].detected === 'replied' && byId[T('a3')].detected === 'bounced');
check('details made the Outreach labels', g.state.labels.some(l => l.name === 'Outreach/Replied') && g.state.labels.some(l => l.name === 'Outreach/Bounced'));

const meet = await (await R.meetings.GET(req('/api/console/meetings?since=2026-11-01', { cookie: session }))).json();
check('meetings keyed by the outside attendee only', meet.byEmail['priya@angel.co']?.length === 1 && !meet.byEmail[ME], JSON.stringify(meet));

const st = await R.status.POST(req('/api/console/status', { cookie: session, method: 'POST', body: { threadId: T('a7'), status: 'passed' } }));
const a7 = g.state.threads.find(t => t.id === T('a7')).messages[0].labelIds;
const lab = name => g.state.labels.find(l => l.name === name)?.id;
check('status sets Outreach/Passed', st.status === 200 && a7.includes(lab('Outreach/Passed')));
check('status keeps the user\'s own labels', a7.includes('Label_user1') && a7.includes('SENT'));
await R.status.POST(req('/api/console/status', { cookie: session, method: 'POST', body: { threadId: T('a7'), status: 'meeting' } }));
const a7b = g.state.threads.find(t => t.id === T('a7')).messages[0].labelIds;
check('changing status removes the old Outreach label', a7b.includes(lab('Outreach/Meeting')) && !a7b.includes(lab('Outreach/Passed')));
check('a bad status is refused', (await R.status.POST(req('/api/console/status', { cookie: session, method: 'POST', body: { threadId: T('a7'), status: 'archived' } }))).status === 400);

const n1 = await (await R.notes.POST(req('/api/console/notes', { cookie: session, method: 'POST',
  body: { note: { threadId: T('a1'), company: 'Fund VC', type: 'VC', notes: '=IMPORTRANGE("x")', followUp: '2026-12-10' } } }))).json();
await R.notes.POST(req('/api/console/notes', { cookie: session, method: 'POST', body: { note: { threadId: T('a1'), nextStep: 'Send deck' } } }));
const notes = await (await R.notes.GET(req('/api/console/notes', { cookie: session }))).json();
check('notes Sheet created once and found again by app property', g.state.files.length === 1 && /docs\.google\.com\/spreadsheets/.test(n1.sheetUrl));
check('second save updates the same row, keeps earlier fields', notes.notes.length === 1 && notes.notes[0].company === 'Fund VC' && notes.notes[0].nextStep === 'Send deck', JSON.stringify(notes.notes));
check('a formula is stored as text (RAW)', notes.notes[0].notes === '=IMPORTRANGE("x")');

// rate limit: the mock answers 429 twice, then serves the call
g.state.rateLimitNext = 2;
const t0 = Date.now();
const limited = await R.threads.GET(req('/api/console/threads?since=2026-11-01', { cookie: session }));
check('a rate-limited call is retried with backoff and succeeds', limited.status === 200 && Date.now() - t0 >= 2900, `${limited.status} after ${Date.now() - t0} ms`);

// token refresh: expire the access token Google knows about
g.state.tokens.clear();
const refreshed = await R.threads.GET(req('/api/console/threads?since=2026-11-01', { cookie: session }));
check('an expired access token is refreshed and the cookie re-set', refreshed.status === 200 && Boolean(cookieVal(refreshed, 'bcs_console')));

const viaEntry = await R.me.default.fetch(req('/api/console/me', { cookie: session }));
check('the default fetch entry (what Vercel calls) serves GET', viaEntry.status === 200);
check('the default fetch entry refuses a wrong method with 405', (await R.status.default.fetch(req('/api/console/status', { cookie: session }))).status === 405);
const out = await R.logout.POST(req('/api/console/logout', { method: 'POST' }));
check('sign out clears the cookie', out.headers.getSetCookie().some(c => /^bcs_console=;/.test(c) && /Max-Age=0/.test(c)));

g.close();
console.log(`\n${n - failed} of ${n} passed${BREAK ? ' (break mode: failures expected)' : ''}`);
process.exit(failed ? 1 : 0);
