"""Agent 4: Recommendation & Discover Card Synthesis Agent (LangGraph).

Workflow:
    load_context -> retrieve_candidates (catalog + live Wikipedia discovery)
        -> rank_diverse -> hydrate_cards (parallelized with strict length caps) -> END
"""

from __future__ import annotations

import asyncio
import secrets
from typing import Any

from langgraph.graph import END, StateGraph

from app.agents.state import RecommendationAgentState
from app.core.groq_client import GroqClient
from app.core.scoring import now_iso, rank_diverse_concepts
from app.core.taxonomy import resolve_palette_for_subject
from app.core.wiki_client import discover_fresh_wiki_topics, fetch_wikipedia_facts
from app.db.repositories import CuriosityRepository
from app.schemas.models import DiscoverCard

_DISCOVER_LENGTH_PROFILES: dict[str, dict[str, Any]] = {
    "concise": {
        "words": "35 to 55",
        "max_words": 60,
        "sentences": "2 short, punchy sentences",
        "wiki_slice": 2,
        "max_tokens": 280,
        "guidance": "Get straight to the single sharpest fact with zero filler.",
    },
    "balanced": {
        "words": "85 to 125",
        "max_words": 135,
        "sentences": "3 to 4 crisp sentences",
        "wiki_slice": 3,
        "max_tokens": 500,
        "guidance": "Explain the core mechanism clearly with one concrete analogy or example.",
    },
    "deep": {
        "words": "155 to 220",
        "max_words": 240,
        "sentences": "5 to 6 rich, detailed sentences",
        "wiki_slice": 6,
        "max_tokens": 780,
        "guidance": "Include deeper mechanics, historical or scientific context, nuance, and a memorable real-world implication.",
    },
}

_CARD_SYSTEM_PROMPT = """Write a vivid, genuinely fascinating curiosity card strictly as JSON:
{
  "headline": string (engaging specific fact or question, NEVER just the bare topic name),
  "body": string (match the requested word count and sentence count STRICTLY),
  "takeaway": string (1 short memorable insight),
  "related_concepts": [2 or 3 closely related terms]
}
Never reuse any heading from the avoid list. Write in the requested language."""


def _trim_to_word_budget(text: str, max_words: int) -> str:
    clean = " ".join((text or "").split())
    words = clean.split()
    if len(words) <= max_words:
        return clean
    truncated = " ".join(words[:max_words])
    # Prefer ending on a clean sentence boundary when possible
    for sep in (". ", "! ", "? "):
        idx = truncated.rfind(sep)
        if idx >= int(len(truncated) * 0.55):
            return truncated[: idx + 1].strip()
    return truncated.rstrip(",;:-—– ") + "…"


def _build_wiki_queries(name: str) -> list[str]:
    clean = " ".join(name.strip().split())
    if ":" in clean:
        base, angle = (part.strip() for part in clean.split(":", 1))
        queries = [f"{base} {angle}".strip(), base]
        return [q for q in dict.fromkeys(queries) if len(q) >= 2]
    return [clean] if len(clean) >= 2 else []


