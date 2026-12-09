// Outreach console, browser side. Runs inside the Apps Script web app and talks to the server only
// through google.script.run -> api(name, params) in Code.js.
//
// Sync: 'threads' lists thread ids with a change key (message count and last message time); only
// threads whose key changed since the last visit are re-read through 'details' (in batches), so a
// refresh costs a few calls. The cache is this browser's localStorage, per signed-in user.
// rules.js is placed before this file by the build (tools/build_apps_script.mjs).

const $ = id => document.getElementById(id);
// Written without two slashes in a row: Apps Script's HtmlService deletes everything after "//" on a
// line, even inside a string (tools/test_apps_script.mjs checks every page script survives that).
const GMAIL = 'https:\/\/mail.google.com';
const PAGE_BUILD = '/*BUILD*/';   // filled in by the build: a hash of this page, shown in error messages
const DAY = 86400000;
const BATCH = 20;
const S = { me: null, threads: new Map(), notes: new Map(), meetings: {}, filter: 'active', open: null, sheetUrl: null };

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const ago = ms => {
  const d = Math.floor((Date.now() - ms) / DAY);
  return d <= 0 ? 'today' : d === 1 ? '1 day ago' : d < 60 ? `${d} days ago` : new Date(ms).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
};
const isoDay = d => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);

// One server call. The server answers a JSON string; { error } becomes a rejected promise.
// A call that gets no answer is reported instead of waiting forever. Google gives each script run up
// to 6 minutes; 'me' is instant, so 45 s without an answer means the call never reached the script.
const WAIT_MS = { me: 45000 };
const NO_ANSWER = 'No answer from Google. This usually happens when the browser is signed in to more than one Google account: ' +
  'open this page in a private window signed in only to your @boscon.space account.';
function call(name, params) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`${NO_ANSWER} (call: ${name})`)), WAIT_MS[name] || 360000);
    google.script.run
      .withSuccessHandler(text => {
        clearTimeout(timer);
        let j;
        try { j = JSON.parse(text); } catch { return reject(new Error(`${name}: unreadable answer`)); }
        if (j && j.error) reject(new Error(j.error)); else resolve(j);
      })
      .withFailureHandler(e => { clearTimeout(timer); reject(new Error((e && e.message) || String(e))); })
      .api(name, params || null);
  });
}

// ---------- cache ----------
const cacheKey = () => `bcs-outreach:${S.me.email}`;
function loadCache() {
  try {
    const c = JSON.parse(localStorage.getItem(cacheKey()) || 'null');
    if (c && c.v === 2) { for (const t of c.threads) S.threads.set(t.id, t); return c.since; }
  } catch {}
  return null;
}
function saveCache() {
  try { localStorage.setItem(cacheKey(), JSON.stringify({ v: 2, since: $('since').value, threads: [...S.threads.values()] })); } catch {}
}

// ---------- sync ----------
function progress(done, total) {
  $('progress').hidden = !total || done >= total;
  $('progress-bar').style.width = total ? `${Math.round(100 * done / total)}%` : '0';
}

async function sync() {
  const since = $('since').value;
  $('refresh').disabled = true;
  try {
    status('Listing sent threads');
    const listed = [];
    let pageToken = '';
    do {
      const p = await call('threads', { since, pageToken: pageToken || null });
      listed.push(...p.threads);
      pageToken = p.nextPageToken || '';
      status(`Listing sent threads: ${listed.length}`);
    } while (pageToken);

    const keep = new Set(listed.map(t => t.id));
    for (const id of [...S.threads.keys()]) if (!keep.has(id)) S.threads.delete(id);
    const stale = listed.filter(t => S.threads.get(t.id)?.historyId !== t.historyId).map(t => t.id);

    const [notes, meetings] = await Promise.all([call('notes', {}), call('meetings', { since })]);
    S.notes = new Map(notes.notes.map(n => [n.threadId, n]));
    S.sheetUrl = notes.sheetUrl;
    S.meetings = meetings.byEmail || {};
    $('sheet-link').href = S.sheetUrl; $('sheet-link').hidden = false;

    for (let i = 0; i < stale.length; i += BATCH) {
      progress(i, stale.length);
      status(`Reading ${stale.length} changed threads: ${i} done`);
      const d = await call('details', { ids: stale.slice(i, i + BATCH) });
      for (const t of d.threads) S.threads.set(t.id, t);
      render();
    }
    progress(0, 0);
    await persistAutoStatuses();
    saveCache();
    const n = [...S.threads.values()].filter(t => t.outreach).length;
    status(`${n} outreach threads since ${new Date(since).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })}. ${stale.length} re-read, ${listed.length - stale.length} unchanged. Updated ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}.`);
  } catch (e) {
    status(`Refresh failed: ${e.message}`, true);
  } finally {
    $('refresh').disabled = false; progress(0, 0); render();
  }
}

