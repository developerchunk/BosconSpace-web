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
const GCAL = 'https:\/\/calendar.google.com';
const S = { me: null, threads: new Map(), notes: new Map(), meetings: {}, filter: 'active', open: null, sheetUrl: null,
  loadedSince: null, sort: { key: 'activity', dir: -1 }, view: 'overview', events: [], apps: [],
  calMonth: null, selDay: null, selEvent: null };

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
    if (c && c.v === 2) {
      for (const t of c.threads) S.threads.set(t.id, t);
      S.events = c.events || []; S.apps = c.apps || []; S.meetings = c.meetings || {};
      return c.since;
    }
  } catch {}
  return null;
}
function saveCache() {
  try {
    localStorage.setItem(cacheKey(), JSON.stringify({ v: 2, since: S.loadedSince, threads: [...S.threads.values()],
      events: S.events, apps: S.apps, meetings: S.meetings }));
  } catch {}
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

    status('Reading your calendar and applications');
    const [notes, meetings, apps] = await Promise.all([call('notes', {}), call('meetings', { since }), call('applications', { since })]);
    S.notes = new Map(notes.notes.map(n => [n.threadId, n]));
    S.sheetUrl = notes.sheetUrl;
    S.meetings = meetings.byEmail || {};
    S.events = meetings.events || [];
    S.apps = apps.applications || [];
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
// Each thread follows one path: you wrote first, then Bounced or Delivered; a delivered thread is
// Replied (a person answered, or a meeting exists) or No reply; then where it stands now. A thread
// they started goes straight to Replied.
const FLOW = {
  sent:      { col: 0, label: 'You wrote first', c: 'var(--accent-deep)' },
  inbound:   { col: 0, label: 'They wrote first', c: 'var(--dim)' },
  delivered: { col: 1, label: 'Delivered',     c: 'var(--accent)' },
  bounced:   { col: 1, label: 'Bounced',       c: 'var(--s-bounced)' },
  replied:   { col: 2, label: 'Replied',       c: 'var(--s-replied)' },
  noreply:   { col: 2, label: 'No reply yet',  c: 'var(--s-waiting)' },
  talking:   { col: 3, label: 'In conversation', c: 'var(--s-replied)' },
  meeting:   { col: 3, label: 'Meeting',       c: 'var(--s-meeting)' },
  closed:    { col: 3, label: 'Closed',        c: 'var(--s-closed)' },
  passed:    { col: 3, label: 'Passed',        c: 'var(--s-passed)' },
};
const isInbound = t => t.direction === 'in';
function pathOf(t) {
  const s = statusOf(t);
  if (isInbound(t)) return ['inbound', 'replied', s === 'meeting' || s === 'passed' || s === 'closed' ? s : 'talking'];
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
  if (f === 'dir:out') return s !== 'ignored' && !isInbound(t);
  if (f === 'dir:in') return s !== 'ignored' && isInbound(t);
  return s === f;
}
const filterName = f => f === 'active' ? 'All threads' : f === 'due' ? 'Follow up now'
  : f === 'dir:out' ? 'You wrote first' : f === 'dir:in' ? 'They wrote first'
  : f.startsWith('flow:') ? `${FLOW[f.slice(5)].label} (from the flow)` : STATUS_NAMES[f];

// ---------- render ----------
function status(text, bad) { $('status-line').textContent = text; $('status-line').style.color = bad ? 'var(--s-bounced)' : ''; }

const VIEWS = { overview: 'Overview', calendar: 'Calendar', applications: 'Applications' };

function render() {
  const days = periodDays();
  const all = periodThreads();
  const live = tracked(all);
  $('range').textContent = `${fmtDay(Date.now() - days * DAY)} to ${fmtDay(Date.now())}`;
  linkIndex();

  // sidebar: views, then conversation filters
  const soon = S.events.filter(e => Date.parse(e.start) >= Date.now() && Date.parse(e.start) < Date.now() + 7 * DAY).length;
  const appsOpen = periodApps().filter(a => a.status === 'submitted' || a.status === 'advancing').length;
  const viewCount = { overview: live.length, calendar: soon, applications: appsOpen };
  const viewHint = { overview: 'conversations', calendar: 'events in the next 7 days', applications: 'applications still open' };
  $('views').innerHTML = Object.entries(VIEWS).map(([v, name], i) => `<button class="nav-item" type="button" data-view="${v}" aria-pressed="${S.view === v}" title="${viewCount[v]} ${viewHint[v]} (key ${i + 1})">${name}<b>${viewCount[v]}</b></button>`).join('');
  const counts = Object.fromEntries(STATUS_ORDER.map(k => [k, 0]));
  for (const t of all) counts[statusOf(t)]++;
  const dueCount = live.filter(t => dueReason(t)).length;
  const on = f => S.view === 'overview' && S.filter === f;
  const navItem = (f, name, n) => `<button class="nav-item" type="button" data-f="${f}" data-s="${f}" aria-pressed="${on(f)}"><i class="dot"></i>${name}<b>${n}</b></button>`;
  $('nav').innerHTML = navItem('active', 'All threads', live.length) + navItem('due', 'Follow up now', dueCount)
    + navItem('dir:out', 'You wrote first', live.filter(t => !isInbound(t)).length) + navItem('dir:in', 'They wrote first', live.filter(isInbound).length)
    + '<div class="nav-sep"></div>' + STATUS_ORDER.map(k => navItem(k, STATUS_NAMES[k], counts[k])).join('');

  $('view-title').textContent = VIEWS[S.view];
  for (const v of Object.keys(VIEWS)) $(`view-${v}`).hidden = S.view !== v;
  if (S.view === 'overview') {
    renderKpis(live, days);
    renderFlow(live);
    renderDue(live);
    renderMeetings();
    renderTable(all);
  } else if (S.view === 'calendar') {
    renderCalendar();
  } else {
    renderApps(days);
  }
  if (S.open) fillDrawer(S.open, false);
}

const ICONS = {
  sent: '<path d="M22 2 11 13M22 2l-7 20-4-9-9-4 20-7z"/>',
  reply: '<path d="M9 14 4 9l5-5M4 9h10a6 6 0 0 1 6 6v5"/>',
  meet: '<path d="M8 2v4M16 2v4M3 10h18M5 4h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z"/>',
  bounce: '<path d="M12 8v5M12 16.5v.01M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z"/>',
};
const icon = k => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[k]}</svg>`;

// The four numbers measure your outreach, so they count only threads you started.
function renderKpis(live, days) {
  const outbound = list => list.filter(t => !isInbound(t));
  const cur = metrics(outbound(live));
  const inbound = live.filter(isInbound).length;
  // The previous period counts only when Gmail was read back that far.
  const prevOk = S.loadedSince && new Date(S.loadedSince).getTime() <= Date.now() - 2 * days * DAY + DAY;
  const prev = prevOk ? metrics(outbound(tracked(periodThreads(1)))) : null;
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
    card('sent', 'dir:out', 'Outreach sent', cur.sent, `threads you started${inbound ? `; ${inbound} more they started` : ''}`, delta(cur.sent, prev?.sent, '', true, prev?.sent)),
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
  const { value, links } = flowCounts(live.map(pathOf));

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

// ---------- links between calendar events, conversations and applications ----------
// An event belongs to a conversation when one of its outside guests (or its organiser) is a contact in
// that thread, and to an application when a guest shares the programme's own email domain (never a
// shared form or mailing service, whose domain says nothing about the programme).
const LINK = { byEmail: new Map(), byDomain: new Map() };
function linkIndex() {
  LINK.byEmail = new Map(); LINK.byDomain = new Map();
  for (const t of S.threads.values()) {
    if (!t.outreach || statusOf(t) === 'ignored') continue;
    for (const c of t.contacts || []) if (!LINK.byEmail.has(c.email)) LINK.byEmail.set(c.email, t.id);
  }
  for (const a of S.apps) if (!a.ignored && !isSharedSender(a.platformEmail)) LINK.byDomain.set(senderDomain(a.platformEmail), a.id);
}
function eventLinks(ev) {
  const people = [...ev.guests.filter(g => !(ev.declinedBy || []).includes(g)), ev.organiser].filter(Boolean);
  const thread = people.map(e => LINK.byEmail.get(e)).find(Boolean) || null;
  const app = people.map(e => LINK.byDomain.get(senderDomain(e))).find(Boolean) || null;
  return { thread, app };
}
function eventKind(ev) {
  const l = eventLinks(ev);
  if (l.thread) return 'outreach';
  if (l.app) return 'application';
  if (ev.guests.length || (ev.organiser && !ev.organiser.endsWith('@' + S.me.email.split('@')[1]))) return 'outside';
  return ev.insideGuests > 0 ? 'internal' : 'personal';
}
const KIND_NAMES = { outreach: 'Outreach contact', application: 'Application', outside: 'Outside people', internal: 'Team', personal: 'Just you' };
const declinedByMe = ev => ev.myStatus === 'NO';
const evTime = ev => ev.allDay ? 'All day' : new Date(ev.start).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
const dayKey = ms => isoDay(new Date(ms));
const periodApps = () => S.apps.filter(a => a.appliedAt >= Date.now() - periodDays() * DAY);

function evRow(ev) {
  const k = eventKind(ev);
  const who = ev.guests.length ? ev.guests.slice(0, 2).join(', ') + (ev.guests.length > 2 ? ` +${ev.guests.length - 2}` : '') : ev.insideGuests > 0 ? 'Team only' : 'No guests';
  return `<button class="ev-row${declinedByMe(ev) ? ' declined' : ''}${S.selEvent === ev.id ? ' on' : ''}" type="button" data-k="${k}" data-ev="${esc(ev.id)}">
    <span class="ev-time">${evTime(ev)}</span><span class="ev-title">${esc(ev.title)}</span>
    <span class="ev-meta">${k === 'outreach' || k === 'application' ? `<span class="tag" data-k="${k}">${KIND_NAMES[k]}</span>` : ''}${esc(who)}</span></button>`;
}
function agendaHtml(list, emptyText) {
  if (!list.length) return `<p class="agenda-none">${esc(emptyText)}</p>`;
  let html = '', last = '';
  for (const ev of list) {
    const d = dayKey(Date.parse(ev.start));
    if (d !== last) { html += `<p class="agenda-day">${new Date(ev.start).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'short' })}</p>`; last = d; }
    html += evRow(ev);
  }
  return html;
}
const byStart = (a, b) => Date.parse(a.start) - Date.parse(b.start);

// Overview card: the next meetings with outside people, 14 days ahead.
function renderMeetings() {
  const next = S.events.filter(e => Date.parse(e.end) >= Date.now() && Date.parse(e.start) < Date.now() + 14 * DAY && !declinedByMe(e)
    && ['outreach', 'application', 'outside'].includes(eventKind(e))).sort(byStart);
  $('meet-sub').textContent = next.length ? `${next.length} with outside people in the next 14 days` : '';
  $('meet-list').innerHTML = agendaHtml(next.slice(0, 5), 'No meetings with outside people in the next 14 days.')
    + (next.length > 5 ? `<button class="due-more" type="button" data-view="calendar">See all ${next.length} in Calendar</button>` : '');
}

// ---------- calendar view ----------
function calFilter(ev) {
  const show = $('cal-show').value, k = eventKind(ev);
  return show === 'all' || (show === 'outside' ? k !== 'internal' && k !== 'personal' : k === 'outreach' || k === 'application');
}
function renderCalendar() {
  const now = new Date();
  if (!S.calMonth) S.calMonth = new Date(now.getFullYear(), now.getMonth(), 1);
  const m = S.calMonth;
  $('cal-month').textContent = m.toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
  const loadedFrom = S.loadedSince ? new Date(`${S.loadedSince}T00:00:00`).getTime() : Infinity;
  const loadedTo = Date.now() + 180 * DAY;
  const evs = S.events.filter(calFilter);
  const monthEvs = evs.filter(e => { const d = new Date(e.start); return d.getFullYear() === m.getFullYear() && d.getMonth() === m.getMonth(); });
  $('cal-sub').textContent = `${monthEvs.length} event${monthEvs.length === 1 ? '' : 's'} this month. Read from your calendar ${S.loadedSince ? `from ${fmtDay(loadedFrom)}` : ''} to ${fmtDay(loadedTo)}.`;
  $('cal-legend').innerHTML = Object.entries(KIND_NAMES).map(([k, n]) => `<span data-k="${k}">${n}</span>`).join('');

  const byDay = new Map();
  for (const e of evs.sort(byStart)) { const k = dayKey(Date.parse(e.start)); (byDay.get(k) || byDay.set(k, []).get(k)).push(e); }
  const startOffset = (m.getDay() + 6) % 7;                      // weeks start on Monday
  const first = new Date(m.getFullYear(), m.getMonth(), 1 - startOffset);
  const today = dayKey(Date.now());
  let html = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map(d => `<div class="cal-dow">${d}</div>`).join('');
  for (let i = 0; i < 42; i++) {
    const d = new Date(first.getFullYear(), first.getMonth(), first.getDate() + i);
    const key = dayKey(d.getTime());
    const list = byDay.get(key) || [];
    const unloaded = d.getTime() + DAY < loadedFrom || d.getTime() > loadedTo;
    const cls = ['cal-cell', d.getMonth() !== m.getMonth() ? 'out' : '', key === today ? 'today' : '', key === S.selDay ? 'sel' : '', unloaded ? 'unloaded' : ''].filter(Boolean).join(' ');
    html += `<div class="${cls}" role="gridcell" data-day="${key}" tabindex="0" aria-label="${d.toDateString()}: ${list.length} events${unloaded ? ', not read' : ''}"><span class="cal-num">${d.getDate()}</span>`
      + list.slice(0, 3).map(e => `<button class="cal-ev${declinedByMe(e) ? ' declined' : ''}" type="button" data-k="${eventKind(e)}" data-ev="${esc(e.id)}" title="${esc(evTime(e))} ${esc(e.title)}">${e.allDay ? '' : esc(evTime(e)) + ' '}${esc(e.title)}</button>`).join('')
      + (list.length > 3 ? `<span class="cal-more">+${list.length - 3} more</span>` : '') + '</div>';
  }
  $('cal-grid').innerHTML = html;

  // side: the chosen day, or the next 14 days
  const sideList = S.selDay ? (byDay.get(S.selDay) || []) : evs.filter(e => Date.parse(e.end) >= Date.now() && Date.parse(e.start) < Date.now() + 14 * DAY);
  $('agenda-title').textContent = S.selDay ? new Date(`${S.selDay}T12:00:00`).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' }) : 'Next 14 days';
  $('agenda-sub').textContent = `${sideList.length} event${sideList.length === 1 ? '' : 's'}${S.selDay ? '' : ' coming up'}`;
  $('agenda').innerHTML = agendaHtml(sideList, S.selDay ? 'Nothing on this day.' : 'Nothing in the next 14 days.');
  renderEventDetail();
}

function renderEventDetail() {
  const ev = S.events.find(e => e.id === S.selEvent);
  const box = $('event-detail');
  if (!ev) { box.hidden = true; return; }
  const k = eventKind(ev), l = eventLinks(ev);
  const d = new Date(ev.start);
  const when = ev.allDay ? d.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
    : `${d.toLocaleString([], { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })} to ${new Date(ev.end).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
  const guests = ev.guests.map(g => `${esc(g)}${(ev.declinedBy || []).includes(g) ? ' (declined)' : ''}`).join(', ') || 'none from outside';
  const app = l.app && S.apps.find(a => a.id === l.app);
  box.dataset.k = k;
  box.hidden = false;
  box.innerHTML = `<h3>${esc(ev.title)}</h3>
    <dl><dt>When</dt><dd>${esc(when)}${declinedByMe(ev) ? ' (you declined)' : ''}</dd>
    ${ev.location ? `<dt>Where</dt><dd>${esc(ev.location)}</dd>` : ''}
    <dt>Organiser</dt><dd>${esc(ev.organiser || 'unknown')}</dd>
    <dt>Outside</dt><dd>${guests}</dd>
    <dt>Team</dt><dd>${ev.insideGuests ? `${ev.insideGuests} from boscon.space` : 'none'}</dd>
    <dt>Kind</dt><dd>${KIND_NAMES[k]}</dd></dl>
    <div class="row">${l.thread ? `<button class="btn btn-primary small" type="button" data-open-thread="${l.thread}">Open conversation</button>` : ''}
    ${app ? `<button class="btn small" type="button" data-view="applications">Application: ${esc(app.program)}</button>` : ''}
    <a class="btn small" href="${GCAL}/calendar/r/day/${d.getFullYear()}/${d.getMonth() + 1}/${d.getDate()}" target="_blank" rel="noopener">Open day in Google Calendar</a>
    <button class="btn btn-ghost small" type="button" data-close-event>Close</button></div>`;
}

