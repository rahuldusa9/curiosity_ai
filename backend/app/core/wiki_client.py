"""Wikipedia grounding client for fact-backed Discover & Knowledge fallback content.

Uses the public MediaWiki API without credentials. Strictly sanitizes URLs and
constructs engaging, detailed curiosity headlines rather than bare topic titles.
"""

from __future__ import annotations

import logging
import re
from dataclasses import dataclass
from typing import Any
from urllib.parse import quote

import httpx

logger = logging.getLogger(__name__)

SUPPORTED_LANGUAGES: dict[str, str] = {
    "en": "en",
    "es": "es",
    "fr": "fr",
    "de": "de",
    "hi": "hi",
    "ja": "ja",
}

_PAREN_ARTIFACT_RE = re.compile(r"\(\s*[;,:\-–—]*\s*[^)]{0,24}\)")
_MULTISPACE_RE = re.compile(r"\s+")
_MISSING_SPACE_AFTER_PERIOD_RE = re.compile(r"([.!?])([A-Z])")
_SENTENCE_SPLIT_RE = re.compile(r"(?<=[.!?])\s+")


def normalize_language(raw: str | None) -> str:
    clean = (raw or "en").strip().lower().split("-")[0]
    return SUPPORTED_LANGUAGES.get(clean, "en")


def clean_prose(text: str) -> str:
    if not text:
        return ""
    cleaned = _PAREN_ARTIFACT_RE.sub("", text)
    cleaned = cleaned.replace("  ", " ")
    cleaned = _MISSING_SPACE_AFTER_PERIOD_RE.sub(r"\1 \2", cleaned)
    cleaned = _MULTISPACE_RE.sub(" ", cleaned).strip()
    return cleaned


def split_sentences(text: str) -> list[str]:
    cleaned = clean_prose(text)
    if not cleaned:
        return []
    parts = [p.strip() for p in _SENTENCE_SPLIT_RE.split(cleaned) if len(p.strip()) >= 20]
    return parts


def build_curiosity_headline(title: str, extract: str) -> str:
    """Turn a topic name + intro extract into a detailed fact-driven curiosity headline."""
    clean_title = (title or "").strip()
    sentences = split_sentences(extract)
    if not sentences:
        return f"What makes {clean_title} worth understanding?" if clean_title else "A closer look"

    first = sentences[0].rstrip(".!?")
    # Avoid repeating empty/short lead-ins
    if len(first) <= 95:
        return first
    # Keep a meaningful clause ending cleanly at a word boundary
    clipped = first[:92].rsplit(" ", 1)[0].rstrip(",;:-–—")
    return f"{clipped}…"


@dataclass(frozen=True)
class WikiFactBundle:
    title: str
    extract: str
    sentences: list[str]
    headline: str
    source_url: str
    related_titles: list[str]
    language: str


async def fetch_wikipedia_facts(
    query: str,
    language: str = "en",
    *,
    timeout: float = 10.0,
) -> WikiFactBundle | None:
    """Search Wikipedia and return a clean grounded extract and related links."""
    lang = normalize_language(language)
    clean_query = " ".join((query or "").strip().split())
    if len(clean_query) < 2:
        return None

    api_url = f"https://{lang}.wikipedia.org/w/api.php"
    headers = {
        "User-Agent": (
            "CuriosityApp/2.0 (https://github.com/Pranati-Parandkar/curiosity_ai; "
            "curiosity-app@example.com) httpx/0.27"
        )
    }

    try:
        async with httpx.AsyncClient(timeout=timeout, headers=headers) as client:
            search_resp = await client.get(
                api_url,
                params={
                    "action": "query",
                    "list": "search",
                    "srsearch": clean_query,
                    "srlimit": 5,
                    "format": "json",
                    "utf8": 1,
                },
            )
            if search_resp.status_code != 200:
                return None
            search_hits = (
                search_resp.json().get("query", {}).get("search") or []
            )
            if not search_hits:
                return None

            best_title = str(search_hits[0].get("title") or "").strip()
            if not best_title:
                return None
            related_titles = [
                str(hit.get("title") or "").strip()
                for hit in search_hits[1:4]
                if hit.get("title")
            ]

            extract_resp = await client.get(
                api_url,
                params={
                    "action": "query",
                    "prop": "extracts",
                    "exintro": 1,
                    "explaintext": 1,
                    "redirects": 1,
                    "titles": best_title,
                    "format": "json",
                    "utf8": 1,
                },
            )
            if extract_resp.status_code != 200:
                return None
            pages: dict[str, Any] = (
                extract_resp.json().get("query", {}).get("pages") or {}
            )
            page_doc = next(iter(pages.values()), None)
            if not isinstance(page_doc, dict):
                return None
            raw_extract = str(page_doc.get("extract") or "").strip()
            if len(raw_extract) < 40:
                return None
            resolved_title = str(page_doc.get("title") or best_title).strip()
            cleaned = clean_prose(raw_extract)
            sentences = split_sentences(cleaned)
            source_url = (
                f"https://{lang}.wikipedia.org/wiki/{quote(resolved_title.replace(' ', '_'))}"
            )
            return WikiFactBundle(
                title=resolved_title,
                extract=cleaned,
                sentences=sentences,
                headline=build_curiosity_headline(resolved_title, cleaned),
                source_url=source_url,
                related_titles=related_titles,
                language=lang,
            )
    except (httpx.HTTPError, ValueError) as exc:
        logger.warning("Wikipedia lookup failed for %r: %s", clean_query, type(exc).__name__)
        return None
