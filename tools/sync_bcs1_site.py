#!/usr/bin/env python3
"""Copies the BCS-1 Mission Explorer (satellite/site/ in the BosconSpace repo) to website/hab-testing/bcs-1/, which the
/hab-testing PIN gate (website/middleware.js) covers, and rewrites the /hab-testing index so it lists the page.

    python3 website/tools/sync_bcs1_site.py      # after satellite/site changes (a rebuilt data/bundle.json, new figures)

build_hab_testing.py calls the same sync() when it rebuilds the whole of /hab-testing.

What the copy changes, and why:
- The page is served at /hab-testing/bcs-1 with no trailing slash (vercel.json: cleanUrls, trailingSlash false), where a relative
  URL resolves against /hab-testing/. index.html's own references (stylesheet, font, import map, app.js) are made absolute. No
  <base> is added: the site routes by #hash, and with a <base> every contents link would load the page again. Everything the
  modules load goes through import.meta.url (ctx.asset in core/app.js), so the modules need no change.
- noindex: a robots meta tag (vercel.json also sends X-Robots-Tag on /hab-testing/*). Nothing goes in sitemap.xml or llms.txt.
- vendor/three: only the files the site imports (the import closure from core/ and modules/), not the whole 23 MB tree.
- Not copied: the build and check scripts (*.py, *.mjs) and the notes (*.md).
- Links that leave satellite/site/ (the white paper, technical report and drawing set PDFs, and a docs/*.md note) are taken out
  of the copy, their labels kept as plain text. The PDFs name suppliers, and Aditya OKs supplier names before they are shared
  (asked 2026-12-08). He OK'd them behind the PIN the same day: PUBLISH_PDFS = True copies them to bcs-1/docs/ and links them
  there. The docs/*.md note stays out (a repo file, not a page).

Checks, exit 1 on any failure: every reference in index.html and every three.js import resolves to a copied file; no link
leaves the copy; the robots meta is there; no em dash in the copy.
"""
import json
import os
import re
import shutil
import sys

SITE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
REPO = os.path.dirname(SITE)
SRC = os.path.join(REPO, "satellite", "site")
SLUG = "bcs-1"
DST = os.path.join(SITE, "hab-testing", SLUG)
URL = f"/hab-testing/{SLUG}/"

PUBLISH_PDFS = True    # Aditya OK'd publishing them behind the PIN, 2026-12-08
PDFS = {   # link in the site -> file in the BosconSpace repo
    "../whitepaper/BCS-1-white-paper.pdf": "satellite/whitepaper/BCS-1-white-paper.pdf",
    "../report/BCS-1-technical-report.pdf": "satellite/report/BCS-1-technical-report.pdf",
    "../drawings/BCS-1-drawing-set.pdf": "satellite/drawings/BCS-1-drawing-set.pdf",
}
SKIP_EXT = {".py", ".mjs", ".md", ".pyc"}
TEXT_EXT = {".html", ".js", ".css", ".json", ".svg", ".txt"}

IMPORT_RE = [re.compile(r"""\b(?:import|export)\s[^'"`;]*?\bfrom\s*['"]([^'"]+)['"]"""),
             re.compile(r"""\bimport\s*['"]([^'"]+)['"]"""),
             re.compile(r"""\bimport\(\s*['"]([^'"]+)['"]\s*\)""")]


def rel(p):
    return os.path.relpath(p, SRC).replace(os.sep, "/")


def resolve(spec, importer):
    """A module specifier as a path relative to SRC, or None for one outside the site (node:fs and the like)."""
    if "${" in spec:
        return None
    spec = spec.split("?")[0]
    if spec == "three":
        return "vendor/three/three.module.js"
    if spec.startswith("three/addons/"):
        return "vendor/three/addons/" + spec[len("three/addons/"):]
    if spec.startswith(("./", "../")):
        return os.path.normpath(os.path.join(os.path.dirname(importer), spec)).replace(os.sep, "/")
    return None