// ---------- applications view ----------
function renderApps(days) {
  const all = periodApps();
  const shown = $('app-hidden').checked ? all : all.filter(a => !a.ignored);
  const live = all.filter(a => !a.ignored);
  const n = st => live.filter(a => a.status === st).length;
  const card = (st, label, value, basis) => `<article class="card kpi" data-a="${st}"><div class="kpi-top"><span class="kpi-icon">${icon(st === 'accepted' ? 'meet' : st === 'rejected' ? 'bounce' : st === 'advancing' ? 'reply' : 'sent')}</span>${label}</div>
    <div class="kpi-value">${value}</div><div class="kpi-basis">${basis}</div></article>`;
  const decided = n('accepted') + n('rejected');
  $('app-kpis').innerHTML = [
    card('submitted', 'Applications', live.length, `found from confirmation emails in the last ${days} days; ${n('submitted')} waiting for an answer`),
    card('advancing', 'In progress', n('advancing'), 'an interview or next round mentioned'),
    card('accepted', 'Accepted', n('accepted'), decided ? `${pct(n('accepted'), decided)}% of ${decided} decided` : 'none decided yet'),
    card('rejected', 'Rejected', n('rejected'), decided ? `${pct(n('rejected'), decided)}% of ${decided} decided` : 'none decided yet'),
  ].join('');
  const hidden = all.length - live.length;
  $('app-sub').textContent = `${shown.length} shown${hidden ? `, ${hidden} hidden` : ''}. Status comes from the latest email about each one.`;
  $('app-rows').innerHTML = shown.map(a => `<tr data-app="${a.id}"${a.ignored ? ' class="muted-row"' : ''}>
    <td><div class="c-name">${esc(a.program)}</div><div class="c-sub">${esc(a.platform)} · ${esc(a.platformEmail)}</div></td>
    <td class="num"><div>${fmtDay(a.appliedAt)}</div><div class="c-sub">${ago(a.appliedAt)}</div></td>
    <td><span class="chip" data-a="${a.status}"><i class="dot"></i>${APP_STATUS_NAMES[a.status]}</span><div class="c-sub" title="What the status is based on">${esc(a.statusReason)}</div></td>
    <td class="subj"><div class="c-sub">${a.updates ? `${a.updates} update${a.updates === 1 ? '' : 's'}, latest ${ago(a.lastUpdateAt)}` : 'No update since the confirmation'}</div><div class="clamp2">${esc(a.lastSnippet)}</div></td>
    <td class="num"><a class="btn small" href="${GMAIL}/mail/u/?authuser=${encodeURIComponent(S.me.email)}#all/${a.id}" target="_blank" rel="noopener">Gmail</a>
      <button class="btn btn-ghost small" type="button" data-hide-app="${a.id}" data-hidden="${a.ignored}">${a.ignored ? 'Show' : 'Hide'}</button></td></tr>`).join('');
  $('app-empty').hidden = shown.length > 0;
  $('app-empty').textContent = 'No applications found in this period. They appear when a platform emails you a confirmation such as "Thanks for applying".';
}

