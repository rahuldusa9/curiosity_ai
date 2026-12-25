"""Agent 3: Quiz Generation & Validation Agent (LangGraph).

Generates high-quality conceptual multiple-choice questions strictly grounded
in the Knowledge carousel text (never fill-in-the-blank or trivial distractors),
persists the authoritative answer key server-side in MongoDB so coin rewards
(+5 / -1) can never be tampered with from the client.
"""

from __future__ import annotations

import secrets
from typing import Any

from langgraph.graph import END, StateGraph
from pydantic import ValidationError

from app.agents.state import QuizAgentState
from app.core.groq_client import GroqClient
from app.core.scoring import now_iso
from app.core.wiki_client import split_sentences
from app.db.repositories import CuriosityRepository
from app.schemas.models import QuizPayload

_SYSTEM_PROMPT = """You are Curiosity's quiz designer.
Generate thoughtful, conceptual multiple-choice questions grounded strictly in the provided lesson text.
Rules:
- NO fill-in-the-blank questions (never use "___" or "blank").
- Every distractor option must be plausible, domain-relevant, and distinct.
- Include a concise explanation citing the key mechanism from the lesson.
Return strictly JSON:
{
  "questions": [
    {
      "question_id": "q_1",
      "question": string,
      "options": [4 distinct strings],
      "correctAnswer": 0 | 1 | 2 | 3,
      "explanation": string,
      "concept_reference": string
    }
  ],
  "takeaway": string
}"""


def _has_weak_fill_in_blank(questions: list[dict[str, Any]]) -> bool:
    for q in questions:
        text = str(q.get("question") or "").lower()
        if "___" in text or "fill in the blank" in text or "complete the sentence" in text:
            return True
        options = q.get("options") or []
        if len(options) != 4 or len({str(o).strip().lower() for o in options}) < 4:
            return True
    return False


def _build_grounded_fallback_quiz(state: QuizAgentState) -> dict[str, Any]:
    topic = state["topic"]
    subject = state.get("subject") or "General Knowledge"
    difficulty = state.get("difficulty") or "intermediate"
    sentences = split_sentences(state.get("content_text") or "")
    target_count = max(3, min(5, int(state.get("question_count") or 4)))
    related = state.get("related_concepts") or []

    base_facts = sentences[:target_count] or [
        f"{topic} relies on a clear relationship between cause, mechanism, and observable outcome."
    ]

    questions: list[dict[str, Any]] = []
    for idx in range(target_count):
        fact = base_facts[idx % len(base_facts)]
        snippet = fact[:115].rstrip(". ")
        other_ref = related[idx % len(related)] if related else f"{subject} principles"
        questions.append(
            {
                "question_id": f"q_{idx + 1}_{secrets.token_hex(3)}",
                "question": f"Based on the guide on {topic}, which statement accurately captures this idea?",
                "options": [
                    snippet,
                    f"{topic} operates completely independently of any context related to {other_ref}.",
                    f"Evidence from the lesson suggests {topic} produces identical outcomes under every condition.",
                    f"The guide concludes that {topic} has no measurable effect or practical mechanism.",
                ],
                "correctAnswer": 0,
                "explanation": fact,
                "concept_reference": topic,
            }
        )

    return QuizPayload(
        quiz_id=f"quiz_{secrets.token_hex(8)}",
        content_id=state["content_id"],
        topic=topic,
        subject=subject,
        difficulty=difficulty if difficulty in {"beginner", "intermediate", "advanced"} else "intermediate",
        questions=questions,
        takeaway=base_facts[0],
        generation_model="grounded-local-fallback",
        created_at=now_iso(),
    ).model_dump()


