// POST /api/console/logout: clears the session cookie. (POST so a link on another site cannot sign you out.)
import { COOKIE, setCookie } from '../_lib/session.js';
import { redirect, route } from '../_lib/http.js';

export async function POST(request) {
  return redirect('/console', [setCookie(request, COOKIE, '', 0)]);
}

export default route({ POST });
