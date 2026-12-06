// The console's notes Sheet: one per user, in their own Drive, created by the console on first use.
// With the drive.file scope the console can see only files it created, so it finds its Sheet by an
// app property rather than by name, and cannot read any other file in Drive.
import { gjson, HOSTS } from './google.js';

export const COLUMNS = ['Thread ID', 'Contact', 'Email', 'Company', 'Type', 'Next step', 'Follow-up', 'Notes', 'Updated'];
const KEYS = ['threadId', 'contact', 'email', 'company', 'type', 'nextStep', 'followUp', 'notes', 'updated'];
const PROP = "appProperties has { key='bosconConsole' and value='notes-v1' } and trashed=false";
const RANGE = 'Outreach!A1:I';

export async function sheetId(session) {
  const found = await gjson(session, `${HOSTS.drive}/files?${new URLSearchParams({ q: PROP, fields: 'files(id)', spaces: 'drive' })}`);
  if (found.files?.length) return found.files[0].id;
  const f = await gjson(session, `${HOSTS.drive}/files`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: 'Boscon outreach console notes', mimeType: 'application/vnd.google-apps.spreadsheet',
      appProperties: { bosconConsole: 'notes-v1' } }),
  });
  await gjson(session, `${HOSTS.sheets}/spreadsheets/${f.id}:batchUpdate`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ requests: [{ updateSheetProperties: { properties: { sheetId: 0, title: 'Outreach', gridProperties: { frozenRowCount: 1 } }, fields: 'title,gridProperties.frozenRowCount' } }] }),
  });
  await gjson(session, `${HOSTS.sheets}/spreadsheets/${f.id}/values/${encodeURIComponent('Outreach!A1:I1')}?valueInputOption=RAW`, {
    method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ values: [COLUMNS] }),
  });
  return f.id;
}

export async function readNotes(session, id) {
  const v = await gjson(session, `${HOSTS.sheets}/spreadsheets/${id}/values/${encodeURIComponent(RANGE)}`);
  const rows = (v.values || []).slice(1);
  return rows.map((r, i) => ({ row: i + 2, ...Object.fromEntries(KEYS.map((k, j) => [k, r[j] || ''])) })).filter(n => n.threadId);
}

// Inserts or updates the row for one thread. Values are written RAW so nothing typed is run as a formula.
export async function writeNote(session, id, note) {
  const existing = (await readNotes(session, id)).find(n => n.threadId === note.threadId);
  const row = KEYS.map(k => k === 'updated' ? new Date().toISOString() : String(note[k] ?? existing?.[k] ?? '').slice(0, 5000));
  if (existing) {
    await gjson(session, `${HOSTS.sheets}/spreadsheets/${id}/values/${encodeURIComponent(`Outreach!A${existing.row}:I${existing.row}`)}?valueInputOption=RAW`, {
      method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ values: [row] }),
    });
  } else {
    await gjson(session, `${HOSTS.sheets}/spreadsheets/${id}/values/${encodeURIComponent(RANGE)}:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ values: [row] }),
    });
  }
  return Object.fromEntries(KEYS.map((k, j) => [k, row[j]]));
}
