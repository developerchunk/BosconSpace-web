// GET /api/console/callback: Google returns here. Checks state, exchanges the code, checks the
// account is a verified @boscon.space one, then sets the encrypted session cookie.
import { consoleConfig, unseal, readCookie, setCookie, sessionCookie, STATE_COOKIE, SESSION_DAYS } from '../_lib/session.js';
import { exchangeCode, idClaims } from '../_lib/google.js';
import { redirect, route } from '../_lib/http.js';

const back = (request, error) => redirect(`/console?error=${encodeURIComponent(error)}`, [setCookie(request, STATE_COOKIE, '', 0)]);

export async function GET(request) {
  const c = consoleConfig();
  if (!c.ok) return new Response('console is not configured', { status: 503 });
  const url = new URL(request.url);
  if (url.searchParams.get('error')) return back(request, `Google: ${url.searchParams.get('error')}`);
  const st = await unseal(c.secret, readCookie(request, STATE_COOKIE));
  if (!st || !url.searchParams.get('state') || st.state !== url.searchParams.get('state')) return back(request, 'Sign-in expired. Try again.');
  let tokens;
  try { tokens = await exchangeCode(request, url.searchParams.get('code') || '', st.verifier); }
  catch (e) { console.error(e); return back(request, 'Google refused the sign-in code.'); }
  const who = idClaims(tokens.id_token);
  if (who.error) return back(request, who.error);
  if (!tokens.refresh_token) return back(request, 'Google sent no refresh token. Remove the app at myaccount.google.com/permissions and sign in again.');
  const now = Math.floor(Date.now() / 1000);
  const session = { email: who.email, name: who.name, rt: tokens.refresh_token, at: tokens.access_token,
    ax: now + Number(tokens.expires_in || 3600), exp: now + SESSION_DAYS * 86400 };
  return redirect('/console', [setCookie(request, STATE_COOKIE, '', 0), await sessionCookie(request, session)]);
}

export default route({ GET });
