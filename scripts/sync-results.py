#!/usr/bin/env python3
"""Fetch and snapshot official JNTUA result notices, wherever their anchors occur in the page."""
import json
import re
import urllib.parse
import urllib.request
from html.parser import HTMLParser
from datetime import datetime, timezone

SOURCE = "https://www.jntuacep.ac.in/results/"
OUTPUT = "results-data.json"
ALLOWED = {"jntuacep.ac.in", "www.jntuacep.ac.in"}

class ArchiveParser(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.anchors = []
        self.anchor = None

    def handle_starttag(self, tag, attrs):
        if tag.lower() == "a":
            attrs = dict(attrs)
            self.anchor = {"href": attrs.get("href", ""), "text": []}

    def handle_data(self, data):
        if self.anchor:
            clean = " ".join(data.split())
            if clean:
                self.anchor["text"].append(clean)

    def handle_endtag(self, tag):
        if tag.lower() == "a" and self.anchor:
            self.anchors.append(self.anchor)
            self.anchor = None

def main():
    request = urllib.request.Request(SOURCE, headers={
        "User-Agent": "Mozilla/5.0 (compatible; JNTUA-Student-Hub-Results-Archive/1.0)",
        "Accept": "text/html,application/xhtml+xml"
    })
    with urllib.request.urlopen(request, timeout=35) as response:
        html = response.read().decode("utf-8", errors="replace")

    parser = ArchiveParser()
    parser.feed(html)
    notices, seen = [], set()
    for anchor in parser.anchors:
        title = " ".join(anchor["text"]).strip()
        if len(title) < 12 or len(title) > 300:
            continue
        absolute = urllib.parse.urljoin(SOURCE, anchor["href"])
        parsed = urllib.parse.urlparse(absolute)
        if parsed.scheme not in ("http", "https") or parsed.hostname not in ALLOWED:
            continue
        if parsed.path.lower().rstrip("/") != "/results/get-results":
            continue
        rid = (urllib.parse.parse_qs(parsed.query).get("rid") or [""])[0]
        if not re.fullmatch(r"r[a-z0-9_-]+", rid, re.I):
            continue
        absolute = "https://www.jntuacep.ac.in/results/get-results?rid=" + urllib.parse.quote(rid, safe="")
        key = (title, absolute)
        if key in seen:
            continue
        seen.add(key)
        notices.append({"title": title, "url": absolute, "order": len(notices)})

    if not notices:
        raise RuntimeError("No official result notices with validated individual result links were parsed; keeping existing snapshot.")
    payload = {
        "source": SOURCE,
        "updatedAt": datetime.now(timezone.utc).isoformat(),
        "noticeCount": len(notices),
        "notices": notices
    }
    with open(OUTPUT, "w", encoding="utf-8") as output:
        json.dump(payload, output, ensure_ascii=False, indent=2)
        output.write("\n")
    print(f"Saved {len(notices)} official result notices to {OUTPUT}")

if __name__ == "__main__":
    main()
