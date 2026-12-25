"""Interest scoring, short/long-term profile EMA updates, and diversity-aware MMR ranking.

Uses NumPy when installed (production backend environment) for vector cosine
similarity and batch scoring, with identical pure-math behavior for lightweight
unit tests in environments without third-party wheels.
"""

from __future__ import annotations

import math
import random
from datetime import datetime, timezone
from typing import Any, Sequence

try:
    import numpy as np  # type: ignore[import-not-found]
except ImportError:  # pragma: no cover - fallback only for stdlib-only checks
    np = None

_DIFFICULTY_MAP: dict[str, int] = {"beginner": 0, "intermediate": 1, "advanced": 2}


def now_iso() -> str:
    return datetime.now(timezone.utc).isoformat().replace("+00:00", "Z")


def compute_interaction_feedback(event: dict[str, Any]) -> tuple[float, float]:
    """Return (active_seconds, feedback_score) matching lib/server/ml.ts."""
    active_ms = max(0.0, float(event.get("active_ms") or 0.0))
    active_seconds = active_ms / 1000.0
    estimated_secs = max(10.0, float(event.get("estimated_read_seconds") or 45.0))
    scroll_depth = max(0.0, min(1.0, float(event.get("scroll_depth") or 0.0)))
    event_type = str(event.get("event_type") or "dwell")
    is_revisit = bool(event.get("is_revisit")) or event_type == "revisit"
    is_quick_skip = event_type == "quick_skip" or (
        active_seconds < 2.2 and scroll_depth < 0.2 and not is_revisit
    )

    normalized_time = min(4.0, active_seconds / estimated_secs)
    if event_type == "impression" and active_seconds < 1.0:
        feedback = 0.0
    elif is_quick_skip:
        feedback = -0.18
    else:
        dwell_component = math.exp(-((normalized_time - 1.15) ** 2) / 1.4)
        if normalized_time < 0.25:
            dwell_component *= 0.35
        depth_component = 0.35 * scroll_depth
        revisit_bonus = 0.25 if is_revisit else 0.0
        raw = 0.55 * dwell_component + depth_component + revisit_bonus
        feedback = max(-0.25, min(1.0, raw))

    return active_seconds, feedback


def apply_events_to_profile(
    profile: dict[str, Any],
    events: Sequence[dict[str, Any]],
) -> dict[str, Any]:
    """Update short-term (fast EMA) and long-term (slow EMA) interest signals."""
    topic_stats: dict[str, dict[str, Any]] = {
        k: dict(v) for k, v in (profile.get("topic_stats") or {}).items()
    }
    short_term_stats: dict[str, float] = dict(profile.get("short_term_stats") or {})
    long_term_stats: dict[str, float] = dict(profile.get("long_term_stats") or {})
    exposed = list(profile.get("exposed_concept_ids") or [])
    recent_concepts = list(profile.get("recent_concepts") or [])
    total_interactions = int(profile.get("interaction_count") or 0)

    for ev in events:
        active_seconds, feedback_score = compute_interaction_feedback(ev)
        cid = str(ev.get("concept_id") or "").strip()
        subject = str(ev.get("subject") or "General").strip() or "General"

        if cid and cid not in exposed:
            exposed.append(cid)
        if cid:
            if cid in recent_concepts:
                recent_concepts.remove(cid)
            recent_concepts.append(cid)

        prev = topic_stats.get(
            subject,
            {"score": 0.0, "interaction_count": 0, "total_active_seconds": 0.0},
        )
        # Blended score (exact parity with TS: 0.75 * prev + 0.25 * feedback)
        blended_score = round(0.75 * float(prev["score"]) + 0.25 * feedback_score, 4)
        # Short-term reacts faster to evolving interests; long-term preserves stable curiosity.
        st_prev = float(short_term_stats.get(subject, 0.0))
        lt_prev = float(long_term_stats.get(subject, 0.0))
        short_term_stats[subject] = round(0.55 * st_prev + 0.45 * feedback_score, 4)
        long_term_stats[subject] = round(0.88 * lt_prev + 0.12 * feedback_score, 4)

        topic_stats[subject] = {
            "score": blended_score,
            "interaction_count": int(prev["interaction_count"]) + 1,
            "total_active_seconds": round(float(prev["total_active_seconds"]) + active_seconds, 2),
        }
        total_interactions += 1

    return {
        **profile,
        "topic_stats": topic_stats,
        "short_term_stats": short_term_stats,
        "long_term_stats": long_term_stats,
        "exposed_concept_ids": exposed[-300:],
        "recent_concepts": recent_concepts[-30:],
        "interaction_count": total_interactions,
        "short_term_active": total_interactions > 0,
        "long_term_active": total_interactions >= 3,
        "last_interaction_at": now_iso(),
    }


def apply_quiz_signal_to_profile(
    profile: dict[str, Any],
    subject: str,
    accuracy_percent: int,
) -> dict[str, Any]:
    clean_subject = (subject or "").strip()
    if not clean_subject or clean_subject.lower() == "general knowledge":
        return profile

    topic_stats: dict[str, dict[str, Any]] = {
        k: dict(v) for k, v in (profile.get("topic_stats") or {}).items()
    }
    prev = topic_stats.get(
        clean_subject,
        {"score": 0.0, "interaction_count": 0, "total_active_seconds": 0.0},
    )
    signal = 0.65 if accuracy_percent >= 75 else 0.35 if accuracy_percent >= 50 else 0.1
    topic_stats[clean_subject] = {
        "score": round(0.70 * float(prev["score"]) + 0.30 * signal, 4),
        "interaction_count": int(prev["interaction_count"]) + 1,
        "total_active_seconds": round(float(prev["total_active_seconds"]) + 20.0, 2),
    }
    total_interactions = int(profile.get("interaction_count") or 0) + 1
    return {
        **profile,
        "topic_stats": topic_stats,
        "interaction_count": total_interactions,
        "short_term_active": True,
        "long_term_active": total_interactions >= 3,
        "last_interaction_at": now_iso(),
    }


