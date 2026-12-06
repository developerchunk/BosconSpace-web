// GET  /api/console/notes          every note row, plus the Sheet's URL
// POST /api/console/notes {note}   insert or update one thread's note
import { api, json, route } from '../_lib/http.js';
import { sheetId, readNotes, writeNote } from '../_lib/sheet.js';

const url = id => `https://docs.google.com/spreadsheets/d/${id}/edit`;

export const GET = api(async (request, s) => {
  const id = await sheetId(s);
  return json({ sheetUrl: url(id), notes: await readNotes(s, id) });
});

export const POST = api(async (request, s) => {
  const { note } = await request.json().catch(() => ({}));
  if (!note || typeof note.threadId !== 'string' || !/^[0-9a-f]{6,24}$/.test(note.threadId)) return json({ error: 'bad threadId' }, 400);
  const id = await sheetId(s);
  return json({ sheetUrl: url(id), note: await writeNote(s, id, note) });
});

export default route({ GET, POST });
