"""Unified LangGraph orchestrator managing checkpointing and compiled workflows."""

from __future__ import annotations

import logging
from typing import Any

from app.agents.interest_agent import build_interest_graph
from app.agents.knowledge_agent import build_knowledge_graph
from app.agents.quiz_agent import build_quiz_graph
from app.agents.recommendation_agent import build_recommendation_graph
from app.config import Settings
from app.core.groq_client import GroqClient
from app.db.mongo import MongoManager
from app.db.repositories import CuriosityRepository

logger = logging.getLogger(__name__)


def _create_checkpointer(settings: Settings, mongo: MongoManager) -> Any:
    if not settings.langgraph_checkpoint_enabled:
        return None
    if mongo.configured and mongo.is_connected:
        try:
            from langgraph.checkpoint.mongodb import MongoDBSaver  # type: ignore[import-not-found]
            from pymongo import MongoClient

            # MongoDBSaver uses its own handle for checkpoint collections.
            client = MongoClient(settings.mongodb_uri, appname="curiosity-langgraph-checkpointer")
            logger.info("Using LangGraph MongoDBSaver checkpointer.")
            return MongoDBSaver(client, db_name=settings.mongodb_db_name)
        except Exception as exc:
            logger.info(
                "MongoDBSaver unavailable (%s); falling back to MemorySaver.",
                type(exc).__name__,
            )
    try:
        from langgraph.checkpoint.memory import MemorySaver  # type: ignore[import-not-found]

        return MemorySaver()
    except ImportError:
        return None


class AgentOrchestrator:
    """Holds compiled LangGraph instances for all four Curiosity agents."""

    def __init__(self, settings: Settings, mongo: MongoManager, repo: CuriosityRepository) -> None:
        self.groq = GroqClient(settings)
        self.checkpointer = _create_checkpointer(settings, mongo)
        self.interest_graph = build_interest_graph(repo, self.checkpointer)
        self.knowledge_graph = build_knowledge_graph(repo, self.groq, self.checkpointer)
        self.quiz_graph = build_quiz_graph(repo, self.groq, self.checkpointer)
        self.recommendation_graph = build_recommendation_graph(repo, self.groq, self.checkpointer)

    @staticmethod
    def _cfg(thread_key: str) -> dict[str, Any]:
        return {"configurable": {"thread_id": thread_key}}

    def run_interest_analysis(self, user_id: str, events: list[dict[str, Any]]) -> dict[str, Any]:
        return self.interest_graph.invoke(
            {"user_id": user_id, "raw_events": events},
            config=self._cfg(f"interest:{user_id}"),
        )

    async def run_knowledge_generation(
        self,
        *,
        user_id: str,
        topic: str,
        language: str,
        difficulty: str,
        preferred_length: str = "balanced",
    ) -> dict[str, Any]:
        return await self.knowledge_graph.ainvoke(
            {
                "user_id": user_id,
                "topic": topic,
                "language": language,
                "difficulty": difficulty,
                "preferred_length": preferred_length,
            },
            config=self._cfg(f"knowledge:{user_id}:{topic[:40]}:{preferred_length}"),
        )

    async def run_quiz_generation(self, payload: dict[str, Any]) -> dict[str, Any]:
        user_id = str(payload["user_id"])
        content_id = str(payload["content_id"])
        return await self.quiz_graph.ainvoke(
            payload,
            config=self._cfg(f"quiz:{user_id}:{content_id}"),
        )

    async def run_recommendations(
        self,
        *,
        user_id: str,
        limit: int,
        exclude_content_ids: list[str],
        avoid_headings: list[str],
    ) -> dict[str, Any]:
        return await self.recommendation_graph.ainvoke(
            {
                "user_id": user_id,
                "limit": limit,
                "exclude_content_ids": exclude_content_ids,
                "avoid_headings": avoid_headings,
            },
            config=self._cfg(f"recommend:{user_id}"),
        )
