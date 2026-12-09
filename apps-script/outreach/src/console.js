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
const S = { me: null, threads: new Map(), notes: new Map(), meetings: {}, filter: 'active', open: null, sheetUrl: null,
  loadedSince: null, sort: { key: 'activity', dir: -1 } };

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
  try { localStorage.setItem(cacheKey(), JSON.stringify({ v: 2, since: S.loadedSince, threads: [...S.threads.values()] })); } catch {}
}

// ---------- period ----------
// The period picks which threads count: those whose first email went out in the last N days. The sync
// loads twice that span (up to 90-day periods) so each number can be compared with the period before.
const periodDays = () => Number($('period').value) || 90;
const sinceFor = days => isoDay(new Date(Date.now() - (days <= 90 ? 2 * days : days) * DAY));
const fmtDay = ms => new Date(ms).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });

// ---------- sync ----------
function progress(done, total) {
  $('progress').hidden = !total || done >= total;
  $('progress-bar').style.width = total ? `${Math.round(100 * done / total)}%` : '0';
}

async function sync() {
  const since = sinceFor(periodDays());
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
    S.loadedSince = since;
    await persistAutoStatuses();
    saveCache();
    status(`Read Gmail from ${fmtDay(new Date(since).getTime())}: ${stale.length} threads re-read, ${listed.length - stale.length} unchanged. Updated ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}.`);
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
  if (n.followUp) return n.followUp < today ? `Overdue since ${n.followUp}` : n.followUp === today ? 'Due today' : '';
  const days = Number($('nudge').value);
  return followUpDue(t, s, days) ? `No answer for ${days}+ business days` : '';
}

// ---------- the outreach flow ----------
// Each thread follows one path: Sent, then Bounced or Delivered; a delivered thread is Replied (a
// person answered, or a meeting exists) or No reply; then where it stands now.
const FLOW = {
  sent:      { col: 0, label: 'Sent',          c: 'var(--accent-deep)' },
  delivered: { col: 1, label: 'Delivered',     c: 'var(--accent)' },
  bounced:   { col: 1, label: 'Bounced',       c: 'var(--s-bounced)' },
  replied:   { col: 2, label: 'Replied',       c: 'var(--s-replied)' },
  noreply:   { col: 2, label: 'No reply yet',  c: 'var(--s-waiting)' },
  talking:   { col: 3, label: 'In conversation', c: 'var(--s-replied)' },
  meeting:   { col: 3, label: 'Meeting',       c: 'var(--s-meeting)' },
  closed:    { col: 3, label: 'Closed',        c: 'var(--s-closed)' },
  passed:    { col: 3, label: 'Passed',        c: 'var(--s-passed)' },
};
function pathOf(t) {
  const s = statusOf(t);
  const engaged = t.detected === 'replied' || meetingsFor(t).length > 0 || s === 'replied' || s === 'meeting';
  if (!engaged && (t.detected === 'bounced' || s === 'bounced')) return ['sent', 'bounced'];
  if (!engaged) return ['sent', 'delivered', 'noreply', ...(s === 'passed' || s === 'closed' ? [s] : [])];
  return ['sent', 'delivered', 'replied', s === 'meeting' || s === 'passed' || s === 'closed' ? s : 'talking'];
}

// ---------- what is shown ----------
function inWindow(t, days, back = 0) {
  const end = Date.now() - back * days * DAY, start = end - days * DAY;
  return t.firstSentAt >= start && t.firstSentAt < end;
}
const periodThreads = (back = 0) => [...S.threads.values()].filter(t => t.outreach && inWindow(t, periodDays(), back));
const tracked = list => list.filter(t => statusOf(t) !== 'ignored');

function metrics(list) {
  const m = { sent: list.length, bounced: 0, delivered: 0, replied: 0, meetings: 0 };
  for (const t of list) {
    const p = pathOf(t);
    if (p[1] === 'bounced') m.bounced++; else m.delivered++;
    if (p[2] === 'replied') m.replied++;
    if (statusOf(t) === 'meeting' || meetingsFor(t).length) m.meetings++;
  }
  return m;
}
const pct = (a, b) => (b ? Math.round(1000 * a / b) / 10 : 0);