def build_quiz_graph(
    repo: CuriosityRepository,
    groq: GroqClient,
    checkpointer: Any = None,
):
    async def generate_quiz(state: QuizAgentState) -> dict[str, Any]:
        attempt = int(state.get("attempt") or 0) + 1
        if not groq.configured:
            return {"draft_payload": None, "model_used": None, "attempt": attempt}

        prev = state.get("previous_questions") or []
        avoid_block = (
            f"\nAvoid repeating these questions:\n- " + "\n- ".join(prev[:6])
            if prev
            else ""
        )
        retry_hint = (
            f"\nPrevious attempt failed validation: {state['validation_error']}. Fix strictly."
            if state.get("validation_error")
            else ""
        )
        user_prompt = (
            f"Topic: {state['topic']}\n"
            f"Subject: {state.get('subject') or 'General Knowledge'}\n"
            f"Difficulty: {state.get('difficulty') or 'intermediate'}\n"
            f"Question count: {state.get('question_count') or 4}\n"
            f"Lesson content:\n{(state.get('content_text') or '')[:5500]}"
            f"{avoid_block}{retry_hint}"
        )
        draft, model_used = await groq.complete_json(
            system_prompt=_SYSTEM_PROMPT,
            user_prompt=user_prompt,
            temperature=0.55,
            max_tokens=2000,
        )
        return {"draft_payload": draft, "model_used": model_used, "attempt": attempt}

    def validate_quiz(state: QuizAgentState) -> dict[str, Any]:
        draft = state.get("draft_payload")
        if not isinstance(draft, dict):
            return {"validation_error": "No structured quiz JSON returned."}
        questions = draft.get("questions")
        if not isinstance(questions, list) or not (3 <= len(questions) <= 5):
            return {"validation_error": "Expected between 3 and 5 questions."}
        if _has_weak_fill_in_blank(questions):
            return {"validation_error": "Contains fill-in-the-blank or duplicate options."}

        normalized_questions = []
        for idx, q in enumerate(questions):
            normalized_questions.append(
                {
                    "question_id": str(q.get("question_id") or f"q_{idx + 1}"),
                    "question": str(q.get("question") or "").strip(),
                    "options": [str(o).strip() for o in (q.get("options") or [])[:4]],
                    "correctAnswer": int(q.get("correctAnswer", 0)),
                    "explanation": str(q.get("explanation") or "").strip(),
                    "concept_reference": str(q.get("concept_reference") or state["topic"]).strip(),
                }
            )

        candidate = {
            "quiz_id": f"quiz_{secrets.token_hex(8)}",
            "content_id": state["content_id"],
            "topic": state["topic"],
            "subject": state.get("subject") or "General Knowledge",
            "difficulty": state.get("difficulty") or "intermediate",
            "questions": normalized_questions,
            "takeaway": str(draft.get("takeaway") or f"Review core concepts of {state['topic']}.").strip(),
            "generation_model": str(state.get("model_used") or "groq"),
            "created_at": now_iso(),
        }
        try:
            validated = QuizPayload.model_validate(candidate)
            return {"quiz": validated.model_dump(), "validation_error": None}
        except ValidationError as exc:
            return {"validation_error": str(exc)[:300]}

    def route_after_validation(state: QuizAgentState) -> str:
        if state.get("quiz"):
            return "persist"
        if groq.configured and int(state.get("attempt") or 0) < int(state.get("max_attempts") or 2):
            return "retry"
        return "fallback"

    def fallback_quiz(state: QuizAgentState) -> dict[str, Any]:
        return {"quiz": _build_grounded_fallback_quiz(state)}

    def persist_quiz(state: QuizAgentState) -> dict[str, Any]:
        quiz = state.get("quiz")
        if quiz:
            repo.save_quiz(state["user_id"], quiz)
        return {}

    graph = StateGraph(QuizAgentState)
    graph.add_node("generate_quiz", generate_quiz)
    graph.add_node("validate_quiz", validate_quiz)
    graph.add_node("fallback_quiz", fallback_quiz)
    graph.add_node("persist_quiz", persist_quiz)

    graph.set_entry_point("generate_quiz")
    graph.add_edge("generate_quiz", "validate_quiz")
    graph.add_conditional_edges(
        "validate_quiz",
        route_after_validation,
        {
            "persist": "persist_quiz",
            "retry": "generate_quiz",
            "fallback": "fallback_quiz",
        },
    )
    graph.add_edge("fallback_quiz", "persist_quiz")
    graph.add_edge("persist_quiz", END)

    return graph.compile(checkpointer=checkpointer)
