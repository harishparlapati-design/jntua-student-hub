#!/usr/bin/env python3
"""Fetch and snapshot every notice linked from the official JNTUACEP results archive."""
import json
import os
import sys
import urllib.parse
import urllib.request
from html.parser import HTMLParser
from datetime import datetime, timezone

SOURCE = "https://www.jntuacep.ac.in/results/"
OUTPUT = "results-data.json"
ALLOWED = {"jntuacep.ac.in", "www.jntuacep.ac.in"}

class ArchiveParser(HTMLParser):
    def __init__(self):
        super().__init__()
        self.rows = []
        self.row = None
        self.anchor = None
    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if tag == "tr":
            self.row = {"text": [], "links": []}
        elif tag == "a" and self.row is not None:
            self.anchor = {"href": attrs.get("href", ""), "text": []}
    def handle_data(self, data):
        if self.row is not None:
            clean = " ".join(data.split())
            if clean:
                self.row["text"].append(clean)
            if self.anchor is not None and clean:
                self.anchor["text"].append(clean)
    def handle_endtag(self, tag):
        if tag == "a" and self.row is not None and self.anchor is not None:
            self.row["links"].append(self.anchor)
            self.anchor = None
        elif tag == "tr" and self.row is not None:
            self.rows.append(self.row)
            self.row = None

def main():
    req = urllib.request.Request(SOURCE, headers={
        "User-Agent": "JNTUA-Student-Hub-Results-Archive/1.0 (scheduled public archive index)",
        "Accept": "text/html,application/xhtml+xml"
    })
    with urllib.request.urlopen(req, timeout=35) as response:
        html = response.read().decode("utf-8", errors="replace")
    parser = ArchiveParser()
    parser.feed(html)
    notices = []
    seen = set()
    for row in parser.rows:
        for link in row["links"]:
            title = " ".join(link["text"]).strip()
            if len(title) < 12:
                continue
            absolute = urllib.parse.urljoin(SOURCE, link["href"])
            parsed = urllib.parse.urlparse(absolute)
            if parsed.scheme not in ("http", "https") or parsed.hostname not in ALLOWED:
                continue
            if parsed.path.lower().rstrip("/") != "/results/get-results" or not (urllib.parse.parse_qs(parsed.query).get("rid") or [""])[0]:
                continue
            absolute = urllib.parse.urlunparse(("https", parsed.netloc, parsed.path, "", parsed.query, ""))
            key = (title, absolute)
            if key in seen:
                continue
            seen.add(key)
            notices.append({"title": title, "url": absolute, "order": len(notices)})
    if not notices:
        raise RuntimeError("No official result notices with official result links were parsed; keeping existing snapshot.")
    payload = {
        "source": SOURCE,
        "updatedAt": datetime.now(timezone.utc).isoformat(),
        "noticeCount": len(notices),
        "notices": notices
    }
    with open(OUTPUT, "w", encoding="utf-8") as f:
        json.dump(payload, f, ensure_ascii=False, indent=2)
        f.write("\n")
    print(f"Saved {len(notices)} official result notices to {OUTPUT}")

if __name__ == "__main__":
    main()
