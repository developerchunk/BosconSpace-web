// GET /api/console/login: starts Google sign-in (authorization code flow with PKCE and a state cookie).
import { consoleConfig, seal, setCookie, STATE_COOKIE } from '../_lib/session.js';
import { authUrl } from '../_lib/google.js';
import { json, redirect, route } from '../_lib/http.js';

const b64u = b => btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

export async function GET(request) {
  const c = consoleConfig();
  if (!c.ok) return json({ error: 'console is not configured' }, 503);
  const state = b64u(crypto.getRandomValues(new Uint8Array(24)));
  const verifier = b64u(crypto.getRandomValues(new Uint8Array(48)));
  const challenge = b64u(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier))));
  const sealed = await seal(c.secret, { state, verifier, exp: Math.floor(Date.now() / 1000) + 600 });
  return redirect(authUrl(request, state, challenge), [setCookie(request, STATE_COOKIE, sealed, 600)]);
}

export default route({ GET });
