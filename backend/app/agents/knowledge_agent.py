"""Agent 2: Knowledge Generation Agent (LangGraph).

Workflow:
    gather_facts -> synthesize_carousel -> validate_carousel
        -> (retry synthesize_carousel if invalid & attempts left)
        -> (grounded_fallback if Groq unavailable or retries exhausted)
        -> persist_carousel -> END
"""

from __future__ import annotations

import secrets
from typing import Any

from langgraph.graph import END, StateGraph
from pydantic import ValidationError

from app.agents.state import KnowledgeAgentState
from app.core.groq_client import GroqClient
from app.core.scoring import now_iso
from app.core.taxonomy import resolve_palette_for_subject
from app.core.wiki_client import fetch_wikipedia_facts
from app.db.repositories import CuriosityRepository
from app.schemas.models import CONTENT_BLOCK_TYPE_NAMES, KnowledgeCarousel

_PEDAGOGICAL_ROLES: tuple[str, ...] = (
    "hook",
    "core_intuition",
    "mechanism",
    "visual_model",
    "comparison",
    "worked_example",
    "history_context",
    "edge_cases",
    "real_world_impact",
    "synthesis",
)

_SYSTEM_PROMPT = f"""You are Curiosity's editorial knowledge architect.
Generate a deeply informative, richly written 10-page interactive magazine guide strictly as JSON matching:
{{
  "topic": string,
  "subject": string (concise accurate domain, never invent unrelated biology/science labels for non-science topics),
  "difficulty": "beginner" | "intermediate" | "advanced",
  "pages": [ exactly 10 objects: {{
    "page_index": 0..9,
    "page_title": string (vivid, specific title),
    "pedagogical_role": string (follow: hook, core_intuition, mechanism, visual_model, comparison, worked_example, history_context, edge_cases, real_world_impact, synthesis),
    "design": {{
      "palette": "ivory_charcoal" | "ivory_forest" | "deep_teal_mint" | "midnight_navy" | "sage_forest" | "burgundy_cream" | "amber_umber" | "indigo_lavender" | "graphite_cyan",
      "composition": "editorial" | "split_feature" | "comparison_board" | "data_brief" | "chronicle" | "theorem_sheet" | "concept_grid",
      "heading_scale": "display" | "large" | "medium" | "small",
      "density": "airy" | "balanced" | "compact",
      "accent_emphasis": "restrained" | "editorial" | "vivid"
    }},
    "blocks": [ 3 to 5 rich structured blocks ]
  }} ]
}}

EXACT block field schemas (use these EXACT property names — never use "content"):
- heading: {{"type":"heading","text":"...","eyebrow":"..."}}
- subheading: {{"type":"subheading","text":"..."}}
- paragraph: {{"type":"paragraph","text":"..."}}
- highlight: {{"type":"highlight","label":"...","text":"..."}}
- metric_callout: {{"type":"metric_callout","value":"...","label":"...","context":"..."}}
- ordered_list: {{"type":"ordered_list","title":"...","items":["...","..."]}}
- unordered_list: {{"type":"unordered_list","title":"...","items":["...","..."]}}
- comparison: {{"type":"comparison","title":"...","columns":[{{"heading":"...","body":"...","points":["..."]}},{{"heading":"...","body":"...","points":["..."]}}]}}
- example: {{"type":"example","title":"...","body":"...","takeaway":"..."}}
- timeline: {{"type":"timeline","title":"...","events":[{{"marker":"...","title":"...","detail":"..."}},{{"marker":"...","title":"...","detail":"..."}}]}}
- equation: {{"type":"equation","latex":"...","caption":"...","variables":[{{"symbol":"...","meaning":"..."}}]}}
- code: {{"type":"code","language":"...","code":"...","caption":"..."}}
- table: {{"type":"table","caption":"...","headers":["...","..."],"rows":[["...","..."]]}}
- process_flow: {{"type":"process_flow","title":"...","steps":[{{"title":"...","detail":"..."}},{{"title":"...","detail":"..."}}]}}
- grid: {{"type":"grid","columns":2,"items":[{{"title":"...","body":"...","tag":"..."}},{{"title":"...","body":"...","tag":"..."}}]}}
- summary: {{"type":"summary","title":"...","text":"..."}}

Content quality rules:
- Write 110 to 170 words of clear, specific, engaging prose PER PAGE (never 1-sentence stubs).
- Explain the "why" and "how" with concrete analogies, real numbers, worked walkthroughs, and edge cases.
- Vary block types across pages (include process_flow, comparison, example, timeline, grid, ordered_list, and equation/code/table where appropriate).
- Every paragraph block should be 2 to 4 substantive sentences."""