def site_files():
    out = []
    for root, dirs, files in os.walk(SRC):
        dirs[:] = sorted(d for d in dirs if not d.startswith((".", "__")))
        for f in sorted(files):
            if f.startswith(".") or os.path.splitext(f)[1].lower() in SKIP_EXT:
                continue
            out.append(rel(os.path.join(root, f)))
    return out


def three_closure(files, bad):
    """The vendor/three files the site's own scripts import, directly or through other vendor files."""
    need, todo = set(), [f for f in files if f.endswith(".js") and not f.startswith("vendor/")]
    seen = set()
    while todo:
        f = todo.pop()
        if f in seen:
            continue
        seen.add(f)
        text = open(os.path.join(SRC, f), encoding="utf-8", errors="ignore").read()
        for rx in IMPORT_RE:
            for spec in rx.findall(text):
                r = resolve(spec, f)
                if r is None:
                    continue
                if not os.path.isfile(os.path.join(SRC, r)):
                    bad.append(f"{f}: import '{spec}' does not resolve to a file")
                    continue
                if r.startswith("vendor/three/"):
                    need.add(r)
                    todo.append(r)
    return need


def rewrite_index(text, bad):
    head = re.search(r"<head[^>]*>", text, re.I)
    if not head or re.search(r"<base\b", text, re.I):
        bad.append("index.html: no <head>, or it already has a <base>")
        return text
    text = text[:head.end()] + '\n<meta name="robots" content="noindex, nofollow">' + text[head.end():]

    # links that leave the site: the document PDFs (copied to docs/ once published, else the link is taken out)
    def doc(m):
        href = m.group(1)
        if PUBLISH_PDFS and href in PDFS:
            return m.group(0).replace(f'href="{href}"', f'href="{URL}docs/{os.path.basename(href)}"')
        return ""
    text, n = re.subn(r'\s*<a href="(\.\./[^"]+)"[^>]*>.*?</a>', doc, text)
    if n != len(PDFS):
        bad.append(f"index.html: expected {len(PDFS)} document links, found {n} (the source changed: update this script)")

    # the page's own references: absolute, so they hold at /hab-testing/bcs-1 without a trailing slash
    def own(m):
        attr, val = m.group(1), m.group(2)
        if re.match(r"(https?:|data:|mailto:|#|/)", val):
            return m.group(0)
        return f'{attr}="{URL}{val[2:] if val.startswith("./") else val}"'
    text = re.sub(r'\b(href|src)="([^"]*)"', own, text)

    im = re.search(r'(<script type="importmap">)(.*?)(</script>)', text, re.S)
    if not im:
        bad.append("index.html: no import map")
        return text
    imap = json.loads(im.group(2))
    for k, v in imap.get("imports", {}).items():
        if not re.match(r"(https?:|/)", v):
            imap["imports"][k] = URL + (v[2:] if v.startswith("./") else v)
    text = text[:im.start(2)] + json.dumps(imap, separators=(",", ":")) + text[im.end(2):]
    return text


def rewrite_overview(text, bad):
    """modules/overview.js: the byline's document links and a link to a note in satellite/docs/ leave the site."""
    pat = re.compile(r"el\('a', \{ href: '(\.\./[^']+)', target: '_blank', rel: 'noopener' \}, ('[^']*')\)")

    def sub(m):
        href, label = m.group(1), m.group(2)
        if PUBLISH_PDFS and href in PDFS:
            return m.group(0).replace(f"'{href}'", f"'{URL}docs/{os.path.basename(href)}'")
        return f"el('span', {{ title: 'not on this site' }}, {label})"
    text, n = pat.subn(sub, text)
    if n != len(PDFS) + 1:
        bad.append(f"modules/overview.js: expected {len(PDFS) + 1} links out of the site, found {n} (update this script)")
    if not PUBLISH_PDFS:
        text, n = re.subn(r"'Drawing set'\), ' \(PDF\)'", "'Drawing set'), ' (PDF, not on this site yet)'", text)
        if n != 1:
            bad.append("modules/overview.js: the ' (PDF)' after the document links was not found (update this script)")
    return text


