// Small response helpers shared by the console's functions.
import { getSession, sessionCookie } from './session.js';

const NOSTORE = { 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow' };

export function json(body, status = 200, extra = {}) {
  return new Response(JSON.stringify(body), { status, headers: { ...NOSTORE, 'Content-Type': 'application/json; charset=utf-8', ...extra } });
}

export function redirect(location, cookies = []) {
  const h = new Headers({ ...NOSTORE, Location: location });
  for (const c of cookies) h.append('Set-Cookie', c);
  return new Response(null, { status: 303, headers: h });
}

// Wraps an API handler: requires a session, and for anything but GET a same-origin JSON request
// (a custom header forces a CORS preflight, which other sites cannot pass). Re-sets the cookie
// when the access token was refreshed during the call.
export function api(handler) {
  return async request => {
    const session = await getSession(request);
    if (!session) return json({ error: 'signed out' }, 401);
    if (request.method !== 'GET' && request.headers.get('x-console') !== '1') return json({ error: 'bad request' }, 400);
    let res;
    try { res = await handler(request, session); }
    catch (e) {
      console.error(e);
      res = json({ error: String(e.message || e) }, e.status === 401 || e.code === 'invalid_grant' ? 401 : 502);
    }
    if (session.changed) {
      delete session.changed;
      res.headers.append('Set-Cookie', await sessionCookie(request, session));
    }
    return res;
  };
}

// The entry Vercel calls for a plain api/ file (https://vercel.com/docs/functions/runtimes/node-js:
// `export default { fetch(request) }`). Dispatches to the file's GET/POST; anything else is 405.
export function route(handlers) {
  return { fetch: request => handlers[request.method] ? handlers[request.method](request) : json({ error: 'method not allowed' }, 405, { Allow: Object.keys(handlers).join(', ') }) };
}
