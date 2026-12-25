"""Wikipedia grounding client for fact-backed Discover & Knowledge fallback content.

Uses the public MediaWiki API without credentials. Strictly sanitizes URLs and
constructs engaging, detailed curiosity headlines rather than bare topic titles.
"""

from __future__ import annotations

import logging
import re
import secrets
from dataclasses import dataclass
from typing import Any
from urllib.parse import quote

import httpx

logger = logging.getLogger(__name__)

_WIKI_HEADERS = {
    "User-Agent": (
        "CuriosityApp/2.0 (https://github.com/rahuldusa9/curiosity_ai; "
        "curiosity-app@example.com) httpx/0.27"
    )
}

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
    full_extract: bool = False,
) -> WikiFactBundle | None:
    """Search Wikipedia and return a clean grounded extract and related links."""
    lang = normalize_language(language)
    clean_query = " ".join((query or "").strip().split())
    if len(clean_query) < 2:
        return None

    api_url = f"https://{lang}.wikipedia.org/w/api.php"
    headers = _WIKI_HEADERS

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

            extract_params: dict[str, Any] = {
                "action": "query",
                "prop": "extracts",
                "explaintext": 1,
                "redirects": 1,
                "titles": best_title,
                "format": "json",
                "utf8": 1,
            }
            if full_extract:
                extract_params["exchars"] = 3500
            else:
                extract_params["exintro"] = 1
            extract_resp = await client.get(api_url, params=extract_params)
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


async def discover_fresh_wiki_topics(
    *,
    interests: list[str] | None = None,
    avoid_titles: set[str] | None = None,
    language: str = "en",
    limit: int = 5,
    timeout: float = 10.0,
) -> list[dict[str, str]]:
    """Fetch fresh, unseen Wikipedia article titles tailored to interests + randomness."""
    lang = normalize_language(language)
    api_url = f"https://{lang}.wikipedia.org/w/api.php"
    avoid = {t.strip().lower() for t in (avoid_titles or set()) if t and t.strip()}
    clean_interests = [s.strip() for s in (interests or []) if len(s.strip()) >= 2]
    results: list[dict[str, str]] = []
    seen_lower: set[str] = set()

    def _add(title: str, subject: str) -> None:
        clean_title = title.strip()
        if not clean_title or len(clean_title) < 3:
            return
        low = clean_title.lower()
        if low in avoid or low in seen_lower:
            return
        # Skip list/disambiguation/index pages
        if low.startswith(("list of ", "index of ", "outline of ", "category:", "template:")):
            return
        if "(disambiguation)" in low:
            return
        seen_lower.add(low)
        results.append({"title": clean_title, "subject": subject})

    try:
        async with httpx.AsyncClient(timeout=timeout, headers=_WIKI_HEADERS) as client:
            # 1. Search Wikipedia with a random offset for each explicit interest (up to 2)
            if clean_interests:
                picked_interests = list(clean_interests)
                secrets.SystemRandom().shuffle(picked_interests)
                for interest in picked_interests[:2]:
                    offset = secrets.randbelow(40)
                    resp = await client.get(
                        api_url,
                        params={
                            "action": "query",
                            "list": "search",
                            "srsearch": interest,
                            "srlimit": 12,
                            "sroffset": offset,
                            "format": "json",
                            "utf8": 1,
                        },
                    )
                    if resp.status_code == 200:
                        hits = resp.json().get("query", {}).get("search") or []
                        secrets.SystemRandom().shuffle(hits)
                        for hit in hits:
                            if len(results) >= limit:
                                break
                            _add(str(hit.get("title") or ""), interest)
                    if len(results) >= limit:
                        break

            # 2. Fill remaining slots with fresh random Wikipedia articles
            if len(results) < limit:
                need = max(8, (limit - len(results)) * 3)
                rand_resp = await client.get(
                    api_url,
                    params={
                        "action": "query",
                        "list": "random",
                        "rnnamespace": 0,
                        "rnlimit": min(20, need),
                        "format": "json",
                        "utf8": 1,
                    },
                )
                if rand_resp.status_code == 200:
                    pages = rand_resp.json().get("query", {}).get("random") or []
                    for page in pages:
                        if len(results) >= limit:
                            break
                        _add(str(page.get("title") or ""), "General Knowledge")
    except (httpx.HTTPError, ValueError) as exc:
        logger.warning("Wikipedia discovery failed: %s", type(exc).__name__)

    return results[:limit]