def build_recommendation_graph(
    repo: CuriosityRepository,
    groq: GroqClient,
    checkpointer: Any = None,
):
    def load_context(state: RecommendationAgentState) -> dict[str, Any]:
        user_id = state["user_id"]
        prefs = repo.get_preferences(user_id).model_dump()
        profile = repo.get_interest_profile(user_id)
        return {"preferences": prefs, "profile": profile}

    async def retrieve_candidates(state: RecommendationAgentState) -> dict[str, Any]:
        concepts, vector_scores = repo.fetch_concepts(limit=30)
        prefs = state.get("preferences") or {}
        profile = state.get("profile") or {}
        lang = str(prefs.get("language") or "en")
        limit = max(1, min(5, int(state.get("limit") or 5)))

        avoid_titles = {
            *(str(h).strip().lower() for h in (state.get("avoid_headings") or []) if h),
            *(str(h).strip().lower() for h in (profile.get("recent_headings") or [])[-80:] if h),
        }

        # Filter unseen catalog items first
        unseen_catalog = [
            c
            for c in concepts
            if str(c.get("name") or "").strip().lower() not in avoid_titles
            and str(c.get("concept_id") or "") not in set(profile.get("exposed_concept_ids") or [])
        ]

        # Always blend in live Wikipedia discovery so the feed NEVER runs out or repeats
        # (and pull the full batch from Wikipedia once the 23-item catalog is exhausted!)
        explicit_interests = list(prefs.get("explicit_interests") or [])
        live_need = limit if (len(unseen_catalog) < limit or explicit_interests) else max(2, limit // 2)
        live_topics = await discover_fresh_wiki_topics(
            interests=explicit_interests,
            avoid_titles=avoid_titles,
            language=lang,
            limit=live_need,
        )
        live_nodes: list[dict[str, Any]] = []
        for item in live_topics:
            slug = "".join(ch if ch.isalnum() else "_" for ch in item["title"].lower()).strip("_")[:60]
            live_nodes.append(
                {
                    "concept_id": f"wiki_{slug}_{secrets.token_hex(2)}",
                    "name": item["title"],
                    "subject": item["subject"],
                    "description": f"Discover key ideas behind {item['title']}.",
                    "related_concepts": [],
                    "difficulty": str(prefs.get("complexity") or "intermediate"),
                    "is_live_wiki": True,
                }
            )

        return {"concepts": [*live_nodes, *unseen_catalog], "vector_scores": vector_scores}

    def rank_diverse(state: RecommendationAgentState) -> dict[str, Any]:
        limit = max(1, min(5, int(state.get("limit") or 5)))
        profile = state.get("profile") or {}
        all_concepts = state.get("concepts") or []

        # Prioritize fresh live Wikipedia topics so users never hit the same 23-concept loop
        live_items = [c for c in all_concepts if c.get("is_live_wiki")]
        catalog_items = [c for c in all_concepts if not c.get("is_live_wiki")]

        if len(live_items) >= limit:
            return {"ranked_concepts": live_items[:limit]}

        remaining = limit - len(live_items)
        ranked_catalog = (
            rank_diverse_concepts(
                catalog_items,
                state.get("preferences") or {},
                profile,
                remaining,
                vector_scores=state.get("vector_scores") or {},
            )
            if catalog_items
            else []
        )
        return {"ranked_concepts": [*live_items, *ranked_catalog][:limit]}

    async def _hydrate_single_card(
        concept: dict[str, Any],
        *,
        lang: str,
        difficulty: str,
        preferred_length: str,
        avoid_hint: str,
    ) -> dict[str, Any]:
        length_key = preferred_length if preferred_length in _DISCOVER_LENGTH_PROFILES else "balanced"
        lp = _DISCOVER_LENGTH_PROFILES[length_key]
        max_words = int(lp["max_words"])

        name = str(concept.get("name") or "Curiosity")
        subject = str(concept.get("subject") or "General Knowledge")
        desc = str(concept.get("description") or "")
        palette = resolve_palette_for_subject(subject)

        wiki = None
        for q in _build_wiki_queries(name):
            wiki = await fetch_wikipedia_facts(
                q,
                lang,
                full_extract=(length_key == "deep"),
            )
            if wiki is not None:
                break

        wiki_slice = int(lp["wiki_slice"])
        headline = wiki.headline if wiki else name
        raw_body = " ".join(wiki.sentences[:wiki_slice]) if wiki and wiki.sentences else desc
        body = _trim_to_word_budget(raw_body, max_words)
        takeaway = (
            _trim_to_word_budget(wiki.sentences[wiki_slice], 28)
            if length_key != "concise" and wiki and len(wiki.sentences) > wiki_slice
            else ""
        )
        related = (
            wiki.related_titles[:3]
            if wiki and wiki.related_titles
            else list(concept.get("related_concepts") or [])[:3]
        )
        model_used = "wikipedia-grounded"

        if groq.configured:
            draft, used = await groq.complete_json(
                system_prompt=_CARD_SYSTEM_PROMPT,
                user_prompt=(
                    f"Concept: {name}\nSubject: {subject}\nLanguage: {lang}\n"
                    f"Difficulty: {difficulty}\n"
                    f"Preferred length: {length_key}\n"
                    f"STRICT LENGTH REQUIREMENT: body MUST be {lp['sentences']} ({lp['words']} words MAX {max_words}). "
                    f"{lp['guidance']}\n"
                    f"Facts: {(wiki.extract if wiki else desc)[:2400]}"
                    f"{avoid_hint}"
                ),
                temperature=0.65,
                max_tokens=int(lp["max_tokens"]),
                max_attempts_per_model=1,
            )
            if isinstance(draft, dict) and draft.get("headline") and draft.get("body"):
                headline = str(draft["headline"]).strip()
                body = _trim_to_word_budget(str(draft["body"]).strip(), max_words)
                if length_key == "concise":
                    takeaway = ""
                else:
                    raw_takeaway = str(draft.get("takeaway") or takeaway).strip()
                    takeaway = _trim_to_word_budget(raw_takeaway, 32) if raw_takeaway else ""
                if isinstance(draft.get("related_concepts"), list) and draft["related_concepts"]:
                    related = [str(r).strip() for r in draft["related_concepts"][:3] if str(r).strip()]
                model_used = used or "groq"

        blocks: list[dict[str, Any]] = [
            {"type": "heading", "text": headline, "eyebrow": subject},
            {"type": "paragraph", "text": body},
        ]
        if takeaway:
            blocks.append({"type": "highlight", "label": "Key insight", "text": takeaway})

        wc = sum(len(str(b.get("text") or "").split()) for b in blocks)
        return DiscoverCard(
            content_id=f"cnt_{secrets.token_hex(6)}",
            concept_id=str(concept.get("concept_id") or f"c_{secrets.token_hex(4)}"),
            concept=name,
            subject=subject,
            difficulty=difficulty if difficulty in {"beginner", "intermediate", "advanced"} else "intermediate",
            language=lang,
            summary_blurb=body[:180],
            design={
                "palette": palette,
                "composition": "editorial",
                "heading_scale": "medium",
                "density": "compact" if length_key == "concise" else "balanced",
                "accent_emphasis": "editorial",
            },
            blocks=blocks,
            related_concepts=related,
            word_count=wc,
            estimated_read_seconds=max(15, round(wc / 3.4)),
            generation_model=model_used,
            created_at=now_iso(),
        ).model_dump()

    async def hydrate_cards(state: RecommendationAgentState) -> dict[str, Any]:
        prefs = state.get("preferences") or {}
        profile = dict(state.get("profile") or {})
        lang = str(prefs.get("language") or "en")
        difficulty = str(prefs.get("complexity") or "intermediate")
        preferred_length = str(prefs.get("preferred_length") or "balanced")
        ranked = state.get("ranked_concepts") or []

        avoid_items = list(dict.fromkeys([
            *(state.get("avoid_headings") or []),
            *(profile.get("recent_headings") or [])[-12:],
        ]))[-15:]
        avoid_hint = f"\nAvoid repeating: {'; '.join(avoid_items)}" if avoid_items else ""

        cards = list(
            await asyncio.gather(
                *[
                    _hydrate_single_card(
                        concept,
                        lang=lang,
                        difficulty=difficulty,
                        preferred_length=preferred_length,
                        avoid_hint=avoid_hint,
                    )
                    for concept in ranked
                ]
            )
        )

        # Persist recent headings, recent concepts, and exposed IDs to prevent repetition.
        if cards:
            headings = list(profile.get("recent_headings") or [])
            headings.extend(str(c["concept"]) for c in cards)
            profile["recent_headings"] = headings[-200:]

            recent_concepts = list(profile.get("recent_concepts") or [])
            exposed = list(profile.get("exposed_concept_ids") or [])
            for c in cards:
                cid = str(c.get("concept_id") or "").strip()
                if not cid:
                    continue
                if cid in recent_concepts:
                    recent_concepts.remove(cid)
                recent_concepts.append(cid)
                if cid not in exposed:
                    exposed.append(cid)
            profile["recent_concepts"] = recent_concepts[-100:]
            profile["exposed_concept_ids"] = exposed[-500:]

            repo.save_interest_profile(state["user_id"], profile)

        return {"cards": cards}

    graph = StateGraph(RecommendationAgentState)
    graph.add_node("load_context", load_context)
    graph.add_node("retrieve_candidates", retrieve_candidates)
    graph.add_node("rank_diverse", rank_diverse)
    graph.add_node("hydrate_cards", hydrate_cards)

    graph.set_entry_point("load_context")
    graph.add_edge("load_context", "retrieve_candidates")
    graph.add_edge("retrieve_candidates", "rank_diverse")
    graph.add_edge("rank_diverse", "hydrate_cards")
    graph.add_edge("hydrate_cards", END)

    return graph.compile(checkpointer=checkpointer)