_VALID_PALETTES = {
    "ivory_charcoal",
    "ivory_forest",
    "deep_teal_mint",
    "midnight_navy",
    "sage_forest",
    "burgundy_cream",
    "amber_umber",
    "indigo_lavender",
    "graphite_cyan",
}
_VALID_COMPOSITIONS = {
    "editorial",
    "split_feature",
    "comparison_board",
    "data_brief",
    "chronicle",
    "theorem_sheet",
    "concept_grid",
}
_VALID_HEADING_SCALES = {"display", "large", "medium", "small"}
_VALID_DENSITIES = {"airy", "balanced", "compact"}
_VALID_ACCENTS = {"restrained", "editorial", "vivid"}


def _normalize_block(raw: Any) -> dict[str, Any] | None:
    if not isinstance(raw, dict):
        return None
    b = dict(raw)
    btype = str(b.get("type") or "").strip()
    if not btype or btype not in CONTENT_BLOCK_TYPE_NAMES:
        return None

    # Accept common LLM alias "content" -> "text" / "body"
    if btype in {"heading", "subheading", "paragraph", "highlight", "summary"}:
        if not b.get("text"):
            alt = b.get("content") or b.get("body") or b.get("value")
            if isinstance(alt, str) and alt.strip():
                b["text"] = alt.strip()
        if btype == "summary" and not str(b.get("title") or "").strip():
            b["title"] = "Key Takeaway"
        if not str(b.get("text") or "").strip():
            return None
    elif btype == "example":
        if not b.get("body"):
            alt = b.get("content") or b.get("text") or b.get("description")
            if isinstance(alt, str) and alt.strip():
                b["body"] = alt.strip()
        if not str(b.get("title") or "").strip():
            b["title"] = "Worked Example"
        if not str(b.get("body") or "").strip():
            return None
    elif btype in {"ordered_list", "unordered_list"}:
        items = b.get("items")
        if isinstance(items, list):
            clean_items = [str(i).strip() for i in items if str(i).strip()]
            if not clean_items:
                return None
            b["items"] = clean_items
    elif btype == "comparison":
        cols = b.get("columns")
        if isinstance(cols, list):
            norm_cols = []
            for c in cols[:3]:
                if not isinstance(c, dict):
                    continue
                heading = str(c.get("heading") or c.get("title") or "Perspective").strip()
                body = str(c.get("body") or c.get("text") or c.get("content") or "").strip()
                pts = [str(p).strip() for p in (c.get("points") or []) if str(p).strip()]
                if not body and pts:
                    body = pts[0]
                if heading and body:
                    norm_cols.append({"heading": heading, "body": body, "points": pts})
            if len(norm_cols) >= 2:
                b["columns"] = norm_cols
            else:
                return None
    elif btype == "process_flow":
        steps = b.get("steps")
        if isinstance(steps, list):
            norm_steps = []
            for s in steps:
                if isinstance(s, dict) and str(s.get("title") or "").strip():
                    norm_steps.append(
                        {
                            "title": str(s["title"]).strip(),
                            "detail": str(s.get("detail") or s.get("body") or "").strip() or None,
                        }
                    )
                elif isinstance(s, str) and s.strip():
                    norm_steps.append({"title": s.strip()})
            if len(norm_steps) >= 2:
                b["steps"] = norm_steps
            else:
                return None
    elif btype == "grid":
        if b.get("columns") not in (2, 3):
            b["columns"] = 2
        items = b.get("items")
        if isinstance(items, list):
            norm_items = []
            for it in items:
                if not isinstance(it, dict):
                    continue
                t = str(it.get("title") or "").strip()
                bd = str(it.get("body") or it.get("text") or it.get("content") or "").strip()
                if t and bd:
                    norm_items.append({"title": t, "body": bd, "tag": it.get("tag")})
            if len(norm_items) >= 2:
                b["items"] = norm_items
            else:
                return None
    elif btype == "timeline":
        events = b.get("events")
        if isinstance(events, list):
            norm_events = []
            for ev in events:
                if not isinstance(ev, dict):
                    continue
                m = str(ev.get("marker") or ev.get("date") or ev.get("step") or "").strip()
                t = str(ev.get("title") or "").strip()
                d = str(ev.get("detail") or ev.get("body") or ev.get("text") or "").strip()
                if m and t and d:
                    norm_events.append({"marker": m, "title": t, "detail": d})
            if len(norm_events) >= 2:
                b["events"] = norm_events
            else:
                return None

    return b


