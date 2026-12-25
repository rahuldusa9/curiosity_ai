"""Typed LangGraph state definitions for all four Curiosity agent workflows."""

from __future__ import annotations

from typing import Any, TypedDict


class InterestAgentState(TypedDict, total=False):
    user_id: str
    raw_events: list[dict[str, Any]]
    new_events: list[dict[str, Any]]
    profile: dict[str, Any]
    updated_profile: dict[str, Any]
    processed_count: int
    skipped_duplicates: int
    error: str | None


class KnowledgeAgentState(TypedDict, total=False):
    user_id: str
    topic: str
    language: str
    difficulty: str
    preferred_length: str
    wiki_bundle: dict[str, Any] | None
    draft_payload: dict[str, Any] | None
    model_used: str | None
    validation_error: str | None
    attempt: int
    max_attempts: int
    carousel: dict[str, Any] | None
    error: str | None


class QuizAgentState(TypedDict, total=False):
    user_id: str
    content_id: str
    topic: str
    subject: str
    content_text: str
    related_concepts: list[str]
    difficulty: str
    question_count: int
    previous_questions: list[str]
    attempt_seed: str | None
    draft_payload: dict[str, Any] | None
    model_used: str | None
    validation_error: str | None
    attempt: int
    max_attempts: int
    quiz: dict[str, Any] | None
    error: str | None


class RecommendationAgentState(TypedDict, total=False):
    user_id: str
    limit: int
    exclude_content_ids: list[str]
    avoid_headings: list[str]
    preferences: dict[str, Any]
    profile: dict[str, Any]
    concepts: list[dict[str, Any]]
    vector_scores: dict[str, float]
    ranked_concepts: list[dict[str, Any]]
    cards: list[dict[str, Any]]
    error: str | None
