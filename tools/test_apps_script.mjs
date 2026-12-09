// Tests for the outreach console's Apps Script build: the rules, and every api() call in the built
// dist/Code.js, run in a Node vm against the fake services in apps-script/outreach/demo-fakes.js.
// This checks the console's own logic. It cannot check Google's real services; see the README.
//
//   node website/tools/test_apps_script.mjs           # all must PASS
//   node website/tools/test_apps_script.mjs --break   # domain check, auto-reply filter and formula guard off: must FAIL
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from './build_apps_script.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', 'apps-script', 'outreach');
const BREAK = process.argv.includes('--break');
let { server, page } = build();
const patch = (from, to) => { if (!server.includes(from)) throw new Error(`break target not found: ${from}`); server = server.replace(from, to); };
if (BREAK) {
  patch("if (!email.endsWith('@' + DOMAIN)) throw", 'if (false) throw');
  patch('function isAutoReply(msg) {', 'function isAutoReply(msg) { return false;');
  patch("return /^[=+\\-@]/.test(s) ? `'${s}` : s;", 'return s;');
  if (!page.includes('const timer = setTimeout(')) throw new Error('break target not found: page timer');
  page = page.replace('const timer = setTimeout(', 'const timer = 0 && setTimeout(');
}
const fakesSrc = readFileSync(join(ROOT, 'demo-fakes.js'), 'utf8');

const ME = 'aditya@boscon.space';
const D = 86400000, now = Date.now();
const T = s => `18c00000000000${s}`;
const m = (daysAgo, from, extra = {}) => ({ id: `${from}-${daysAgo}-${Math.random()}`, at: now - daysAgo * D, from, to: from === ME ? 'x' : ME, subject: 'Boscon', ...extra });
const data = () => ({
  me: ME, userLabels: ['Investors'], aliases: ['founders@boscon.space'],
  threads: [
    { id: T('a1'), labels: ['Investors'], messages: [m(10, `Aditya <${ME}>`, { to: '"Lee, Ann" <ann@fund.example>' }), m(8, 'Ann Lee <ann@fund.example>', { body: 'Happy to talk & see the deck' })] },
    { id: T('a2'), messages: [m(9, ME, { to: 'raj@vc.example' }), m(9, 'raj@vc.example', { subject: 'Automatic reply: Boscon', headers: { 'Auto-Submitted': 'auto-replied' } })] },
    { id: T('a3'), messages: [m(7, ME, { to: 'nobody@gone.example' }), m(7, 'Mail Delivery Subsystem <mailer-daemon@googlemail.com>', { subject: 'Delivery Status Notification (Failure)', headers: { 'X-Failed-Recipients': 'nobody@gone.example' } })] },
    { id: T('a4'), messages: [m(6, ME, { to: 'slow@mx.example' }), m(6, 'mailer-daemon@googlemail.com', { subject: 'Delivery Status Notification (Delay)' })] },
    { id: T('a5'), messages: [m(6, 'pitch@startup.example'), m(5, ME, { to: 'pitch@startup.example' })] },
    { id: T('a6'), messages: [m(5, ME, { to: 'team@boscon.space' })] },
    { id: T('a7'), messages: [m(4, 'Founders <founders@boscon.space>', { to: 'Priya <priya@angel.example>', cc: 'cofounder@boscon.space' })] },
    { id: T('a8'), messages: [m(3, ME, { to: 'hello@bigfund.example' }), m(3, 'hello@bigfund.example', { headers: { 'List-Unsubscribe': '<mailto:u@bigfund.example>' } })] },
    { id: T('a9'), messages: [m(2, ME, { to: 'gh@x.example' }), m(2, 'GitHub <noreply@github.com>')] },
    { id: T('aa'), messages: [m(400, ME, { to: 'old@fund.example' })] },          // before the start date
    { id: T('ab'), messages: [m(1, ME, { to: 'draft@fund.example', flags: undefined, draft: true })] },
  ],
  events: [
    { title: 'Boscon x Priya', start: now + 2 * D, creators: [ME], guests: [{ email: 'priya@angel.example', status: 'YES' }, { email: ME, status: 'OWNER' }] },
    { title: 'Declined', start: now + 3 * D, creators: [ME], guests: [{ email: 'raj@vc.example', status: 'NO' }] },
  ],
});

function load(d) {
  const ctx = vm.createContext({ console: { error() {}, log() {} } });
  vm.runInContext(fakesSrc, ctx);
  ctx.__d = d;
  vm.runInContext('var F = makeFakes(__d); var GmailApp = F.GmailApp, CalendarApp = F.CalendarApp, SpreadsheetApp = F.SpreadsheetApp, PropertiesService = F.PropertiesService, Session = F.Session, LockService = F.LockService, HtmlService = F.HtmlService;', ctx);
  vm.runInContext(server, ctx);
  return { call: (name, params) => JSON.parse(ctx.api(name, params)), ctx, F: ctx.F };
}