def _count_words(blocks: list[dict[str, Any]]) -> int:
    total = 0
    for block in blocks:
        for val in block.values():
            if isinstance(val, str):
                total += len(val.split())
            elif isinstance(val, list):
                for item in val:
                    if isinstance(item, str):
                        total += len(item.split())
                    elif isinstance(item, dict):
                        total += sum(len(str(v).split()) for v in item.values() if isinstance(v, str))
    return max(20, total)


def _infer_subject_fallback(topic: str, extract: str) -> str:
    combined = f"{topic} {extract}".lower()
    checks = (
        ("Artificial Intelligence", ("neural", "transformer", "machine learning", "artificial intelligence", "llm")),
        ("Computer Science", ("algorithm", "database", "compiler", "network", "encryption", "software", "hash")),
        ("Physics", ("quantum", "relativity", "gravity", "black hole", "thermodynamics", "photon", "neutron")),
        ("Mathematics", ("theorem", "equation", "prime", "probability", "calculus", "matrix", "fibonacci")),
        ("Biology", ("dna", "gene", "crispr", "cell", "protein", "evolution", "bacteria", "enzyme")),
        ("Economics", ("market", "inflation", "gdp", "trade", "fiscal", "monetary", "tariff", "equilibrium")),
        ("Psychology", ("cognitive", "memory", "behavior", "emotion", "bias", "perception", "dissonance")),
        ("History", ("empire", "century", "dynasty", "revolution", "treaty", "ancient", "war", "prime minister")),
        ("Philosophy", ("ethics", "epistemology", "stoic", "moral", "metaphysics", "rawls", "popper")),
    )
    for subject, keywords in checks:
        if any(kw in combined for kw in keywords):
            return subject
    return "General Knowledge"


_KNOWLEDGE_LENGTH_PROFILES: dict[str, dict[str, Any]] = {
    "concise": {
        "words": "55 to 85",
        "blocks": "2 to 3 tight, scannable",
        "sentences": "1 to 2 crisp sentences",
        "density": "compact",
        "max_tokens": 4200,
        "guidance": "Keep every slide snappy, direct, and easy to skim — cut filler and focus on the essential takeaway.",
    },
    "balanced": {
        "words": "110 to 150",
        "blocks": "3 to 4 varied",
        "sentences": "2 to 4 clear sentences",
        "density": "balanced",
        "max_tokens": 6000,
        "guidance": "Balance clarity and depth with concrete analogies, real numbers, and clear cause-and-effect.",
    },
    "deep": {
        "words": "170 to 230",
        "blocks": "4 to 6 richly detailed",
        "sentences": "3 to 5 thorough sentences",
        "density": "balanced",
        "max_tokens": 7500,
        "guidance": "Go deeply technical and nuanced: include formal mechanics, step-by-step derivations or worked examples, real-world constraints, trade-offs, and subtle edge cases on every slide.",
    },
}


