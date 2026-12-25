"""Agent 4: Recommendation & Discover Card Synthesis Agent (LangGraph).

Workflow:
    load_context -> retrieve_candidates (Atlas Vector Search or catalog)
        -> rank_diverse -> hydrate_cards (parallelized with asyncio.gather) -> END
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
from app.core.wiki_client import fetch_wikipedia_facts
from app.db.repositories import CuriosityRepository
from app.schemas.models import DiscoverCard

_DISCOVER_LENGTH_PROFILES: dict[str, dict[str, Any]] = {
    "concise": {
        "words": "40 to 65",
        "sentences": "2 short, punchy sentences",
        "wiki_slice": 2,
        "max_tokens": 320,
        "guidance": "Get straight to the surprising fact with zero fluff.",
    },
    "balanced": {
        "words": "90 to 130",
        "sentences": "3 to 4 crisp sentences",
        "wiki_slice": 3,
        "max_tokens": 550,
        "guidance": "Explain the core mechanism clearly with one concrete analogy or example.",
    },
    "deep": {
        "words": "155 to 220",
        "sentences": "5 to 6 rich, detailed sentences",
        "wiki_slice": 5,
        "max_tokens": 800,
        "guidance": "Include deeper mechanics, historical or scientific context, nuance, and a memorable real-world implication.",
    },
}


_CARD_SYSTEM_PROMPT = """Write a vivid, genuinely fascinating curiosity card strictly as JSON:
{
  "headline": string (engaging specific fact or question, NEVER just the bare topic name),
  "body": string (match the requested word count and sentence count STRICTLY),
  "takeaway": string (1 memorable insight),
  "related_concepts": [2 or 3 closely related terms]
}
Never reuse any heading from the avoid list. Write in the requested language."""


def _build_custom_interest_concepts(
    explicit_interests: list[str],
    existing_concepts: list[dict[str, Any]],
) -> list[dict[str, Any]]:
    """Ensure user-added custom interests directly produce varied candidate topics."""
    existing_lower = {str(c.get("subject") or "").lower() for c in existing_concepts}
    custom_nodes: list[dict[str, Any]] = []
    for raw in explicit_interests:
        clean = " ".join(str(raw).strip().split())
        if len(clean) < 2 or clean.lower() in existing_lower:
            continue
        angles = (
            ("Foundations", f"How core principles of {clean} actually work in practice."),
            ("History", f"How {clean} evolved through turning points and discoveries."),
            ("Modern Impact", f"Where {clean} shapes everyday decisions and culture today."),
        )
        for idx, (label, desc) in enumerate(angles):
            slug = clean.lower().replace(" ", "_")
            custom_nodes.append(
                {
                    "concept_id": f"custom_{slug}_{idx}",
                    "name": f"{clean}: {label}",
                    "subject": clean,
                    "description": desc,
                    "related_concepts": [clean],
                    "difficulty": "intermediate",
                }
            )
    return custom_nodes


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

    def retrieve_candidates(state: RecommendationAgentState) -> dict[str, Any]:
        concepts, vector_scores = repo.fetch_concepts(limit=30)
        prefs = state.get("preferences") or {}
        custom = _build_custom_interest_concepts(prefs.get("explicit_interests") or [], concepts)
        return {"concepts": [*custom, *concepts], "vector_scores": vector_scores}

    def rank_diverse(state: RecommendationAgentState) -> dict[str, Any]:
        limit = max(1, min(5, int(state.get("limit") or 5)))
        profile = state.get("profile") or {}
        avoid_from_req = {h.strip().lower() for h in (state.get("avoid_headings") or []) if h.strip()}
        recent_from_prof = {
            h.strip().lower()
            for h in (profile.get("recent_headings") or [])[-20:]
            if isinstance(h, str) and h.strip()
        }
        avoid_all = avoid_from_req | recent_from_prof
        all_concepts = state.get("concepts") or []

        fresh_concepts = [
            c
            for c in all_concepts
            if str(c.get("name") or "").strip().lower() not in avoid_all
        ]
        # Fall back to avoiding only the current request list if the catalog cycle wraps around
        if len(fresh_concepts) < limit:
            fresh_concepts = [
                c
                for c in all_concepts
                if str(c.get("name") or "").strip().lower() not in avoid_from_req
            ] or all_concepts

        ranked = rank_diverse_concepts(
            fresh_concepts,
            state.get("preferences") or {},
            profile,
            limit,
            vector_scores=state.get("vector_scores") or {},
        )
        return {"ranked_concepts": ranked}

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
        name = str(concept.get("name") or "Curiosity")
        subject = str(concept.get("subject") or "General Knowledge")
        desc = str(concept.get("description") or "")
        palette = resolve_palette_for_subject(subject)

        wiki = None
        for q in _build_wiki_queries(name):
            wiki = await fetch_wikipedia_facts(q, lang)
            if wiki is not None:
                break

        wiki_slice = int(lp["wiki_slice"])
        headline = wiki.headline if wiki else name
        body = " ".join(wiki.sentences[:wiki_slice]) if wiki and wiki.sentences else desc
        takeaway = (
            wiki.sentences[wiki_slice]
            if wiki and len(wiki.sentences) > wiki_slice
            else (wiki.sentences[-1] if wiki and len(wiki.sentences) >= 2 else "")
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
                    f"STRICT LENGTH REQUIREMENT: body MUST be {lp['sentences']} ({lp['words']} words). "
                    f"{lp['guidance']}\n"
                    f"Facts: {(wiki.extract if wiki else desc)[:2400]}"
                    f"{avoid_hint}"
                ),
                temperature=0.65,
                max_tokens=int(lp["max_tokens"]),
            )
            if isinstance(draft, dict) and draft.get("headline") and draft.get("body"):
                headline = str(draft["headline"]).strip()
                body = str(draft["body"]).strip()
                takeaway = str(draft.get("takeaway") or takeaway).strip()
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
                "density": "balanced",
                "accent_emphasis": "editorial",
            },
            blocks=blocks,
            related_concepts=related,
            word_count=wc,
            estimated_read_seconds=max(20, round(wc / 3.4)),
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
            profile["recent_headings"] = headings[-80:]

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
            profile["recent_concepts"] = recent_concepts[-30:]
            profile["exposed_concept_ids"] = exposed[-300:]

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
