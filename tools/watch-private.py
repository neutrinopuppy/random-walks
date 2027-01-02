#!/usr/bin/env python3
"""Run this next to `quarto preview` while writing a locked page.

A locked page's text lives in _private/ (see tools/lock.ts), and the live preview does not notice edits
there: it only watches the pages themselves. This notices for it. When a file in _private/ is saved, it
saves the page it belongs to again, with the same contents (for _private/essays/risk-model.md, or anything
in _private/essays/risk-model/, that is essays/risk-model.qmd), and the preview rebuilds that page.
If the browser does not refresh by itself, reload the tab.

    python3 tools/watch-private.py        (stop it with Ctrl-C)
"""
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PRIVATE = ROOT / "_private"

def page_for(path):
    rel = path.relative_to(PRIVATE)
    for stem in [rel.with_suffix("")] + list(rel.parents):    # the file's own page, then the folders it sits in
        page = ROOT / (str(stem) + ".qmd")
        if str(stem) != "." and page.is_file():
            return page
    return None

seen = {}
print("watching _private/ for edits")
while True:
    for f in PRIVATE.rglob("*"):
        if not f.is_file() or f.name.startswith("."):
            continue
        t = f.stat().st_mtime
        if f in seen and seen[f] != t:
            page = page_for(f)
            if page:
                page.write_bytes(page.read_bytes())            # same contents, new save time
                print(time.strftime("%H:%M:%S"), f.relative_to(ROOT), "changed: rebuilding", page.relative_to(ROOT))
        seen[f] = t
    time.sleep(0.5)