def _length_profile(preferred_length: str | None) -> tuple[str, dict[str, Any]]:
    key = (preferred_length or "balanced").strip().lower()
    if key not in _KNOWLEDGE_LENGTH_PROFILES:
        key = "balanced"
    return key, _KNOWLEDGE_LENGTH_PROFILES[key]


def _build_grounded_fallback_carousel(
    *,
    topic: str,
    language: str,
    difficulty: str,
    preferred_length: str = "balanced",
    wiki: dict[str, Any] | None,
) -> dict[str, Any]:
    extract = (wiki or {}).get("extract") or ""
    sentences: list[str] = (wiki or {}).get("sentences") or []
    related: list[str] = (wiki or {}).get("related_titles") or []
    source_url = (wiki or {}).get("source_url") or ""
    title = (wiki or {}).get("title") or topic
    subject = _infer_subject_fallback(title, extract)
    palette = resolve_palette_for_subject(subject)

    if not sentences:
        sentences = [
            f"{title} connects foundational principles with observable real-world outcomes.",
            f"Understanding {title} starts by breaking its structure into clear causes, constraints, and feedback loops.",
            f"Comparing competing perspectives reveals why {title} continues to shape its field today.",
        ]

    length_key, lp = _length_profile(preferred_length)
    pages: list[dict[str, Any]] = []
    for idx in range(10):
        role = _PEDAGOGICAL_ROLES[idx]
        s_primary = sentences[idx % len(sentences)]
        s_secondary = sentences[(idx + 1) % len(sentences)]
        s_tertiary = sentences[(idx + 2) % len(sentences)]
        if length_key == "deep" and len(sentences) >= 3:
            body_text = f"{s_primary} {s_secondary} {s_tertiary}"
        elif length_key == "concise":
            body_text = s_primary
        else:
            body_text = f"{s_primary} {s_secondary}" if len(sentences) >= 2 else s_primary
        if idx == 0:
            blocks = [
                {"type": "heading", "text": (wiki or {}).get("headline") or title, "eyebrow": "Overview"},
                {"type": "paragraph", "text": body_text},
                {"type": "highlight", "label": "Why it matters", "text": s_secondary},
            ]
            page_title = f"Introducing {title}"
        elif idx == 4:
            blocks = [
                {"type": "heading", "text": "Key Contrast & Context"},
                {
                    "type": "comparison",
                    "columns": [
                        {"heading": "Core Mechanism", "body": s_primary, "points": [f"Focus: {title}"]},
                        {"heading": "Broader Effect", "body": s_secondary, "points": [f"Domain: {subject}"]},
                    ],
                },
            ]
            page_title = "Comparing Perspectives"
        elif idx == 9:
            summary_blocks: list[dict[str, Any]] = [
                {"type": "heading", "text": f"{title}: Key Takeaways"},
                {"type": "summary", "title": "Core Synthesis", "text": f"{s_primary} {s_secondary}"},
            ]
            if related:
                summary_blocks.append(
                    {"type": "unordered_list", "title": "Connected topics", "items": related[:4]}
                )
            if source_url:
                summary_blocks.append(
                    {"type": "paragraph", "text": f"Source: Wikipedia — {title}"}
                )
            blocks = summary_blocks
            page_title = "Summary & Connections"
        else:
            blocks = [
                {"type": "heading", "text": f"{title} — {role.replace('_', ' ').title()}"},
                {"type": "paragraph", "text": s_primary},
                {"type": "example", "title": "Closer look", "body": s_secondary},
            ]
            page_title = role.replace("_", " ").title()

        wc = _count_words(blocks)
        pages.append(
            {
                "page_index": idx,
                "page_title": page_title,
                "pedagogical_role": role,
                "design": {
                    "palette": palette,
                    "composition": "comparison_board" if idx == 4 else "editorial",
                    "heading_scale": "large" if idx == 0 else "medium",
                    "density": lp["density"],
                    "accent_emphasis": "editorial",
                },
                "blocks": blocks,
                "word_count": wc,
                "estimated_read_seconds": max(15, round(wc / 3.4)),
            }
        )

    return KnowledgeCarousel(
        carousel_id=f"car_{secrets.token_hex(8)}",
        topic=title,
        subject=subject,
        difficulty=difficulty if difficulty in {"beginner", "intermediate", "advanced"} else "intermediate",
        language=language,
        pages=pages,
        generation_model="wikipedia-grounded-fallback",
        created_at=now_iso(),
    ).model_dump()


