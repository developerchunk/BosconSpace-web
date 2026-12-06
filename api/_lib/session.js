// Outreach console session: an AES-256-GCM encrypted, HttpOnly cookie. No database.
//
// The cookie holds the signed-in user's email and name, their Google refresh token and the current
// access token. It is encrypted (not only signed) because the refresh token is a credential: anyone
// holding it could read that mailbox. The key is derived from CONSOLE_SECRET (32+ characters,
// Vercel environment variable); changing the secret signs everyone out.
//
// Runs in both Vercel Routing Middleware and Node functions: Web Crypto only, no Node imports.

export const COOKIE = 'bcs_console';
export const STATE_COOKIE = 'bcs_console_oauth';
export const SESSION_DAYS = 14;
const enc = new TextEncoder();
const dec = new TextDecoder();

const b64u = bytes => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64u = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));

export function consoleConfig() {
  const c = {
    clientId: process.env.GOOGLE_CLIENT_ID || '',
    clientSecret: process.env.GOOGLE_CLIENT_SECRET || '',
    secret: process.env.CONSOLE_SECRET || '',
    domain: (process.env.CONSOLE_DOMAIN || 'boscon.space').toLowerCase(),
  };
  c.ok = Boolean(c.clientId && c.clientSecret && c.secret.length >= 32);
  return c;
}

async function key(secret, use) {
  const raw = await crypto.subtle.digest('SHA-256', enc.encode(`bcs-console-v1:${secret}`));
  return crypto.subtle.importKey('raw', raw, { name: 'AES-GCM' }, false, [use]);
}

export async function seal(secret, obj) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await key(secret, 'encrypt'),
    enc.encode(JSON.stringify(obj))));
  return `${b64u(iv)}.${b64u(ct)}`;
}

// Returns the object, or null for anything missing, tampered with, sealed with another secret, or expired.
export async function unseal(secret, value) {
  try {
    const [iv, ct] = String(value || '').split('.');
    if (!iv || !ct) return null;
    const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64u(iv) }, await key(secret, 'decrypt'), unb64u(ct));
    const obj = JSON.parse(dec.decode(pt));
    if (!obj || typeof obj.exp !== 'number' || obj.exp < Date.now() / 1000) return null;
    return obj;
  } catch { return null; }
}

export function readCookie(request, name) {
  for (const part of (request.headers.get('cookie') || '').split(';')) {
    const i = part.indexOf('=');
    if (i > 0 && part.slice(0, i).trim() === name) return part.slice(i + 1).trim();
  }
  return null;
}

// Secure is left off only for plain-http localhost, so the local dev server works in every browser.
export function setCookie(request, name, value, maxAge) {
  const secure = new URL(request.url).protocol === 'https:' ? '; Secure' : '';
  return `${name}=${value}; Path=/; Max-Age=${maxAge}; HttpOnly; SameSite=Lax${secure}`;
}

export async function getSession(request) {
  const c = consoleConfig();
  if (!c.ok) return null;
  const s = await unseal(c.secret, readCookie(request, COOKIE));
  // The domain is checked again on every request, so narrowing CONSOLE_DOMAIN takes effect at once.
  if (!s || typeof s.email !== 'string' || !s.email.toLowerCase().endsWith('@' + c.domain)) return null;
  return s;
}

export async function sessionCookie(request, session) {
  const c = consoleConfig();
  return setCookie(request, COOKIE, await seal(c.secret, session), Math.max(0, Math.floor(session.exp - Date.now() / 1000)));
}