def sync(write_index=True):
    """Copies satellite/site to hab-testing/bcs-1 and returns the list of problems found (empty when all checks pass)."""
    bad = []
    if not os.path.isfile(os.path.join(SRC, "index.html")):
        return [f"source not found: {SRC}/index.html"]
    files = site_files()
    vendor = three_closure(files, bad)
    keep = [f for f in files if not f.startswith("vendor/three/") or f in vendor]

    tmp = DST + ".tmp"
    if os.path.isdir(tmp):
        shutil.rmtree(tmp)
    for f in keep:
        d = os.path.join(tmp, f)
        os.makedirs(os.path.dirname(d), exist_ok=True)
        shutil.copy2(os.path.join(SRC, f), d)
    if PUBLISH_PDFS:
        os.makedirs(os.path.join(tmp, "docs"), exist_ok=True)
        for src in PDFS.values():
            shutil.copy2(os.path.join(REPO, src), os.path.join(tmp, "docs", os.path.basename(src)))

    p = os.path.join(tmp, "index.html")
    page = rewrite_index(open(p, encoding="utf-8").read(), bad)
    open(p, "w", encoding="utf-8").write(page)
    p = os.path.join(tmp, "modules", "overview.js")
    ov = rewrite_overview(open(p, encoding="utf-8").read(), bad)
    open(p, "w", encoding="utf-8").write(ov)

    # checks on the copy
    if '<meta name="robots" content="noindex, nofollow">' not in page:
        bad.append("index.html: robots noindex meta missing")
    refs = re.findall(r'\b(?:href|src)="([^"#?]+)', page)
    refs += list(json.loads(re.search(r'<script type="importmap">(.*?)</script>', page, re.S).group(1))["imports"].values())
    for r in refs:
        if re.match(r"(https?:|data:|mailto:)", r):
            continue
        if not r.startswith(URL):
            bad.append(f"index.html: reference outside {URL}: {r}")
        elif not r.endswith("/") and not os.path.isfile(os.path.join(tmp, r[len(URL):])):
            bad.append(f"index.html: {r} does not resolve to a copied file")
        elif r.endswith("/") and not os.path.isdir(os.path.join(tmp, r[len(URL):])):
            bad.append(f"index.html: import map folder {r} is missing")
    em = []
    for root, _, fs in os.walk(tmp):
        for f in fs:
            if os.path.splitext(f)[1] in TEXT_EXT:
                fp = os.path.join(root, f)
                t = open(fp, encoding="utf-8", errors="ignore").read()
                if chr(0x2014) in t:   # the em dash, by code point (project rule)
                    em.append(os.path.relpath(fp, tmp))
                if f.endswith((".js", ".html")) and re.search(r"""href[:=]\s*['"]\.\./""", t):
                    bad.append(f"{os.path.relpath(fp, tmp)}: a link still leaves the site (../)")
    bad += [f"em dash in {e}" for e in em]

    if bad:
        shutil.rmtree(tmp)
        return bad
    if os.path.isdir(DST):
        shutil.rmtree(DST)
    os.rename(tmp, DST)
    size = sum(os.path.getsize(os.path.join(r, f)) for r, _, fs in os.walk(DST) for f in fs)
    nfiles = sum(len(fs) for _, _, fs in os.walk(DST))
    print(f"/hab-testing/{SLUG}: {nfiles} files, {size / 1e6:.1f} MB ({len(vendor)} of the vendor/three files: the import closure)"
          f"; document PDFs {'copied to docs/' if PUBLISH_PDFS else 'not copied, links taken out'}")
    if write_index:
        sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
        import build_hab_testing
        open(os.path.join(SITE, "hab-testing", "index.html"), "w", encoding="utf-8").write(build_hab_testing.index_html())
        print("/hab-testing/index.html rewritten from build_hab_testing.MANIFEST")
    return bad


if __name__ == "__main__":
    problems = sync()
    for b in problems:
        print("    " + b)
    print(f"[{'PASS' if not problems else 'FAIL'}] BCS-1 copy: references resolve, no link leaves the copy, noindex, no em dash"
          + ("" if not problems else " (nothing was changed)"))
    sys.exit(1 if problems else 0)