def cosine_similarity(vec_a: Sequence[float], vec_b: Sequence[float]) -> float:
    if not vec_a or not vec_b or len(vec_a) != len(vec_b):
        return 0.0
    if np is not None:
        a = np.asarray(vec_a, dtype=np.float64)
        b = np.asarray(vec_b, dtype=np.float64)
        denom = float(np.linalg.norm(a) * np.linalg.norm(b))
        return float(np.dot(a, b) / denom) if denom > 0 else 0.0
    dot = sum(x * y for x, y in zip(vec_a, vec_b))
    norm_a = math.sqrt(sum(x * x for x in vec_a))
    norm_b = math.sqrt(sum(y * y for y in vec_b))
    denom = norm_a * norm_b
    return dot / denom if denom > 0 else 0.0


def rank_diverse_concepts(
    concepts: Sequence[dict[str, Any]],
    preferences: dict[str, Any],
    profile: dict[str, Any],
    limit: int,
    *,
    vector_scores: dict[str, float] | None = None,
    seed: int | None = None,
) -> list[dict[str, Any]]:
    """Diversity-aware ranking balancing explicit interests, learned affinity, novelty & vector match."""
    rng = random.Random(seed)
    excluded = {s.lower() for s in (preferences.get("excluded_subjects") or [])}
    explicit = [s.lower() for s in (preferences.get("explicit_interests") or [])]
    weights = {str(k).lower(): float(v) for k, v in (preferences.get("subject_weights") or {}).items()}
    recent_set = set((profile.get("recent_concepts") or [])[-12:])
    exposed_set = set(profile.get("exposed_concept_ids") or [])
    topic_stats = profile.get("topic_stats") or {}
    short_term = profile.get("short_term_stats") or {}
    long_term = profile.get("long_term_stats") or {}
    personalization_enabled = bool(preferences.get("personalization_enabled", True))
    user_diff = _DIFFICULTY_MAP.get(str(preferences.get("complexity") or "intermediate"), 1)
    vec_map = vector_scores or {}

    candidates = [
        c
        for c in concepts
        if str(c.get("subject", "")).lower() not in excluded
        and str(c.get("concept_id", "")) not in recent_set
    ]
    if len(candidates) < limit:
        candidates = [c for c in concepts if str(c.get("subject", "")).lower() not in excluded]
    if not candidates:
        candidates = list(concepts)

    scored: list[tuple[float, bool, dict[str, Any]]] = []
    for c in candidates:
        subject = str(c.get("subject") or "General")
        subj_lower = subject.lower()
        name_lower = str(c.get("name") or "").lower()
        desc_lower = str(c.get("description") or "").lower()
        cid = str(c.get("concept_id") or "")

        explicit_match = (
            1.0
            if any(tag in (subj_lower,) or tag in name_lower or tag in desc_lower for tag in explicit)
            else 0.0
        )
        if personalization_enabled:
            base_aff = float((topic_stats.get(subject) or {}).get("score", 0.0))
            st_aff = float(short_term.get(subject, base_aff))
            lt_aff = float(long_term.get(subject, base_aff))
            topic_affinity = max(-0.6, min(1.0, 0.55 * base_aff + 0.30 * st_aff + 0.15 * lt_aff))
        else:
            topic_affinity = 0.0

        novelty = 0.35 if cid in exposed_set else 1.0
        diff_dist = abs(user_diff - _DIFFICULTY_MAP.get(str(c.get("difficulty") or "intermediate"), 1))
        diff_score = 1.0 if diff_dist == 0 else 0.65 if diff_dist == 1 else 0.25
        vector_boost = max(0.0, min(1.0, float(vec_map.get(cid, 0.0))))
        weight = max(0.25, min(2.0, weights.get(subj_lower, 1.0)))
        jitter = rng.random() * 0.08

        score = (
            0.30 * explicit_match
            + 0.33 * topic_affinity
            + 0.14 * novelty
            + 0.10 * diff_score
            + 0.13 * vector_boost
            + jitter
        ) * weight
        is_strong = explicit_match > 0 or topic_affinity > 0.12 or vector_boost > 0.65
        scored.append((score, is_strong, c))

    scored.sort(key=lambda item: item[0], reverse=True)

    picked: list[dict[str, Any]] = []
    subject_counts: dict[str, int] = {}
    for _, is_strong, concept in scored:
        if len(picked) >= limit:
            break
        subject = str(concept.get("subject") or "General")
        cap = 2 if is_strong else 1
        if subject_counts.get(subject, 0) < cap:
            picked.append(concept)
            subject_counts[subject] = subject_counts.get(subject, 0) + 1

    picked_ids = {str(c.get("concept_id")) for c in picked}
    for _, _, concept in scored:
        if len(picked) >= limit:
            break
        if str(concept.get("concept_id")) not in picked_ids:
            picked.append(concept)
            picked_ids.add(str(concept.get("concept_id")))

    return picked[:limit]
