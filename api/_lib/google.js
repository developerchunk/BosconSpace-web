// Google OAuth and API calls for the outreach console. Plain fetch, no SDK, no dependencies.
//
// Scopes, and why each is needed (the OAuth app must be "Internal" in the boscon.space Workspace,
// so Google does not require app verification for the restricted Gmail scope):
//   openid email profile                 who signed in; the hd/email claims gate the domain
//   gmail.modify                         read threads and apply the Outreach/* status labels.
//                                        It cannot permanently delete mail; the console never sends.
//   drive.file                           only files this app creates: the console's notes Sheet
//   calendar.events.readonly             "meeting scheduled": an event with the contact as attendee
import { consoleConfig } from './session.js';

export const SCOPES = [
  'openid', 'email', 'profile',
  'https://www.googleapis.com/auth/gmail.modify',
  'https://www.googleapis.com/auth/drive.file',
  'https://www.googleapis.com/auth/calendar.events.readonly',
];

// Tests point every Google host at one local mock server. Ignored on Vercel, so a stray variable
// in production can never redirect tokens elsewhere.
const TEST = !process.env.VERCEL && process.env.GOOGLE_TEST_ORIGIN;
export const HOSTS = {
  auth: TEST ? `${TEST}/auth` : 'https://accounts.google.com/o/oauth2/v2/auth',
  token: TEST ? `${TEST}/token` : 'https://oauth2.googleapis.com/token',
  gmail: TEST ? `${TEST}/gmail/v1` : 'https://gmail.googleapis.com/gmail/v1',
  sheets: TEST ? `${TEST}/sheets/v4` : 'https://sheets.googleapis.com/v4',
  drive: TEST ? `${TEST}/drive/v3` : 'https://www.googleapis.com/drive/v3',
  calendar: TEST ? `${TEST}/calendar/v3` : 'https://www.googleapis.com/calendar/v3',
};

export const redirectUri = request => new URL('/api/console/callback', request.url).href;

export function authUrl(request, state, challenge) {
  const c = consoleConfig();
  const p = new URLSearchParams({
    client_id: c.clientId, redirect_uri: redirectUri(request), response_type: 'code',
    scope: SCOPES.join(' '), access_type: 'offline', prompt: 'consent', include_granted_scopes: 'true',
    hd: c.domain, state, code_challenge: challenge, code_challenge_method: 'S256',
  });
  return `${HOSTS.auth}?${p}`;
}

async function tokenCall(params) {
  const c = consoleConfig();
  const r = await fetch(HOSTS.token, {
    method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: c.clientId, client_secret: c.clientSecret, ...params }),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(`token endpoint ${r.status}: ${j.error || 'unknown'}`), { status: r.status, code: j.error });
  return j;
}

export const exchangeCode = (request, code, verifier) =>
  tokenCall({ grant_type: 'authorization_code', code, redirect_uri: redirectUri(request), code_verifier: verifier });

// The id_token comes straight from Google's token endpoint over TLS to this server, so its claims
// can be read without verifying the signature (OpenID Connect Core 1.0, section 3.1.3.7, item 6).
// The claims are still checked: issuer, audience, expiry, verified email, and the Workspace domain.
export function idClaims(idToken) {
  const c = consoleConfig();
  const part = String(idToken || '').split('.')[1] || '';
  let claims;
  try { claims = JSON.parse(atob(part.replace(/-/g, '+').replace(/_/g, '/'))); } catch { return { error: 'unreadable id_token' }; }
  const email = String(claims.email || '').toLowerCase();
  if (!['https://accounts.google.com', 'accounts.google.com'].includes(claims.iss) && !TEST) return { error: 'wrong issuer' };
  if (claims.aud !== c.clientId) return { error: 'wrong audience' };
  if (!(claims.exp > Date.now() / 1000)) return { error: 'expired id_token' };
  if (claims.email_verified !== true) return { error: 'email not verified' };
  if (claims.hd !== c.domain || !email.endsWith('@' + c.domain)) return { error: `only @${c.domain} accounts can sign in` };
  return { email, name: claims.name || email };
}

// Calls a Google API as the session's user. Refreshes the access token when it is within 60 s of
// expiry or Google answers 401, and marks the session changed so the caller re-sets the cookie.
export async function gfetch(session, url, init = {}) {
  const fresh = async () => {
    const t = await tokenCall({ grant_type: 'refresh_token', refresh_token: session.rt });
    session.at = t.access_token;
    session.ax = Math.floor(Date.now() / 1000) + Number(t.expires_in || 3600);
    session.changed = true;
  };
  if (!session.at || !(session.ax > Date.now() / 1000 + 60)) await fresh();
  const call = () => fetch(url, { ...init, headers: { ...(init.headers || {}), Authorization: `Bearer ${session.at}` } });
  let r = await call();
  if (r.status === 401) { await fresh(); r = await call(); }
  // Rate limits: 429, or 403 with a rate or quota reason. Up to 3 retries, honouring Retry-After,
  // else 1 s, 2 s, 4 s (the pattern inbox-zero and Zero use).
  for (let attempt = 0; attempt < 3 && await rateLimited(r); attempt++) {
    const wait = Math.min(8000, (Number(r.headers.get('retry-after')) || 2 ** attempt) * 1000);
    await new Promise(ok => setTimeout(ok, wait));
    r = await call();
  }
  return r;
}

async function rateLimited(r) {
  if (r.status === 429) return true;
  if (r.status !== 403) return false;
  const body = await r.clone().json().catch(() => ({}));
  return (body.error?.errors || []).some(e => /rateLimitExceeded|userRateLimitExceeded|quotaExceeded/.test(e.reason || ''));
}

export async function gjson(session, url, init) {
  const r = await gfetch(session, url, init);
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(`${new URL(url).pathname} ${r.status}: ${j.error?.message || 'error'}`), { status: r.status });
  return j;
}