def build_knowledge_graph(
    repo: CuriosityRepository,
    groq: GroqClient,
    checkpointer: Any = None,
):
    async def gather_facts(state: KnowledgeAgentState) -> dict[str, Any]:
        topic = state["topic"]
        language = state.get("language") or "en"
        bundle = await fetch_wikipedia_facts(topic, language)
        wiki_dict = (
            {
                "title": bundle.title,
                "extract": bundle.extract,
                "sentences": bundle.sentences,
                "headline": bundle.headline,
                "source_url": bundle.source_url,
                "related_titles": bundle.related_titles,
            }
            if bundle
            else None
        )
        return {"wiki_bundle": wiki_dict, "attempt": 0, "max_attempts": 2}

    async def synthesize_carousel(state: KnowledgeAgentState) -> dict[str, Any]:
        attempt = int(state.get("attempt") or 0) + 1
        if not groq.configured:
            return {"draft_payload": None, "model_used": None, "attempt": attempt}

        topic = state["topic"]
        language = state.get("language") or "en"
        difficulty = state.get("difficulty") or "intermediate"
        length_key, lp = _length_profile(state.get("preferred_length"))
        wiki = state.get("wiki_bundle")
        retry_hint = (
            f"\nPrevious output failed validation: {state['validation_error']}. Fix strictly."
            if state.get("validation_error")
            else ""
        )
        user_prompt = (
            f"Topic: {topic}\n"
            f"Language: {language}\n"
            f"Difficulty: {difficulty}\n"
            f"Preferred explanation length: {length_key}\n"
            f"STRICT LENGTH REQUIREMENT:\n"
            f"- Target {lp['words']} words PER PAGE across all 10 pages.\n"
            f"- Use {lp['blocks']} blocks per page.\n"
            f"- Every paragraph block should be {lp['sentences']}.\n"
            f"- Style: {lp['guidance']}\n"
            f"Verified Wikipedia context:\n{(wiki or {}).get('extract', '')[:4500]}"
            f"{retry_hint}"
        )
        draft, model_used = await groq.complete_json(
            system_prompt=_SYSTEM_PROMPT,
            user_prompt=user_prompt,
            temperature=0.45,
            max_tokens=lp["max_tokens"],
        )
        return {"draft_payload": draft, "model_used": model_used, "attempt": attempt}

    def validate_carousel(state: KnowledgeAgentState) -> dict[str, Any]:
        draft = state.get("draft_payload")
        if not isinstance(draft, dict):
            return {"validation_error": "Model returned no structured JSON payload."}
        raw_pages = draft.get("pages")
        if not isinstance(raw_pages, list) or len(raw_pages) != 10:
            return {"validation_error": "Expected exactly 10 pages."}

        from pydantic import TypeAdapter
        from app.schemas.models import ContentBlock

        block_adapter = TypeAdapter(ContentBlock)

        normalized_pages: list[dict[str, Any]] = []
        subject = str(draft.get("subject") or "General Knowledge").strip() or "General Knowledge"
        palette = resolve_palette_for_subject(subject)
        for idx, page in enumerate(raw_pages):
            if not isinstance(page, dict):
                return {"validation_error": f"Page {idx} is not an object."}
            raw_blocks = page.get("blocks")
            if not isinstance(raw_blocks, list):
                return {"validation_error": f"Page {idx} blocks is not a list."}

            valid_blocks: list[dict[str, Any]] = []
            for rb in raw_blocks:
                nb = _normalize_block(rb)
                if nb is None:
                    continue
                try:
                    validated_block = block_adapter.validate_python(nb)
                    valid_blocks.append(validated_block.model_dump())
                except ValidationError:
                    continue

            if not valid_blocks:
                return {"validation_error": f"Page {idx} had no valid content blocks."}

            wc = _count_words(valid_blocks)
            raw_design = dict(page.get("design") or {})
            design = {
                "palette": raw_design.get("palette") if raw_design.get("palette") in _VALID_PALETTES else palette,
                "composition": raw_design.get("composition") if raw_design.get("composition") in _VALID_COMPOSITIONS else "editorial",
                "heading_scale": raw_design.get("heading_scale") if raw_design.get("heading_scale") in _VALID_HEADING_SCALES else ("large" if idx == 0 else "medium"),
                "density": raw_design.get("density") if raw_design.get("density") in _VALID_DENSITIES else "balanced",
                "accent_emphasis": raw_design.get("accent_emphasis") if raw_design.get("accent_emphasis") in _VALID_ACCENTS else "editorial",
            }
            normalized_pages.append(
                {
                    "page_index": idx,
                    "page_title": str(page.get("page_title") or f"Section {idx + 1}"),
                    "pedagogical_role": str(page.get("pedagogical_role") or _PEDAGOGICAL_ROLES[idx]),
                    "design": design,
                    "blocks": valid_blocks,
                    "word_count": wc,
                    "estimated_read_seconds": max(20, round(wc / 3.4)),
                }
            )
        candidate = {
            "carousel_id": f"car_{secrets.token_hex(8)}",
            "topic": str(draft.get("topic") or state["topic"]),
            "subject": subject,
            "difficulty": state.get("difficulty") or "intermediate",
            "language": state.get("language") or "en",
            "pages": normalized_pages,
            "generation_model": str(state.get("model_used") or "groq"),
            "created_at": now_iso(),
        }
        try:
            validated = KnowledgeCarousel.model_validate(candidate)
            return {"carousel": validated.model_dump(), "validation_error": None}
        except ValidationError as exc:
            return {"validation_error": str(exc)[:400]}

    def route_after_validation(state: KnowledgeAgentState) -> str:
        if state.get("carousel"):
            return "persist"
        if groq.configured and int(state.get("attempt") or 0) < int(state.get("max_attempts") or 2):
            return "retry"
        return "fallback"

    def grounded_fallback(state: KnowledgeAgentState) -> dict[str, Any]:
        carousel = _build_grounded_fallback_carousel(
            topic=state["topic"],
            language=state.get("language") or "en",
            difficulty=state.get("difficulty") or "intermediate",
            preferred_length=state.get("preferred_length") or "balanced",
            wiki=state.get("wiki_bundle"),
        )
        return {"carousel": carousel}

    def persist_carousel(state: KnowledgeAgentState) -> dict[str, Any]:
        carousel = state.get("carousel")
        if carousel:
            repo.save_carousel(state["user_id"], carousel)
        return {}

    graph = StateGraph(KnowledgeAgentState)
    graph.add_node("gather_facts", gather_facts)
    graph.add_node("synthesize_carousel", synthesize_carousel)
    graph.add_node("validate_carousel", validate_carousel)
    graph.add_node("grounded_fallback", grounded_fallback)
    graph.add_node("persist_carousel", persist_carousel)

    graph.set_entry_point("gather_facts")
    graph.add_edge("gather_facts", "synthesize_carousel")
    graph.add_edge("synthesize_carousel", "validate_carousel")
    graph.add_conditional_edges(
        "validate_carousel",
        route_after_validation,
        {
            "persist": "persist_carousel",
            "retry": "synthesize_carousel",
            "fallback": "grounded_fallback",
        },
    )
    graph.add_edge("grounded_fallback", "persist_carousel")
    graph.add_edge("persist_carousel", END)

    return graph.compile(checkpointer=checkpointer)
