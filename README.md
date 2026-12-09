# Boscon Space: landing site

Static site, no build step. Each page is a directory with an `index.html`, so `/jetbrains`, `/kotlin` and `/payload-box` resolve on Vercel (`cleanUrls`, `trailingSlash: false`) and on any plain static server alike. Links never carry `.html`:

- `/`: `index.html`, the landing page
- `/jetbrains`: `jetbrains/index.html`, HAB-1 presented to JetBrains (same structure and photography rules as the landing page)
- `/kotlin`: `kotlin/index.html`, the "Kotlin on the balloon" write-up. **Generated**: edit `../kapex/docs/07-kotlin-on-the-balloon.md` in the main repo, then run `python3 tools/build_kotlin_page.py` (needs `pip install markdown`). Styles in `css/doc.css`.
- `/payload-box`: `payload-box/index.html`, the interactive 3D payload case (self-contained, three.js inlined)
- `/hab-1-flight`: `hab-1-flight/index.html`, the public HAB-1 page with limited data: the 3D track with the readings of the moment, the two predictions and the re-run tracks, the simulation tables, 8 of the 411 LLM answers, the burst clip and 8 stills. No charts. It loads only its own files: data is in `hab-1-flight/data/*.js` as plain JS objects (`window.HAB1_FLIGHT`, `HAB1_ANSWERS`, `HAB1_STILLS`), **generated** by `hab1-launch/tools/make_public_page_data.py` in the main repo from the full, private flight page data (track every 10 s, positions to 4 decimals, no sensor text, no still positions), plus the what-if tracks for a burst at 25 and 30 km. The full data is only under `/hab-testing`, behind the PIN. The Mapbox token is not in git: `page.js` reads it from `/hab-1-flight/config.js`, which `middleware.js` serves (no PIN) from the Vercel variable `HAB_MAPBOX_TOKEN`
- `/pitch`: `pitch/index.html`, the investor deck (reveal.js 5.1 from cdnjs, styles in `pitch/pitch.css`, NASA public-domain photos self-hosted in `pitch/img/`). Arrow keys or swipe to move, `S` opens speaker notes, `F` goes full screen. The "Download PDF" button serves `pitch/boscon-space-pitch.pdf`, rendered from `/pitch?print-pdf` in headless Chromium (vector text, photos embedded as the original JPEGs). It is a static file: re-render it whenever a slide changes

- `/hab-testing`: internal pages behind a 6-digit PIN (Aditya, 2026-11-24): an index of 23 pages and 2 PDFs from HAB-1 (including the **full, private flight page**, allowed here only behind the PIN), HAB-2, the 3D case viewers and the ground station. **Generated**: `python3 tools/build_hab_testing.py` copies the pages from the main repo into `hab-testing/<slug>/`, adds a `<base>` per page, checks every relative link and em dashes. Rebuild after any source page changes. Not included by Aditya's choice: the fundraise deck, the DRDO and ISRO briefs, the restricted-area map
  - **The gate is `middleware.js`** (Vercel Routing Middleware), on the server, before the CDN cache: nothing under `/hab-testing` is sent without the PIN, data files included. `package.json` exists only to make it an ES module (`"type": "module"`); there are no dependencies
  - **Set in Vercel** (Project Settings, Environment Variables, Production): `HAB_TESTING_PIN` (6 digits) and `HAB_TESTING_SECRET` (32+ random characters). Without them `/hab-testing` answers 503. Changing either logs everyone out. Also `HAB_MAPBOX_TOKEN`: the HAB-1 page's Mapbox token, served as `/hab-testing/config.js` only after the PIN, so it is never in git (GitHub push protection rejected it in `hab1.js`); without it the page shows its map fallback
  - A right PIN sets an HttpOnly cookie for `/hab-testing`, 12 h; `/hab-testing/lock` clears it. A wrong PIN waits 1.5 s. **A 6-digit PIN has only 1,000,000 values, and the delay does not stop many attempts in parallel**: add a Vercel Firewall rate limit on `/hab-testing/unlock`, or use a longer PIN, if that matters
  - Tests: `node tools/test_gate.mjs` (20 checks; `--break` must fail). Local run with the gate: `node tools/dev_server.mjs` (port 8083, launch entry `website-gated`), test PIN from the git-ignored `.env.local`
  - `tools/` and `.env.local` are not deployed (`.vercelignore`)

