#!/usr/bin/env python3
"""Dependency-free checks for the static app's metadata and release version."""

from __future__ import annotations

import json
import re
import sys
from collections import Counter
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import unquote, urlsplit

ROOT = Path(__file__).resolve().parents[1]
HTML_PATH = ROOT / "index.html"
HTML = HTML_PATH.read_text(encoding="utf-8")
ERRORS: list[str] = []


class PageAudit(HTMLParser):
    def __init__(self) -> None:
        super().__init__(convert_charrefs=True)
        self.ids: list[str] = []
        self.links: list[tuple[str, str]] = []
        self.meta: dict[str, str] = {}
        self.canonical: str | None = None
        self.noscript = False
        self.jsonld_parts: list[str] = []
        self.in_jsonld = False

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        values = dict(attrs)
        if values.get("id"):
            self.ids.append(values["id"] or "")
        if tag in {"a", "link", "script", "img", "source", "video", "audio"}:
            for attr in ("href", "src", "poster"):
                value = values.get(attr)
                if value:
                    self.links.append((tag, value))
        if tag == "meta" and values.get("name"):
            self.meta[values["name"].lower()] = values.get("content") or ""
        if tag == "link" and "canonical" in (values.get("rel") or "").lower().split():
            self.canonical = values.get("href")
        if tag == "noscript":
            self.noscript = True
        if tag == "script" and values.get("type") == "application/ld+json":
            self.in_jsonld = True

    def handle_endtag(self, tag: str) -> None:
        if tag == "script" and self.in_jsonld:
            self.in_jsonld = False

    def handle_data(self, data: str) -> None:
        if self.in_jsonld:
            self.jsonld_parts.append(data)


def error(message: str) -> None:
    ERRORS.append(message)


audit = PageAudit()
audit.feed(HTML)
audit.close()

for duplicate, count in Counter(audit.ids).items():
    if count > 1:
        error(f"duplicate DOM id {duplicate!r} appears {count} times")

if audit.canonical != "https://paint.jas.black/":
    error("index.html must declare https://paint.jas.black/ as its canonical URL")
if audit.meta.get("robots", "").lower() != "index,follow":
    error('index.html must declare <meta name="robots" content="index,follow">')
if not audit.noscript:
    error("index.html must provide a <noscript> fallback")
if "service-worker.js" not in HTML:
    error("index.html must register service-worker.js")

try:
    json.loads((ROOT / "site.webmanifest").read_text(encoding="utf-8"))
except (OSError, json.JSONDecodeError) as exc:
    error(f"site.webmanifest is not valid JSON: {exc}")

if audit.jsonld_parts:
    try:
        json.loads("".join(audit.jsonld_parts))
    except json.JSONDecodeError as exc:
        error(f"JSON-LD is not valid JSON: {exc}")
else:
    error("index.html must include SoftwareApplication JSON-LD")

# Check locally referenced markup assets without interpreting JavaScript templates.
for tag, reference in audit.links:
    parsed = urlsplit(reference)
    if parsed.scheme or parsed.netloc or not parsed.path:
        continue
    target_path = unquote(parsed.path)
    if target_path.startswith("/"):
        target = ROOT / target_path.lstrip("/")
    else:
        target = ROOT / target_path
    try:
        target.resolve().relative_to(ROOT.resolve())
    except ValueError:
        error(f"local {tag} reference escapes the repository: {reference!r}")
        continue
    if not target.exists():
        error(f"local {tag} reference does not exist: {reference!r}")

try:
    version = (ROOT / "VERSION").read_text(encoding="utf-8").strip()
except OSError as exc:
    error(f"cannot read VERSION: {exc}")
    version = ""

app_version = re.search(r"\bAPP_VERSION\s*=\s*['\"]([^'\"]+)['\"]", HTML)
readme_version = re.search(r"(?m)^Version\s+(\S+)", (ROOT / "README.md").read_text(encoding="utf-8"))
viewer_version = re.search(r"import\(['\"]\./viewer3d\.js\?v=([^'\"]+)['\"]\)", HTML)
for label, found in (("index.html APP_VERSION", app_version), ("README.md", readme_version), ("viewer3d.js URL", viewer_version)):
    if not found:
        error(f"could not find version string in {label}")
    elif found.group(1) != version:
        error(f"{label} version {found.group(1)!r} does not match VERSION {version!r}")

changelog = ROOT / "CHANGELOG.md"
if not changelog.is_file() or "## Unreleased" not in changelog.read_text(encoding="utf-8"):
    error("CHANGELOG.md must exist and include an Unreleased section")

if ERRORS:
    print("Project checks failed:")
    for message in ERRORS:
        print(f"- {message}")
    sys.exit(1)

print(f"Project checks passed: {len(audit.ids)} unique page IDs; version {version}; local links and metadata OK.")