// Writes the Outreach/* label when the detected status moved on (for example a reply arrived),
// so Gmail shows the same status as the console.
async function persistAutoStatuses() {
  const todo = [...S.threads.values()].filter(t => t.outreach && statusOf(t) !== t.labelStatus);
  for (const t of todo) {
    try { await call('status', { threadId: t.id, status: statusOf(t) }); t.labelStatus = statusOf(t); }
    catch (e) { status(`Could not update the Gmail label for one thread: ${e.message}`, true); }
  }
}

const meetingsFor = t => (t.contacts || []).flatMap(c => S.meetings[c.email.toLowerCase()] || []);
const statusOf = t => effectiveStatus(t.labelStatus, t.detected, meetingsFor(t).length > 0);

// Why a thread needs attention now, or ''. A follow-up date you set wins; without one, a thread where
// you wrote last and nobody answered becomes due after the chosen number of business days.
function dueReason(t) {
  const s = statusOf(t);
  if (['passed', 'closed', 'ignored', 'bounced'].includes(s)) return '';
  const n = S.notes.get(t.id) || {};
  const today = isoDay(new Date());
  if (n.followUp) return n.followUp < today ? `Follow-up overdue since ${n.followUp}` : n.followUp === today ? 'Follow-up today' : '';
  const days = Number($('nudge').value);
  return followUpDue(t, s, days) ? `No answer for ${days}+ business days` : '';
}

// ---------- render ----------
function status(text, bad) { $('status-line').textContent = text; $('status-line').style.color = bad ? 'var(--s-bounced)' : ''; }

function view() {
  const q = $('q').value.trim().toLowerCase();
  const type = $('type-filter').value;
  let rows = [...S.threads.values()].filter(t => t.outreach).map(t => ({ t, s: statusOf(t), n: S.notes.get(t.id) || {} }));
  const counts = Object.fromEntries(STATUS_ORDER.map(k => [k, 0]));
  for (const r of rows) counts[r.s]++;
  rows = rows.filter(r => S.filter === 'all' ? true : S.filter === 'active' ? r.s !== 'ignored' : r.s === S.filter);
  if (type) rows = rows.filter(r => r.n.type === type);
  if (q) rows = rows.filter(({ t, n }) => [t.subject, n.contact, n.company, ...(t.contacts || []).flatMap(c => [c.name, c.email])].join(' ').toLowerCase().includes(q));
  const sort = $('sort').value;
  rows.sort((a, b) => sort === 'sent' ? b.t.firstSentAt - a.t.firstSentAt
    : sort === 'waiting' ? (a.s === 'waiting' ? 0 : 1) - (b.s === 'waiting' ? 0 : 1) || a.t.lastMessageAt - b.t.lastMessageAt
    : b.t.lastMessageAt - a.t.lastMessageAt);
  return { rows, counts };
}