let failed = 0, n = 0;
const check = (name, ok, detail = '') => { n++; if (!ok) failed++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok || !detail ? '' : `  (${detail})`}`); };
const iso = ms => new Date(ms).toISOString().slice(0, 10);
const since = iso(now - 90 * D);

// ---------- build output ----------
const manifest = JSON.parse(readFileSync(join(ROOT, 'dist', 'appsscript.json'), 'utf8'));
check('web app runs as the user accessing it', manifest.webapp?.executeAs === 'USER_ACCESSING');
check('web app is open to the domain only', manifest.webapp?.access === 'DOMAIN');
check('no send scope beyond what GmailApp needs; no Drive-wide scope', !manifest.oauthScopes.some(s => /gmail\.send|auth\/drive$/.test(s)));
check('page has no unfilled placeholders', !/\/\*CONSOLE_(CSS|JS)\*\//.test(page));
check('page script has no module syntax', !/^\s*(import|export)\s/m.test(page));
try { new vm.Script(page.slice(page.lastIndexOf('<script>') + 8, page.lastIndexOf('</script>'))); check('page script parses', true); }
catch (e) { check('page script parses', false, e.message); }
// Apps Script's HtmlService deleted everything after a "//" on a line, even inside a string: the Gmail
// link https://mail.google.com broke the whole page on 2026-12-09 ("Unexpected identifier 'type'").
// Every page script must still parse after that deletion.
for (const [i, body] of [...page.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]).entries()) {
  const stripped = body.replace(/\/\/.*$/gm, '');
  try { new vm.Script(stripped); check(`page script ${i + 1} survives Apps Script's // stripping`, true); }
  catch (e) { check(`page script ${i + 1} survives Apps Script's // stripping`, false, e.message); }
}

// ---------- the page when Google never answers ----------
{
  const scripts = [...page.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]);
  check('page has a separate error catcher before the main script', scripts.length === 2 && /addEventListener\('error'/.test(scripts[0]));
  const els = {};
  const el = id => (els[id] ||= { id, hidden: id !== 'boot', textContent: '', value: '', style: {}, addEventListener() {}, focus() {}, innerHTML: '' });
  const ctx = vm.createContext({
    document: { getElementById: el, addEventListener() {}, querySelectorAll: () => [], querySelector: () => null },
    window: { addEventListener() {} }, localStorage: { getItem: () => null, setItem() {} },
    setTimeout: (f) => { queueMicrotask(f); return 1; }, clearTimeout() {}, console,
    google: { script: { run: { withSuccessHandler() { return this; }, withFailureHandler() { return this; }, api() { /* never answers */ } } } },
  });
  vm.runInContext(scripts[1], ctx);
  await new Promise(r => setTimeout(r, 50));
  check('a call Google never answers ends in a message, not "Loading"', /No answer from Google/.test(els['boot-text']?.textContent || ''), els['boot-text']?.textContent);
}

// ---------- pure rules (from the built server file) ----------
{
  const R = load(data()).ctx;
  check('automatic status moves forward only', R.effectiveStatus('replied', 'waiting', false) === 'replied');
  check('a calendar meeting makes it Meeting', R.effectiveStatus('waiting', 'waiting', true) === 'meeting');
  check('Passed set by hand survives a new reply', R.effectiveStatus('passed', 'replied', true) === 'passed');
  check('a real reply replaces Bounced', R.effectiveStatus('bounced', 'replied', false) === 'replied');
  // last sent Monday 2 Nov 2026 09:00 UTC; Mon 9 Nov is 5 business days later, Sun 8 Nov is 4
  const s = { awaitingUs: false, messages: [{ ours: true, at: Date.UTC(2026, 10, 2, 9) }] };
  check('follow-up due after 5 business days', R.followUpDue(s, 'waiting', 5, Date.UTC(2026, 10, 9, 12)) === true);
  check('not due after 4 business days over a weekend', R.followUpDue(s, 'waiting', 5, Date.UTC(2026, 10, 8, 12)) === false);
  check('no follow-up for a thread marked Passed', R.followUpDue(s, 'passed', 5, Date.UTC(2026, 10, 20)) === false);
  check('no follow-up when they wrote last', R.followUpDue({ ...s, awaitingUs: true }, 'replied', 1, Date.UTC(2026, 11, 30)) === false);
}

// ---------- server ----------
const A = load(data());
const me = A.call('me');
check('me answers the signed-in address', me.email === ME, JSON.stringify(me));
const outsider = load({ ...data(), activeUser: 'someone@gmail.com' });
check('an account outside boscon.space is refused', Boolean(outsider.call('me').error) && Boolean(outsider.call('threads', { since }).error));
const lookalike = load({ ...data(), activeUser: 'x@boscon.space.evil.example' });
check('a look-alike domain is refused', Boolean(lookalike.call('me').error));

