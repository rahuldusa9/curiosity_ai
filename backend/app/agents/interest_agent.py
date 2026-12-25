"""Agent 1: Interest Analysis Agent (LangGraph).

Workflow:
    ingest_events -> score_and_update_profile -> persist_profile -> END
"""

from __future__ import annotations

from typing import Any

from langgraph.graph import END, StateGraph

from app.agents.state import InterestAgentState
from app.core.scoring import apply_events_to_profile
from app.db.repositories import CuriosityRepository


def build_interest_graph(repo: CuriosityRepository, checkpointer: Any = None):
    def ingest_events(state: InterestAgentState) -> dict[str, Any]:
        user_id = state["user_id"]
        raw_events = state.get("raw_events") or []
        new_events = repo.record_interactions(user_id, raw_events)
        return {
            "new_events": new_events,
            "skipped_duplicates": max(0, len(raw_events) - len(new_events)),
        }

    def should_update(state: InterestAgentState) -> str:
        return "score" if state.get("new_events") else "noop"

    def score_and_update(state: InterestAgentState) -> dict[str, Any]:
        user_id = state["user_id"]
        profile = repo.get_interest_profile(user_id)
        updated = apply_events_to_profile(profile, state.get("new_events") or [])
        return {
            "profile": profile,
            "updated_profile": updated,
            "processed_count": len(state.get("new_events") or []),
        }

    def persist_profile(state: InterestAgentState) -> dict[str, Any]:
        updated = state.get("updated_profile")
        if updated:
            repo.save_interest_profile(state["user_id"], updated)
        return {}

    def noop(_: InterestAgentState) -> dict[str, Any]:
        return {"processed_count": 0}

    graph = StateGraph(InterestAgentState)
    graph.add_node("ingest_events", ingest_events)
    graph.add_node("score_and_update", score_and_update)
    graph.add_node("persist_profile", persist_profile)
    graph.add_node("noop", noop)

    graph.set_entry_point("ingest_events")
    graph.add_conditional_edges(
        "ingest_events",
        should_update,
        {"score": "score_and_update", "noop": "noop"},
    )
    graph.add_edge("score_and_update", "persist_profile")
    graph.add_edge("persist_profile", END)
    graph.add_edge("noop", END)

    return graph.compile(checkpointer=checkpointer)
