// GET /api/console/me: who is signed in (never returns tokens).
import { api, json, route } from '../_lib/http.js';

export const GET = api(async (request, s) => json({ email: s.email, name: s.name }));

export default route({ GET });