- `/console`: a pointer to the **outreach console**, which runs as a **Google Apps Script web app** inside the boscon.space Workspace (Aditya, 2026-12-07: no Google Cloud project, the Cloud route hit a payment wall). The page redirects to the URL in its `CONSOLE_URL` constant, and says "not set up yet" while that is empty
  - **What it does** (three views): **Overview** tracks each teammate's conversations with founders and investors from their own @boscon.space account, both threads they started and threads an outside person started that they answered (automated mail excluded). Replied, Meeting, No reply yet, Bounced; Passed, Closed and Ignored set by hand; a follow-up list (a date you set, or no answer after 3/5/7/10 business days); notes; number cards (outbound threads only) and the outreach flow as a Sankey. **Calendar** shows every event on the default calendar (month grid and agenda), tagged when a guest is an outreach contact or an application's programme. **Applications** lists applications made through platforms, found only from confirmation emails ("thanks for applying"), with status moved on by later emails (Submitted, In progress, Accepted, Rejected; a rejection is checked before an acceptance); shared form services such as Typeform are never matched by domain. Wrong finds can be hidden. It never sends mail
  - **Source**: `apps-script/outreach/src` (`Code.js` server, `rules.js` the status rules, `console.js`/`console.css`/`index.html` the page). `node tools/build_apps_script.mjs` writes `apps-script/outreach/dist/`: `Code.js`, `Index.html`, `appsscript.json`, the three files the Apps Script project needs. `apps-script/` is not deployed to Vercel (`.vercelignore`)
  - **How status is decided** (`rules.js`): outreach = a thread whose first message is yours (your address, an alias, or the domain) to at least one outside address. Replied: a later message from outside the domain that is not automated (RFC 3834 `Auto-Submitted`, `Precedence` bulk/list/junk, `List-Id`/`List-Unsubscribe`, out-of-office subjects, noreply and mailer-daemon senders). Bounced: `X-Failed-Recipients`, a delivery-status report, or a mailer-daemon failure subject; "(Delay)" is not a bounce. Meeting: an event on your default calendar, from the start date to 180 days ahead, with the contact as a guest who did not decline. Automatic statuses only move forward; one set by hand is never overwritten. Modelled on twenty CRM and inbox-zero (AGPL, no code copied)
  - **Where data lives**: status as Gmail labels `Outreach/Waiting`, `/Replied`, `/Meeting`, `/Bounced`, `/Passed`, `/Closed`, `/Ignored` (only these are added or removed); notes in a Sheet "Boscon outreach console notes" made in each user's own Drive, its id in their own script properties. No database. The browser caches thread summaries in localStorage and re-reads only threads whose message count or last message time changed
  - **Access**: runs as the person using it, open to boscon.space accounts only (`appsscript.json`: `executeAs USER_ACCESSING`, `access DOMAIN`), and the server refuses any other address again. Scopes: `https://mail.google.com/` (GmailApp accepts no narrower scope; this grants full mailbox access, the code only reads and sets labels), `calendar.readonly`, `spreadsheets` (Sheets access as SpreadsheetApp requires), `userinfo.email`
  - **Quota**: Gmail read/write 50,000 per user per day on Workspace (Google, "Quotas for Google Services", read 2026-12-07; Google may change it). Each call is one script run, limited to 25 threads so it stays far inside the 6-minute run limit
  - **Set up, once** (not done yet; signed in as a @boscon.space account):
    1. `node tools/build_apps_script.mjs`
    2. script.google.com, New project, name it "Boscon Outreach Console"
    3. Paste `dist/Code.js` over the default `Code.gs`. Add an HTML file named exactly `Index` and paste `dist/Index.html`. Project Settings, tick "Show appsscript.json manifest file in editor", then paste `dist/appsscript.json` over it. Save
    4. Deploy, New deployment, type Web app. Check "Execute as: User accessing the web app" and "Who has access: Anyone within boscon.space". Deploy, approve the permissions, copy the URL ending in `/exec`
    5. Put that URL in `CONSOLE_URL` in `console/index.html`, commit, push. Teammates open boscon.space/console and approve once
    6. After a source change: build, paste again, then Deploy, Manage deployments, edit, Version "New version" (the URL stays the same)
  - Tests: `node tools/test_apps_script.mjs` (63 checks on the built `dist/Code.js` against fakes in `apps-script/outreach/demo-fakes.js`; `--break` turns off the domain check, the auto-reply filter and the formula guard and must fail). They test the console's logic, not Google's services. Local look with invented mail: launch entry `console-demo` (port 8082, serves `apps-script/outreach/demo/`)

Shared: `css/style.css`, `js/main.js`.

Live at https://boscon.space (Vercel, static). Serve locally:

```bash
npx --yes serve -l 8096 .
```

(`python3 -m http.server 8090 --directory .` works too; it answers `/payload-box` with a redirect to `/payload-box/`.)

CDN dependencies: Inter Tight and Inter (Google Fonts); GSAP 3.12 + ScrollTrigger (cdnjs); Lenis 1.1 (jsDelivr).
Photography is hot-linked from Unsplash (NASA and Unsplash contributors); download and self-host before production.

The page makes no numeric claims. Photography only: no drawn graphics, icons or illustrations.

Brand: the master lockup is `assets/brand/boscon-space-lockup.png`. `assets/logo-mark*.png` and `assets/wordmark*.png` are cut from it (white and colour, transparent); icons and `og.jpg` are derived from the same file.
