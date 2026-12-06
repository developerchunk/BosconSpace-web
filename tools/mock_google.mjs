// A small stand-in for the Google APIs the outreach console calls, for tests and for local runs
// without real credentials. Holds one mailbox, one Drive and one calendar in memory.
//
//   import { startMockGoogle } from './mock_google.mjs';
//   const g = await startMockGoogle({ email: 'aditya@boscon.space', threads: [...], events: [...] });
//   process.env.GOOGLE_TEST_ORIGIN = g.origin;   // honoured only when VERCEL is not set
//
// Never used in production: api/_lib/google.js ignores GOOGLE_TEST_ORIGIN on Vercel.
import http from 'node:http';

const b64u = s => Buffer.from(s).toString('base64url');

export function idToken(claims) {
  return `${b64u('{"alg":"none"}')}.${b64u(JSON.stringify(claims))}.sig`;
}

export async function startMockGoogle(opts = {}) {
  const state = {
    clientId: opts.clientId || 'test-client',
    claims: { iss: 'https://accounts.google.com', aud: opts.clientId || 'test-client', email: opts.email || 'aditya@boscon.space',
      email_verified: true, hd: 'boscon.space', name: 'Test User', exp: Math.floor(Date.now() / 1000) + 3600, ...(opts.claims || {}) },
    giveRefresh: opts.giveRefresh !== false,
    threads: opts.threads || [],           // [{ id, historyId, messages: [{ id, labelIds, internalDate, headers: {From,...}, parts: ['text/plain'] }] }]
    events: opts.events || [],             // calendar events
    labels: [{ id: 'INBOX', name: 'INBOX', type: 'system' }, { id: 'SENT', name: 'SENT', type: 'system' }, { id: 'Label_user1', name: 'Investors', type: 'user' }],
    files: [], sheets: {}, calls: [], tokens: new Set(), nextId: 1,
  };

  const auth = req => state.tokens.has((req.headers.authorization || '').replace(/^Bearer /, ''));

  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://x');
    const body = await new Promise(ok => { const c = []; req.on('data', d => c.push(d)); req.on('end', () => ok(Buffer.concat(c).toString())); });
    const send = (status, obj) => { res.writeHead(status, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(obj)); };
    const p = url.pathname;
    state.calls.push(`${req.method} ${p}`);

    if (p === '/auth') {                    // consent screen stand-in: approve at once
      const back = new URL(url.searchParams.get('redirect_uri'));
      back.searchParams.set('code', 'good-code'); back.searchParams.set('state', url.searchParams.get('state'));
      res.writeHead(302, { Location: back.href }); return res.end();
    }
    if (p === '/token') {
      const f = new URLSearchParams(body);
      if (f.get('client_id') !== state.clientId) return send(401, { error: 'invalid_client' });
      if (f.get('grant_type') === 'authorization_code' && f.get('code') === 'good-code' && f.get('code_verifier')) {
        const at = `at-${state.nextId++}`; state.tokens.add(at);
        return send(200, { access_token: at, expires_in: 3599, id_token: idToken(state.claims), ...(state.giveRefresh ? { refresh_token: 'rt-1' } : {}) });
      }
      if (f.get('grant_type') === 'refresh_token' && f.get('refresh_token') === 'rt-1') {
        const at = `at-${state.nextId++}`; state.tokens.add(at);
        return send(200, { access_token: at, expires_in: 3599 });
      }
      return send(400, { error: 'invalid_grant' });
    }
    if (!auth(req)) return send(401, { error: { message: 'unauthenticated' } });
    if (state.rateLimitNext > 0) { state.rateLimitNext--; return send(429, { error: { message: 'rate limited' } }); }

    // Gmail
    let m;
    if (p === '/gmail/v1/users/me/labels' && req.method === 'GET') return send(200, { labels: state.labels });
    if (p === '/gmail/v1/users/me/labels' && req.method === 'POST') {
      const l = { id: `Label_${state.nextId++}`, ...JSON.parse(body), type: 'user' }; state.labels.push(l); return send(200, l);
    }
    if (p === '/gmail/v1/users/me/threads' && req.method === 'GET') {
      return send(200, { threads: state.threads.map(t => ({ id: t.id, historyId: t.historyId, snippet: '' })), resultSizeEstimate: state.threads.length });
    }
    if ((m = p.match(/^\/gmail\/v1\/users\/me\/threads\/([^/]+)$/)) && req.method === 'GET') {
      const t = state.threads.find(x => x.id === m[1]);
      if (!t) return send(404, { error: { message: 'not found' } });
      const want = url.searchParams.getAll('metadataHeaders').map(h => h.toLowerCase());
      return send(200, { id: t.id, historyId: t.historyId, messages: t.messages.map(msg => ({
        id: msg.id, threadId: t.id, labelIds: msg.labelIds || [], internalDate: String(msg.internalDate), snippet: msg.snippet || '',
        payload: { mimeType: msg.mimeType || 'multipart/alternative',
          headers: Object.entries(msg.headers).filter(([k]) => !want.length || want.includes(k.toLowerCase())).map(([name, value]) => ({ name, value })),
          parts: (msg.parts || ['text/plain']).map(mt => ({ mimeType: mt })) },
      })) });
    }
    if ((m = p.match(/^\/gmail\/v1\/users\/me\/threads\/([^/]+)\/modify$/)) && req.method === 'POST') {
      const t = state.threads.find(x => x.id === m[1]);
      if (!t) return send(404, { error: { message: 'not found' } });
      const { addLabelIds = [], removeLabelIds = [] } = JSON.parse(body);
      for (const msg of t.messages) msg.labelIds = [...new Set([...(msg.labelIds || []).filter(i => !removeLabelIds.includes(i)), ...addLabelIds])];
      return send(200, { id: t.id });
    }

    // Drive (only files "this app" created) and Sheets
    if (p === '/drive/v3/files' && req.method === 'GET') {
      const q = url.searchParams.get('q') || '';
      return send(200, { files: state.files.filter(f => q.includes(`value='${f.appProperties?.bosconConsole}'`)).map(f => ({ id: f.id })) });
    }
    if (p === '/drive/v3/files' && req.method === 'POST') {
      const f = { id: `sheet${state.nextId++}`, ...JSON.parse(body) }; state.files.push(f); state.sheets[f.id] = { title: 'Sheet1', rows: [] };
      return send(200, { id: f.id });
    }
    if ((m = p.match(/^\/sheets\/v4\/spreadsheets\/([^/:]+):batchUpdate$/))) {
      state.sheets[m[1]].title = JSON.parse(body).requests[0].updateSheetProperties.properties.title; return send(200, {});
    }
    if ((m = p.match(/^\/sheets\/v4\/spreadsheets\/([^/]+)\/values\/([^:]+?)(:append)?$/))) {
      const sh = state.sheets[m[1]];
      if (!sh) return send(404, { error: { message: 'no sheet' } });
      const range = decodeURIComponent(m[2]);
      if (!range.startsWith(sh.title + '!')) return send(400, { error: { message: `unknown sheet in ${range}` } });
      if (req.method === 'GET') return send(200, { values: sh.rows });
      if (url.searchParams.get('valueInputOption') !== 'RAW') return send(400, { error: { message: 'expected RAW' } });
      const values = JSON.parse(body).values;
      if (m[3]) { sh.rows.push(...values); return send(200, {}); }
      const row = Number((range.match(/!A(\d+)/) || [])[1]);
      sh.rows[row - 1] = values[0]; return send(200, {});
    }

    // Calendar
    if (p === '/calendar/v3/calendars/primary/events') {
      return send(200, { items: state.events });
    }
    send(404, { error: { message: `mock has no ${req.method} ${p}` } });
  });
  await new Promise(ok => server.listen(0, '127.0.0.1', ok));
  return { state, origin: `http://127.0.0.1:${server.address().port}`, close: () => server.close() };
}