function render() {
  const { rows, counts } = view();
  const total = Object.entries(counts).filter(([k]) => k !== 'ignored').reduce((a, [, v]) => a + v, 0);
  $('summary').innerHTML = [['active', 'All active', total], ...STATUS_ORDER.map(k => [k, STATUS_NAMES[k], counts[k]])]
    .map(([k, name, v]) => `<button class="stat" type="button" data-f="${k}" data-s="${k === 'active' ? 'all' : k}" aria-pressed="${S.filter === k}"><b>${v}</b><span><i class="dot"></i>${name}</span></button>`).join('');

  const today = isoDay(new Date());
  const due = [...S.threads.values()].filter(t => t.outreach).map(t => ({ t, n: S.notes.get(t.id) || {}, why: dueReason(t) }))
    .filter(x => x.why).sort((a, b) => (a.n.followUp || '9').localeCompare(b.n.followUp || '9') || a.t.lastMessageAt - b.t.lastMessageAt);
  $('due').hidden = !due.length;
  $('due-list').innerHTML = due.map(({ t, n, why }) => `<button class="due-item" type="button" data-id="${t.id}"><b>${esc(n.contact || t.contacts?.[0]?.name || t.contacts?.[0]?.email)}</b><span class="fine">${esc(n.nextStep || t.subject)}</span><span class="fine late">${esc(why)}</span></button>`).join('');

  $('rows').innerHTML = rows.map(({ t, s, n }) => {
    const c = t.contacts?.[0] || {};
    const more = (t.contacts?.length || 0) > 1 ? ` +${t.contacts.length - 1}` : '';
    const why = dueReason(t);
    const late = Boolean(why);
    return `<tr data-id="${t.id}" class="${S.open === t.id || S.cursor === t.id ? 'on' : ''}">
      <td><div class="c-name">${esc(n.contact || c.name || c.email)}${more}</div><div class="c-sub">${esc(n.company ? `${n.company}${n.type ? ' · ' + n.type : ''}` : c.email)}</div></td>
      <td class="subj"><div>${esc(t.subject || '(no subject)')}</div><div class="c-sub">${esc(t.lastSnippet)}</div></td>
      <td><span class="chip" data-s="${s}"><i class="dot"></i>${STATUS_NAMES[s]}</span>${t.awaitingUs && !['passed', 'closed', 'ignored', 'meeting'].includes(s) ? '<div class="c-sub late">Your turn to reply</div>' : ''}</td>
      <td class="num"><div>${ago(t.lastMessageAt)}</div><div class="c-sub">${t.messageCount} msg${t.messageCount === 1 ? '' : 's'}</div></td>
      <td><div>${esc(n.nextStep || '')}</div>${n.followUp ? `<div class="c-sub ${late ? 'late' : ''}">Follow up ${esc(n.followUp)}</div>` : late ? `<div class="c-sub late">${esc(why)}</div>` : ''}</td></tr>`;
  }).join('');
  $('empty').hidden = rows.length > 0;
  $('empty').textContent = S.threads.size ? 'Nothing matches these filters.' : 'No outreach threads yet. Pick an earlier "Since" date or press Refresh.';
  if (S.open) fillDrawer(S.open, false);
}

// ---------- drawer ----------
function fillDrawer(id, resetForm = true) {
  const t = S.threads.get(id);
  if (!t) return;
  const s = statusOf(t);
  const n = S.notes.get(id) || {};
  $('d-subject').textContent = t.subject || '(no subject)';
  $('d-to').textContent = (t.contacts || []).map(c => c.name && c.name !== c.email ? `${c.name} <${c.email}>` : c.email).join(', ');
  $('d-gmail').href = `${GMAIL}/mail/u/?authuser=${encodeURIComponent(S.me.email)}#all/${t.id}`;
  $('d-status').innerHTML = STATUS_ORDER.map(k => `<button type="button" class="chip" data-s="${k}" data-set="${k}" aria-pressed="${k === s}"><i class="dot"></i>${STATUS_NAMES[k]}</button>`).join('');
  const m = meetingsFor(t);
  $('d-auto').textContent = [
    `Detected from the thread: ${STATUS_NAMES[t.detected]}${t.detectReason ? ` (${t.detectReason})` : ''}.`,
    m.length ? `Calendar: ${m.map(e => `${e.summary || 'event'} on ${new Date(e.start).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}`).join('; ')}.` : '',
    'Replied, Meeting and Bounced update by themselves; Passed, Closed and Ignored stay until you change them.',
  ].filter(Boolean).join(' ');
  if (resetForm) {
    const c = t.contacts?.[0] || {};
    $('n-contact').value = n.contact || (c.name !== c.email ? c.name || '' : '');
    $('n-company').value = n.company || '';
    $('n-type').value = n.type || '';
    $('n-follow').value = n.followUp || '';
    $('n-next').value = n.nextStep || '';
    $('n-notes').value = n.notes || '';
    $('n-saved').textContent = n.updated ? `Saved ${new Date(n.updated).toLocaleString()}` : '';
  }
  $('d-msgs').innerHTML = (t.messages || []).map(msg => `<li class="${msg.ours ? 'ours' : ''}">
    <div class="m-head"><span class="m-from">${esc(msg.ours ? 'You' : msg.from)}</span><span>${new Date(msg.at).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}</span></div>
    ${msg.flag ? `<div class="flag" data-s="${msg.flag === 'bounce' ? 'bounced' : 'waiting'}">${msg.flag === 'bounce' ? 'Delivery failure' : 'Automatic reply'}</div>` : ''}
    <div class="m-snip">${esc(msg.snippet)}</div></li>`).join('');
  $('drawer').hidden = false;
}
function openThread(id) { S.open = id; S.cursor = id; fillDrawer(id); render(); $('d-close').focus(); }
function closeDrawer() { const id = S.open; S.open = null; $('drawer').hidden = true; render(); document.querySelector(`tr[data-id="${id}"]`)?.focus?.(); }

