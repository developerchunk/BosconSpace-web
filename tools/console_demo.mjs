// Local demo of the outreach console with made-up mail, no Google account involved:
// starts tools/mock_google.mjs with example threads, then the site's dev server pointed at it.
//
//   node website/tools/console_demo.mjs [port]      then open http://localhost:<port>/console
//
// Every name and address here is invented (the .example domains cannot exist).
import { randomBytes } from 'node:crypto';
import { startMockGoogle } from './mock_google.mjs';

const ME = 'aditya@boscon.space';
const now = Date.now(), D = 86400000;
let n = 0;
const thread = (to, subject, steps) => {
  const id = (0x18c0000000000000n + BigInt(++n)).toString(16);
  return { id, historyId: String(1000 + n), messages: steps.map(([daysAgo, who, extra = {}], i) => ({
    id: `${id}m${i}`, internalDate: now - daysAgo * D,
    labelIds: who === 'me' ? ['SENT'] : ['INBOX'],
    snippet: extra.snippet || (who === 'me' ? 'Sharing a short note on Boscon Space: compute hosted in the stratosphere, then in orbit.' : ''),
    headers: { From: who === 'me' ? `Aditya Shinde <${ME}>` : who, To: who === 'me' ? to : ME, Subject: i ? `Re: ${subject}` : subject, ...(extra.headers || {}) },
  })) };
};
const threads = [
  thread('"Mehta, Riya" <riya@northstar-vc.example>', 'Boscon Space: pre-seed intro', [[21, 'me'], [18, 'Riya Mehta <riya@northstar-vc.example>', { snippet: 'Thanks Aditya, can you send the deck and a few times next week?' }], [17, 'me', { snippet: 'Deck attached. Tuesday or Wednesday afternoon both work.' }]]),
  thread('Arjun Rao <arjun@orbitfund.example>', 'Compute in the stratosphere', [[12, 'me']]),
  thread('Sana Iqbal <sana@deeptechangels.example>', 'HAB-1 flight data and next steps', [[9, 'me'], [8, 'Sana Iqbal <sana@deeptechangels.example>', { snippet: 'Interesting. Who else is on the round so far?' }]]),
  thread('ops@closedfund.example', 'Boscon Space: pre-seed intro', [[6, 'me'], [6, 'Mail Delivery Subsystem <mailer-daemon@googlemail.com>', { snippet: "Address not found. Your message wasn't delivered to ops@closedfund.example", headers: { Subject: 'Delivery Status Notification (Failure)', 'X-Failed-Recipients': 'ops@closedfund.example' } }]]),
  thread('Lena Park <lena@heliosventures.example>', 'Boscon Space x Helios', [[15, 'me'], [15, 'Lena Park <lena@heliosventures.example>', { snippet: 'I am out of office until 10 December with limited access to email.', headers: { 'Auto-Submitted': 'auto-replied', Subject: 'Automatic reply: Boscon Space x Helios' } }]]),
  thread('Vikram Das <vikram@founderstudio.example>', 'Founder to founder: power and heat at altitude', [[30, 'me'], [27, 'Vikram Das <vikram@founderstudio.example>', { snippet: 'Happy to share what we learned. Calendar invite sent.' }]]),
  thread('Maya Chen <maya@lowearth.example>', 'Boscon Space: pre-seed intro', [[3, 'me']]),
  thread('Tom Becker <tom@pragmacap.example>', 'Following up: Boscon Space', [[40, 'me'], [25, 'me'], [24, 'Tom Becker <tom@pragmacap.example>', { snippet: 'We are going to pass for now, too early for our fund. Keep us posted.' }]]),
];
const events = [{ status: 'confirmed', summary: 'Boscon Space x Founder Studio', start: { dateTime: new Date(now + 3 * D).toISOString() },
  attendees: [{ email: 'vikram@founderstudio.example', responseStatus: 'accepted' }, { email: ME }], organizer: { email: ME } }];

const g = await startMockGoogle({ email: ME, threads, events, claims: { name: 'Aditya (demo)' } });
Object.assign(process.env, { GOOGLE_TEST_ORIGIN: g.origin, GOOGLE_CLIENT_ID: 'test-client', GOOGLE_CLIENT_SECRET: 'demo',
  CONSOLE_SECRET: randomBytes(32).toString('hex'), CONSOLE_DOMAIN: 'boscon.space' });
delete process.env.VERCEL;
process.argv[2] ||= '8082';
await import('./dev_server.mjs');
console.log(`mock Google on ${g.origin}; demo console on http://localhost:${process.argv[2]}/console`);