function matchesFilter(t, f) {
  const s = statusOf(t);
  if (f === 'active') return s !== 'ignored';
  if (f === 'due') return Boolean(dueReason(t));
  if (f.startsWith('flow:')) return s !== 'ignored' && pathOf(t).includes(f.slice(5));
  return s === f;
}
const filterName = f => f === 'active' ? 'All threads' : f === 'due' ? 'Follow up now'
  : f.startsWith('flow:') ? `${FLOW[f.slice(5)].label} (from the flow)` : STATUS_NAMES[f];

// ---------- render ----------
function status(text, bad) { $('status-line').textContent = text; $('status-line').style.color = bad ? 'var(--s-bounced)' : ''; }

function render() {
  const days = periodDays();
  const all = periodThreads();
  const live = tracked(all);
  $('range').textContent = `${fmtDay(Date.now() - days * DAY)} to ${fmtDay(Date.now())}`;

  // sidebar
  const counts = Object.fromEntries(STATUS_ORDER.map(k => [k, 0]));
  for (const t of all) counts[statusOf(t)]++;
  const dueCount = live.filter(t => dueReason(t)).length;
  const navItem = (f, name, n) => `<button class="nav-item" type="button" data-f="${f}" data-s="${f}" aria-pressed="${S.filter === f}"><i class="dot"></i>${name}<b>${n}</b></button>`;
  $('nav').innerHTML = navItem('active', 'All threads', live.length) + navItem('due', 'Follow up now', dueCount) + '<div class="nav-sep"></div>'
    + STATUS_ORDER.map(k => navItem(k, STATUS_NAMES[k], counts[k])).join('');

  renderKpis(live, days);
  renderFlow(live);
  renderDue(live);
  renderTable(all);
  if (S.open) fillDrawer(S.open, false);
}