// ---------- events ----------
function bind() {
  $('summary').addEventListener('click', e => { const b = e.target.closest('[data-f]'); if (b) { S.filter = b.dataset.f; render(); } });
  $('rows').addEventListener('click', e => { const tr = e.target.closest('tr[data-id]'); if (tr) openThread(tr.dataset.id); });
  $('due-list').addEventListener('click', e => { const b = e.target.closest('[data-id]'); if (b) openThread(b.dataset.id); });
  for (const id of ['q', 'type-filter', 'sort']) $(id).addEventListener('input', render);
  $('nudge').addEventListener('input', () => { try { localStorage.setItem('bcs-outreach:nudge', $('nudge').value); } catch {} render(); });
  $('refresh').addEventListener('click', sync);
  $('since').addEventListener('change', sync);
  $('d-close').addEventListener('click', closeDrawer);
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') { if (!$('drawer').hidden) closeDrawer(); else document.activeElement?.blur?.(); return; }
    if (['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName) || e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.key === '/') { e.preventDefault(); $('q').focus(); }
    if (e.key === 'r') sync();
    if (e.key === 'j' || e.key === 'k') {
      const ids = [...document.querySelectorAll('#rows tr[data-id]')].map(tr => tr.dataset.id);
      if (!ids.length) return;
      const i = ids.indexOf(S.cursor);
      S.cursor = ids[Math.max(0, Math.min(ids.length - 1, i < 0 ? 0 : i + (e.key === 'j' ? 1 : -1)))];
      if (!$('drawer').hidden) openThread(S.cursor); else { render(); document.querySelector(`tr[data-id="${S.cursor}"]`)?.scrollIntoView({ block: 'nearest' }); }
    }
    if (e.key === 'Enter' && S.cursor && $('drawer').hidden) openThread(S.cursor);
  });
  $('d-status').addEventListener('click', async e => {
    const b = e.target.closest('[data-set]');
    if (!b || !S.open) return;
    const t = S.threads.get(S.open);
    const prev = t.labelStatus;
    t.labelStatus = b.dataset.set; t.manual = true; render();
    try { await call('status', { threadId: t.id, status: b.dataset.set }); saveCache(); }
    catch (err) { t.labelStatus = prev; render(); status(`Could not set status: ${err.message}`, true); }
  });
  $('d-notes').addEventListener('submit', async e => {
    e.preventDefault();
    const t = S.threads.get(S.open);
    $('n-saved').textContent = 'Saving';
    try {
      const r = await call('notes', { note: { threadId: t.id, email: t.contacts?.[0]?.email || '', contact: $('n-contact').value.trim(),
        company: $('n-company').value.trim(), type: $('n-type').value, followUp: $('n-follow').value, nextStep: $('n-next').value.trim(), notes: $('n-notes').value } });
      S.notes.set(t.id, r.note);
      $('n-saved').textContent = 'Saved to your notes Sheet';
      render();
    } catch (err) { $('n-saved').textContent = `Not saved: ${err.message}`; }
  });
}

function fail(message) {
  $('boot').hidden = false;
  $('boot').textContent = `${message} (page ${PAGE_BUILD})`;
}

async function start() {
  try { S.me = await call('me'); }
  catch (e) { return fail(e.message); }
  $('who').textContent = S.me.email;
  $('boot').hidden = true; $('app').hidden = false;
  const since = loadCache();
  $('since').value = since || isoDay(new Date(Date.now() - 90 * DAY));
  try { const v = localStorage.getItem('bcs-outreach:nudge'); if (v) $('nudge').value = v; } catch {}
  bind();
  render();
  sync();
}
start();