function setView(v) {
  if (!VIEWS[v]) return;
  S.view = v;
  try { localStorage.setItem('bcs-outreach:view', v); } catch {}
  render();
  window.scrollTo(0, 0);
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
function setFilter(f) { S.filter = f; S.view = 'overview'; render(); }
function showEvent(id) {
  const ev = S.events.find(e => e.id === id);
  if (!ev) return;
  const d = new Date(ev.start);
  S.selEvent = id; S.selDay = null; S.calMonth = new Date(d.getFullYear(), d.getMonth(), 1);
  setView('calendar');
}

// ---------- events ----------
function bind() {
  // Buttons anywhere that switch view, open a conversation from an event, or close the event details.
  document.addEventListener('click', e => {
    const v = e.target.closest('[data-view]'); if (v) return setView(v.dataset.view);
    const o = e.target.closest('[data-open-thread]'); if (o) return openThread(o.dataset.openThread);
    if (e.target.closest('[data-close-event]')) { S.selEvent = null; render(); }
  });
  $('nav').addEventListener('click', e => { const b = e.target.closest('[data-f]'); if (b) setFilter(b.dataset.f); });
  $('meet-list').addEventListener('click', e => { const b = e.target.closest('[data-ev]'); if (b) showEvent(b.dataset.ev); });
  $('cal-grid').addEventListener('click', e => {
    const ev = e.target.closest('[data-ev]');
    if (ev) { S.selEvent = ev.dataset.ev; render(); return; }
    const day = e.target.closest('[data-day]');
    if (day) { S.selDay = S.selDay === day.dataset.day ? null : day.dataset.day; S.selEvent = null; render(); }
  });
  $('cal-grid').addEventListener('keydown', e => {
    const day = e.target.closest('[data-day]');
    if (day && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); S.selDay = day.dataset.day; S.selEvent = null; render(); }
  });
  $('agenda').addEventListener('click', e => { const b = e.target.closest('[data-ev]'); if (b) { S.selEvent = b.dataset.ev; render(); } });
  const month = n => { const m = S.calMonth || new Date(); S.calMonth = new Date(m.getFullYear(), m.getMonth() + n, 1); S.selDay = null; render(); };
  $('cal-prev').addEventListener('click', () => month(-1));
  $('cal-next').addEventListener('click', () => month(1));
  $('cal-today').addEventListener('click', () => { S.calMonth = null; S.selDay = null; S.selEvent = null; render(); });
  $('cal-show').addEventListener('input', render);
  $('app-hidden').addEventListener('input', render);
  $('app-rows').addEventListener('click', async e => {
    const b = e.target.closest('[data-hide-app]');
    if (!b) return;
    const a = S.apps.find(x => x.id === b.dataset.hideApp);
    const hide = !a.ignored;
    b.disabled = true;
    try { await call('status', { threadId: a.id, status: hide ? 'ignored' : 'clear' }); a.ignored = hide; saveCache(); render(); }
    catch (err) { b.disabled = false; status(`Could not ${hide ? 'hide' : 'show'} that application: ${err.message}`, true); }
  });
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
    if (e.key === '/') { e.preventDefault(); setView('overview'); $('q').focus(); }
    if (['1', '2', '3'].includes(e.key)) setView(Object.keys(VIEWS)[Number(e.key) - 1]);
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
    const view = localStorage.getItem('bcs-outreach:view'); if (VIEWS[view]) S.view = view;
  } catch {}
  bind();
  render();
  sync();
}
start();