const ICONS = {
  sent: '<path d="M22 2 11 13M22 2l-7 20-4-9-9-4 20-7z"/>',
  reply: '<path d="M9 14 4 9l5-5M4 9h10a6 6 0 0 1 6 6v5"/>',
  meet: '<path d="M8 2v4M16 2v4M3 10h18M5 4h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z"/>',
  bounce: '<path d="M12 8v5M12 16.5v.01M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z"/>',
};
const icon = k => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[k]}</svg>`;

function renderKpis(live, days) {
  const cur = metrics(live);
  // The previous period counts only when Gmail was read back that far.
  const prevOk = S.loadedSince && new Date(S.loadedSince).getTime() <= Date.now() - 2 * days * DAY + DAY;
  const prev = prevOk ? metrics(tracked(periodThreads(1))) : null;
  const vs = `vs previous ${days} days`;
  const delta = (now, before, unit, upIsGood, base) => {
    if (!prev) return `<span class="delta">Earlier period not loaded</span>`;
    // No outreach (or nothing delivered) before means there is nothing to compare with, not a jump from zero.
    if (!base) return `<span class="delta">None in the previous ${days} days</span>`;
    const d = Math.round((now - before) * 10) / 10;
    const cls = d === 0 ? '' : (d > 0) === upIsGood ? 'good' : 'bad';
    return `<span class="delta ${cls}"><b>${d > 0 ? '+' : ''}${d}${unit}</b> ${vs}</span>`;
  };
  const card = (k, s, label, value, basis, d) => `<article class="card kpi" data-s="${s}">
    <div class="kpi-top"><span class="kpi-icon">${icon(k)}</span>${label}</div>
    <div class="kpi-value">${value}</div><div class="kpi-basis">${basis}</div>${d}</article>`;
  $('kpis').innerHTML = [
    card('sent', 'active', 'Outreach sent', cur.sent, 'threads you started', delta(cur.sent, prev?.sent, '', true, prev?.sent)),
    card('reply', 'replied', 'Reply rate', `${pct(cur.replied, cur.delivered)}%`, `${cur.replied} of ${cur.delivered} delivered`,
      delta(pct(cur.replied, cur.delivered), prev && pct(prev.replied, prev.delivered), ' pts', true, prev?.delivered)),
    card('meet', 'meeting', 'Meetings', cur.meetings, `${pct(cur.meetings, cur.delivered)}% of delivered`, delta(cur.meetings, prev?.meetings, '', true, prev?.delivered)),
    card('bounce', 'bounced', 'Bounce rate', `${pct(cur.bounced, cur.sent)}%`, `${cur.bounced} of ${cur.sent} sent`,
      delta(pct(cur.bounced, cur.sent), prev && pct(prev.bounced, prev.sent), ' pts', false, prev?.sent)),
  ].join('');
}

// Sankey: one column per stage, node height proportional to threads, one band per path step.
function renderFlow(live) {
  const box = $('flow');
  if (!live.length) { box.innerHTML = `<p class="flow-empty">No outreach in this period yet. Pick a longer period or press Refresh.</p>`; return; }
  const value = {}, links = {};
  for (const t of live) {
    const p = pathOf(t);
    for (let i = 1; i < p.length; i++) { const key = `${p[i - 1]}>${p[i]}`; links[key] = (links[key] || 0) + 1; }
  }
  value.sent = live.length;
  for (const [key, n] of Object.entries(links)) { const to = key.split('>')[1]; value[to] = (value[to] || 0) + n; }

  const W = Math.max(box.clientWidth || 720, 320), right = W < 600 ? 112 : 150, nodeW = 12, pad = 16;
  const H = W < 600 ? 250 : 300;
  const k = (H - pad * 3) / live.length;
  const colX = c => (c * (W - right - nodeW)) / 3;
  const nodes = {};
  for (const c of [0, 1, 2, 3]) {
    let y = 0;
    for (const key of Object.keys(FLOW).filter(n => FLOW[n].col === c && value[n])) {
      const h = Math.max(value[key] * k, 3);
      nodes[key] = { key, x: colX(c), y, h, out: 0, in: 0 };
      y += h + pad;
    }
  }
  const order = Object.keys(FLOW);
  const bands = Object.entries(links)
    .map(([key, n]) => { const [a, b] = key.split('>'); return { a, b, n }; })
    .sort((p, q) => order.indexOf(p.a) - order.indexOf(q.a) || order.indexOf(p.b) - order.indexOf(q.b));
  const on = S.filter.startsWith('flow:') ? S.filter.slice(5) : '';
  const paths = bands.map(({ a, b, n }) => {
    const A = nodes[a], B = nodes[b], w = Math.max(n * k, 1.5);
    const y0 = A.y + A.out + w / 2, y1 = B.y + B.in + w / 2;
    A.out += n * k; B.in += n * k;
    const x0 = A.x + nodeW, x1 = B.x, xm = (x0 + x1) / 2;
    return `<path class="link${on === b ? ' on' : ''}" data-node="${b}" d="M${x0} ${y0} C${xm} ${y0} ${xm} ${y1} ${x1} ${y1}" stroke="${FLOW[b].c}" stroke-width="${w}"><title>${FLOW[a].label} to ${FLOW[b].label}: ${n}</title></path>`;
  }).join('');
  const labels = Object.values(nodes).map(nd => {
    const v = value[nd.key], cy = nd.y + nd.h / 2;
    return `<g class="node${on === nd.key ? ' on' : ''}" data-node="${nd.key}">
      <rect x="${nd.x}" y="${nd.y}" width="${nodeW}" height="${nd.h}" fill="${FLOW[nd.key].c}"/>
      <text x="${nd.x + nodeW + 7}" y="${cy - 3}" style="paint-order:stroke;stroke:var(--card);stroke-width:4px">${FLOW[nd.key].label}</text>
      <text class="n-sub" x="${nd.x + nodeW + 7}" y="${cy + 12}" style="paint-order:stroke;stroke:var(--card);stroke-width:4px">${v} · ${pct(v, live.length)}%</text></g>`;
  }).join('');
  box.innerHTML = `<svg viewBox="0 -8 ${W} ${H + 16}" role="img" aria-label="Outreach flow: ${Object.values(nodes).map(n => `${FLOW[n.key].label} ${value[n.key]}`).join(', ')}">${paths}${labels}</svg>`;
}

function renderDue(live) {
  const due = live.map(t => ({ t, n: S.notes.get(t.id) || {}, why: dueReason(t) })).filter(x => x.why)
    .sort((a, b) => (a.n.followUp || '9').localeCompare(b.n.followUp || '9') || a.t.lastMessageAt - b.t.lastMessageAt);
  $('due-sub').textContent = due.length ? `${due.length} thread${due.length === 1 ? '' : 's'} waiting on you` : '';
  const initials = s => String(s || '?').replace(/<.*$/, '').trim().split(/\s+/).map(w => w[0]).join('').slice(0, 2).toUpperCase();
  $('due-list').innerHTML = due.length ? due.slice(0, 6).map(({ t, n, why }) => {
    const who = n.contact || t.contacts?.[0]?.name || t.contacts?.[0]?.email;
    return `<button class="due-item" type="button" data-id="${t.id}"><span class="avatar">${esc(initials(who))}</span><b>${esc(who)}</b>
      <span class="meta"><span>${esc(n.nextStep || t.subject)}</span><span class="pill-due">${esc(why)}</span></span></button>`;
  }).join('') + (due.length > 6 ? `<button class="due-more" type="button" data-f="due">Show all ${due.length}</button>` : '')
    : `<p class="due-none">Nothing to chase. Threads show here when a follow-up date arrives or nobody has answered after the chosen number of business days.</p>`;
}

const SORTS = {
  contact: t => (S.notes.get(t.id)?.contact || t.contacts?.[0]?.name || '').toLowerCase(),
  status: t => STATUS_ORDER.indexOf(statusOf(t)),
  activity: t => t.lastMessageAt,
  sent: t => t.firstSentAt,
};

function renderTable(all) {
  const q = $('q').value.trim().toLowerCase();
  const type = $('type-filter').value;
  let rows = all.filter(t => matchesFilter(t, S.filter)).map(t => ({ t, s: statusOf(t), n: S.notes.get(t.id) || {} }));
  if (type) rows = rows.filter(r => r.n.type === type);
  if (q) rows = rows.filter(({ t, n }) => [t.subject, n.contact, n.company, ...(t.contacts || []).flatMap(c => [c.name, c.email])].join(' ').toLowerCase().includes(q));
  const key = SORTS[S.sort.key];
  rows.sort((a, b) => { const x = key(a.t), y = key(b.t); return (x < y ? -1 : x > y ? 1 : 0) * S.sort.dir; });
  for (const b of document.querySelectorAll('.sort')) b.setAttribute('aria-sort', b.dataset.sort === S.sort.key ? (S.sort.dir < 0 ? 'descending' : 'ascending') : 'none');

  $('list-title').textContent = filterName(S.filter);
  $('list-sub').textContent = `${rows.length} thread${rows.length === 1 ? '' : 's'}, first sent in the last ${periodDays()} days`;
  $('rows').innerHTML = rows.map(({ t, s, n }) => {
    const c = t.contacts?.[0] || {};
    const more = (t.contacts?.length || 0) > 1 ? ` +${t.contacts.length - 1}` : '';
    const why = dueReason(t);
    return `<tr data-id="${t.id}" class="${S.open === t.id || S.cursor === t.id ? 'on' : ''}">
      <td><div class="c-name">${esc(n.contact || c.name || c.email)}${more}</div><div class="c-sub">${esc(n.company ? `${n.company}${n.type ? ' · ' + n.type : ''}` : c.email)}</div></td>
      <td class="subj"><div>${esc(t.subject || '(no subject)')}</div><div class="c-sub">${esc(t.lastSnippet)}</div></td>
      <td><span class="chip" data-s="${s}"><i class="dot"></i>${STATUS_NAMES[s]}</span>${t.awaitingUs && !['passed', 'closed', 'ignored', 'meeting'].includes(s) ? '<div class="c-sub late">Your turn to reply</div>' : ''}</td>
      <td class="num"><div>${ago(t.lastMessageAt)}</div><div class="c-sub">${t.messageCount} msg${t.messageCount === 1 ? '' : 's'}</div></td>
      <td class="num col-sent"><div>${fmtDay(t.firstSentAt)}</div></td>
      <td><div>${esc(n.nextStep || '')}</div>${n.followUp ? `<div class="c-sub ${why ? 'late' : ''}">Follow up ${esc(n.followUp)}</div>` : why ? `<div class="c-sub late">${esc(why)}</div>` : ''}</td></tr>`;
  }).join('');
  $('empty').hidden = rows.length > 0;
  $('empty').textContent = S.threads.size ? 'Nothing matches these filters.' : 'No outreach threads yet. Pick a longer period or press Refresh.';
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
  $('drawer').hidden = false; $('scrim').hidden = false;
}
function openThread(id) { S.open = id; S.cursor = id; fillDrawer(id); render(); $('d-close').focus(); }
function closeDrawer() {
  const id = S.open; S.open = null; $('drawer').hidden = true; $('scrim').hidden = true; render();
  document.querySelector(`tr[data-id="${id}"]`)?.focus?.();
}
function setFilter(f) { S.filter = f; render(); }

// ---------- events ----------
function bind() {
  $('nav').addEventListener('click', e => { const b = e.target.closest('[data-f]'); if (b) setFilter(b.dataset.f); });
  $('kpis').addEventListener('click', e => { const c = e.target.closest('[data-s]'); if (c) setFilter(c.dataset.s); });
  $('flow').addEventListener('click', e => {
    const n = e.target.closest('[data-node]');
    if (n) setFilter(S.filter === `flow:${n.dataset.node}` ? 'active' : `flow:${n.dataset.node}`);
  });
  $('rows').addEventListener('click', e => { const tr = e.target.closest('tr[data-id]'); if (tr) openThread(tr.dataset.id); });
  $('due-list').addEventListener('click', e => {
    const more = e.target.closest('[data-f]'); if (more) return setFilter(more.dataset.f);
    const b = e.target.closest('[data-id]'); if (b) openThread(b.dataset.id);
  });
  document.querySelector('.list thead').addEventListener('click', e => {
    const b = e.target.closest('.sort'); if (!b) return;
    S.sort = { key: b.dataset.sort, dir: S.sort.key === b.dataset.sort ? -S.sort.dir : (b.dataset.sort === 'contact' ? 1 : -1) };
    render();
  });
  for (const id of ['q', 'type-filter']) $(id).addEventListener('input', render);
  $('nudge').addEventListener('input', () => { try { localStorage.setItem('bcs-outreach:nudge', $('nudge').value); } catch {} render(); });
  $('period').addEventListener('input', () => {
    try { localStorage.setItem('bcs-outreach:period', $('period').value); } catch {}
    render();
    // Read further back in Gmail only when the new period needs older mail than is loaded.
    if (!S.loadedSince || sinceFor(periodDays()) < S.loadedSince) sync();
  });
  $('refresh').addEventListener('click', sync);
  $('d-close').addEventListener('click', closeDrawer);
  $('scrim').addEventListener('click', closeDrawer);
  let resize;
  window.addEventListener('resize', () => { clearTimeout(resize); resize = setTimeout(render, 150); });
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
  $('boot-text').textContent = `${message} (page ${PAGE_BUILD})`;
}

async function start() {
  try { S.me = await call('me'); }
  catch (e) { return fail(e.message); }
  $('who').textContent = `Signed in as ${S.me.email}`;
  $('boot').hidden = true; $('app').hidden = false;
  S.loadedSince = loadCache();
  try {
    const p = localStorage.getItem('bcs-outreach:period'); if (p) $('period').value = p;
    const v = localStorage.getItem('bcs-outreach:nudge'); if (v) $('nudge').value = v;
  } catch {}
  bind();
  render();
  sync();
}
start();