const list = A.call('threads', { since });
const listedIds = new Set(list.threads.map(t => t.id));
check('threads lists sent threads since the date, not older ones', listedIds.has(T('a1')) && !listedIds.has(T('aa')), [...listedIds].join(','));
check('threads carry a change key', list.threads.every(t => /^\d+:\d+$/.test(t.historyId)));
check('a bad date is refused', Boolean(A.call('threads', { since: '1 Dec' }).error));

const ids = [T('a1'), T('a2'), T('a3'), T('a4'), T('a5'), T('a6'), T('a7'), T('a8'), T('a9')];
const det = A.call('details', { ids });
const by = Object.fromEntries((det.threads || []).map(t => [t.id, t]));
check('details answered every id', ids.every(i => by[i]), det.error || '');
check('reply from an outside person is Replied, your turn', by[T('a1')]?.detected === 'replied' && by[T('a1')]?.awaitingUs === true);
check('contact name keeps its comma', by[T('a1')]?.contacts?.[0]?.name === 'Lee, Ann', JSON.stringify(by[T('a1')]?.contacts));
check('snippet text survives escaping', by[T('a1')]?.lastSnippet === 'Happy to talk & see the deck', by[T('a1')]?.lastSnippet);
check('out-of-office answer is not a reply', by[T('a2')]?.detected === 'waiting', by[T('a2')]?.detected);
check('delivery failure is Bounced', by[T('a3')]?.detected === 'bounced' && /nobody@gone/.test(by[T('a3')]?.detectReason), by[T('a3')]?.detectReason);
check('delivery delay is not a bounce', by[T('a4')]?.detected === 'waiting', by[T('a4')]?.detected);
check('thread someone else started is not outreach', by[T('a5')]?.outreach === false);
check('internal-only thread is not outreach', by[T('a6')]?.outreach === false);
check('mail sent from an alias counts as yours', by[T('a7')]?.outreach === true && by[T('a7')]?.contacts?.length === 1, JSON.stringify(by[T('a7')]?.contacts));
check('list mail from them is not a reply', by[T('a8')]?.detected === 'waiting', by[T('a8')]?.detected);
check('a noreply@ sender is not a reply', by[T('a9')]?.detected === 'waiting', by[T('a9')]?.detected);
check('more than 25 ids in one call is refused', Boolean(A.call('details', { ids: Array(26).fill(T('a1')) }).error));

const meet = A.call('meetings', { since });
check('meetings keyed by outside guests only', meet.byEmail?.['priya@angel.example']?.length === 1 && !meet.byEmail?.[ME], JSON.stringify(meet));
check('a guest who declined is not a meeting', !meet.byEmail?.['raj@vc.example']);

const labelsOn = id => [...A.F.data.threads.find(t => t.id === id).labels];
const st = A.call('status', { threadId: T('a1'), status: 'passed' });
check('status sets Outreach/Passed', !st.error && labelsOn(T('a1')).includes('Outreach/Passed'), st.error || labelsOn(T('a1')).join(','));
check('status keeps the user\'s own labels', labelsOn(T('a1')).includes('Investors'));
A.call('status', { threadId: T('a1'), status: 'meeting' });
check('changing status removes the old Outreach label', labelsOn(T('a1')).includes('Outreach/Meeting') && !labelsOn(T('a1')).includes('Outreach/Passed'), labelsOn(T('a1')).join(','));
check('the Outreach parent label exists', A.F.labels.has('Outreach'));
check('a bad status is refused', Boolean(A.call('status', { threadId: T('a1'), status: 'archived' }).error));
check('details reports the label status', A.call('details', { ids: [T('a1')] }).threads[0].labelStatus === 'meeting');

const n1 = A.call('notes', { note: { threadId: T('a1'), company: 'Fund', type: 'VC', notes: '=IMPORTRANGE("x","y")', followUp: '2026-12-10' } });
A.call('notes', { note: { threadId: T('a1'), nextStep: 'Send deck' } });
const notes = A.call('notes', {});
check('notes Sheet made once and kept in user properties', A.F.files.size === 1 && /docs\.google\.com\/spreadsheets/.test(n1.sheetUrl || ''), n1.error || '');
check('second save updates the same row and keeps earlier fields', notes.notes?.length === 1 && notes.notes[0].company === 'Fund' && notes.notes[0].nextStep === 'Send deck', JSON.stringify(notes.notes));
check('a formula typed in a note is stored as text, not run', notes.notes?.[0]?.notes === '=IMPORTRANGE("x","y")', notes.notes?.[0]?.notes);
A.F.files.clear();
const remade = A.call('notes', {});
check('a deleted notes Sheet is made again', !remade.error && A.F.files.size === 1, remade.error || '');
check('unknown call is refused', Boolean(A.call('drop', {}).error));

console.log(`\n${n - failed} of ${n} passed${BREAK ? ' (break mode: failures expected)' : ''}`);
process.exit(failed ? 1 : 0);
