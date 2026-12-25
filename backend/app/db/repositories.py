"""User-scoped MongoDB repositories enforcing isolation, idempotency, and server-side rewards.

Every query uses explicit typed fields and always scopes user-owned documents by
`user_id`. Raw request dictionaries are never forwarded directly into Mongo filters.
"""

from __future__ import annotations

import logging
import secrets
from datetime import datetime, timedelta, timezone
from typing import Any, Sequence

from pymongo import DESCENDING, ReturnDocument
from pymongo.database import Database
from pymongo.errors import DuplicateKeyError, OperationFailure

from app.core.characters import (
    CHARACTER_BY_ID,
    QUIZ_CORRECT_COIN_REWARD,
    QUIZ_WRONG_COIN_PENALTY,
    build_character_progress_list,
    compute_unlocked_character_ids,
)
from app.core.scoring import now_iso
from app.core.security import SESSION_MAX_AGE_SECONDS, token_sha256
from app.core.taxonomy import CONCEPT_TAXONOMY
from app.schemas.models import (
    CharacterId,
    CoinTransaction,
    QuizAttemptRecord,
    QuizHistorySummary,
    UserPreferences,
    UserRewardsSummary,
)

logger = logging.getLogger(__name__)


class CuriosityRepository:
    """Data access layer for all Curiosity collections."""

    def __init__(self, db: Database[dict[str, Any]], vector_index_name: str = "concept_embedding_index") -> None:
        self.db = db
        self.vector_index_name = vector_index_name

    # ------------------------------------------------------------------
    # Users & Sessions
    # ------------------------------------------------------------------

    def upsert_user(self, user_id: str) -> dict[str, Any]:
        ts = now_iso()
        doc = self.db["users"].find_one_and_update(
            {"user_id": user_id},
            {
                "$setOnInsert": {
                    "user_id": user_id,
                    "email": None,
                    "display_name": None,
                    "password_hash": None,
                    "is_authenticated": False,
                    "created_at": ts,
                },
                "$set": {"updated_at": ts},
            },
            upsert=True,
            return_document=ReturnDocument.AFTER,
            projection={"_id": 0, "password_hash": 0},
        )
        return doc or {"user_id": user_id, "is_authenticated": False, "email": None, "display_name": None}

    def get_user_by_email(self, email: str) -> dict[str, Any] | None:
        clean = email.strip().lower()
        return self.db["users"].find_one({"email": clean}, {"_id": 0})

    def get_user_public(self, user_id: str) -> dict[str, Any] | None:
        return self.db["users"].find_one({"user_id": user_id}, {"_id": 0, "password_hash": 0})

    def register_user(
        self,
        *,
        user_id: str,
        email: str,
        display_name: str,
        password_hash: str,
    ) -> dict[str, Any]:
        clean_email = email.strip().lower()
        clean_name = " ".join(display_name.strip().split())[:80]
        ts = now_iso()
        # Preserve anonymous user progress when registering if the email is unused.
        existing = self.db["users"].find_one({"email": clean_email}, {"_id": 0, "user_id": 1})
        if existing and existing.get("user_id") != user_id:
            raise ValueError("An account with this email already exists.")
        doc = self.db["users"].find_one_and_update(
            {"user_id": user_id},
            {
                "$set": {
                    "email": clean_email,
                    "display_name": clean_name,
                    "password_hash": password_hash,
                    "is_authenticated": True,
                    "updated_at": ts,
                },
                "$setOnInsert": {"user_id": user_id, "created_at": ts},
            },
            upsert=True,
            return_document=ReturnDocument.AFTER,
            projection={"_id": 0, "password_hash": 0},
        )
        return doc or {}

    def record_session(self, user_id: str, signed_token: str) -> None:
        expires_at = datetime.now(timezone.utc) + timedelta(seconds=SESSION_MAX_AGE_SECONDS)
        hashed = token_sha256(signed_token)
        self.db["sessions"].update_one(
            {"token_hash": hashed},
            {
                "$set": {
                    "token_hash": hashed,
                    "user_id": user_id,
                    "expires_at": expires_at,
                    "last_seen_at": now_iso(),
                }
            },
            upsert=True,
        )

    def revoke_session_token(self, signed_token: str) -> None:
        if not signed_token:
            return
        self.db["sessions"].delete_one({"token_hash": token_sha256(signed_token)})

    # ------------------------------------------------------------------
    # Preferences
    # ------------------------------------------------------------------

    def get_preferences(self, user_id: str) -> UserPreferences:
        doc = self.db["user_preferences"].find_one({"user_id": user_id}, {"_id": 0, "user_id": 0})
        if not doc:
            defaults = UserPreferences()
            self.save_preferences(user_id, defaults)
            return defaults
        return UserPreferences.model_validate(doc)

    def save_preferences(self, user_id: str, prefs: UserPreferences) -> UserPreferences:
        payload = prefs.model_dump()
        self.db["user_preferences"].update_one(
            {"user_id": user_id},
            {"$set": {**payload, "user_id": user_id, "updated_at": now_iso()}},
            upsert=True,
        )
        return prefs

    # ------------------------------------------------------------------
    # Interactions & Interest Profiles
    # ------------------------------------------------------------------

    def record_interactions(self, user_id: str, events: Sequence[dict[str, Any]]) -> list[dict[str, Any]]:
        """Persist interaction events idempotently and return only newly inserted events."""
        inserted: list[dict[str, Any]] = []
        col = self.db["interactions"]
        ts = now_iso()
        for ev in events:
            doc = {
                "user_id": user_id,
                "event_id": str(ev["event_id"]),
                "content_id": str(ev["content_id"]),
                "concept_id": str(ev["concept_id"]),
                "subject": str(ev.get("subject") or "General"),
                "event_type": str(ev["event_type"]),
                "active_ms": float(ev.get("active_ms") or 0.0),
                "estimated_read_seconds": float(ev.get("estimated_read_seconds") or 45.0),
                "word_count": int(ev.get("word_count") or 50),
                "scroll_depth": float(ev.get("scroll_depth") or 0.0),
                "is_revisit": bool(ev.get("is_revisit")),
                "created_at": ts,
            }
            try:
                col.insert_one(dict(doc))
                inserted.append(doc)
            except DuplicateKeyError:
                continue
        return inserted

    def get_interest_profile(self, user_id: str) -> dict[str, Any]:
        doc = self.db["interest_profiles"].find_one({"user_id": user_id}, {"_id": 0})
        if doc:
            return doc
        return {
            "user_id": user_id,
            "topic_stats": {},
            "short_term_stats": {},
            "long_term_stats": {},
            "exposed_concept_ids": [],
            "recent_concepts": [],
            "recent_headings": [],
            "interaction_count": 0,
            "short_term_active": False,
            "long_term_active": False,
            "last_interaction_at": None,
        }

    def save_interest_profile(self, user_id: str, profile: dict[str, Any]) -> dict[str, Any]:
        clean = {
            "user_id": user_id,
            "topic_stats": dict(profile.get("topic_stats") or {}),
            "short_term_stats": dict(profile.get("short_term_stats") or {}),
            "long_term_stats": dict(profile.get("long_term_stats") or {}),
            "exposed_concept_ids": list(profile.get("exposed_concept_ids") or [])[-500:],
            "recent_concepts": list(profile.get("recent_concepts") or [])[-100:],
            "recent_headings": list(profile.get("recent_headings") or [])[-200:],
            "interaction_count": int(profile.get("interaction_count") or 0),
            "short_term_active": bool(profile.get("short_term_active")),
            "long_term_active": bool(profile.get("long_term_active")),
            "last_interaction_at": profile.get("last_interaction_at") or now_iso(),
        }
        self.db["interest_profiles"].update_one(
            {"user_id": user_id},
            {"$set": clean},
            upsert=True,
        )
        return clean

    def reset_interest_profile(self, user_id: str) -> None:
        self.db["interactions"].delete_many({"user_id": user_id})
        self.db["interest_profiles"].delete_one({"user_id": user_id})

    # ------------------------------------------------------------------
    # Concept Catalog & Optional Atlas Vector Search
    # ------------------------------------------------------------------

    def fetch_concepts(
        self,
        *,
        query_embedding: list[float] | None = None,
        limit: int = 25,
    ) -> tuple[list[dict[str, Any]], dict[str, float]]:
        """Return (concepts, vector_scores). Uses Atlas $vectorSearch if an embedding is provided."""
        vector_scores: dict[str, float] = {}
        if query_embedding:
            try:
                pipeline = [
                    {
                        "$vectorSearch": {
                            "index": self.vector_index_name,
                            "path": "embedding",
                            "queryVector": query_embedding,
                            "numCandidates": max(40, limit * 4),
                            "limit": limit,
                        }
                    },
                    {
                        "$project": {
                            "_id": 0,
                            "concept_id": 1,
                            "name": 1,
                            "subject": 1,
                            "description": 1,
                            "related_concepts": 1,
                            "difficulty": 1,
                            "score": {"$meta": "vectorSearchScore"},
                        }
                    },
                ]
                hits = list(self.db["concept_catalog"].aggregate(pipeline))
                if hits:
                    for h in hits:
                        cid = str(h.get("concept_id") or "")
                        if cid:
                            vector_scores[cid] = float(h.get("score") or 0.0)
                    return hits, vector_scores
            except OperationFailure as exc:
                logger.info(
                    "Atlas Vector Search unavailable (%s); falling back to catalog query.",
                    exc.code,
                )

        docs = list(self.db["concept_catalog"].find({}, {"_id": 0, "embedding": 0}))
        if not docs:
            docs = [
                {
                    "concept_id": n.concept_id,
                    "name": n.name,
                    "subject": n.subject,
                    "description": n.description,
                    "related_concepts": list(n.related_concepts),
                    "difficulty": n.difficulty,
                }
                for n in CONCEPT_TAXONOMY
            ]
        return docs, vector_scores

    # ------------------------------------------------------------------
    # Knowledge Carousels
    # ------------------------------------------------------------------

    def save_carousel(self, user_id: str, carousel: dict[str, Any]) -> None:
        doc = {**carousel, "user_id": user_id}
        self.db["knowledge_carousels"].update_one(
            {"carousel_id": str(carousel["carousel_id"]), "user_id": user_id},
            {"$set": doc},
            upsert=True,
        )

    def list_carousels(self, user_id: str, limit: int = 20) -> list[dict[str, Any]]:
        cursor = (
            self.db["knowledge_carousels"]
            .find(
                {"user_id": user_id},
                {
                    "_id": 0,
                    "carousel_id": 1,
                    "topic": 1,
                    "subject": 1,
                    "difficulty": 1,
                    "created_at": 1,
                },
            )
            .sort("created_at", DESCENDING)
            .limit(max(1, min(50, limit)))
        )
        return list(cursor)

    def get_carousel(self, user_id: str, carousel_id: str) -> dict[str, Any] | None:
        return self.db["knowledge_carousels"].find_one(
            {"user_id": user_id, "carousel_id": carousel_id},
            {"_id": 0, "user_id": 0},
        )

    # ------------------------------------------------------------------
    # Quizzes & Quiz Attempts
    # ------------------------------------------------------------------

    def save_quiz(self, user_id: str, quiz: dict[str, Any]) -> None:
        doc = {**quiz, "user_id": user_id}
        self.db["quizzes"].update_one(
            {"quiz_id": str(quiz["quiz_id"]), "user_id": user_id},
            {"$set": doc},
            upsert=True,
        )

    def get_quiz(self, user_id: str, quiz_id: str) -> dict[str, Any] | None:
        return self.db["quizzes"].find_one(
            {"user_id": user_id, "quiz_id": quiz_id},
            {"_id": 0},
        )

    def save_quiz_attempt(self, user_id: str, attempt: dict[str, Any]) -> QuizAttemptRecord:
        existing = self.db["quiz_attempts"].find_one(
            {"user_id": user_id, "submission_id": str(attempt["submission_id"])},
            {"_id": 0},
        )
        if existing:
            return QuizAttemptRecord.model_validate(existing)

        prior_count = self.db["quiz_attempts"].count_documents(
            {"user_id": user_id, "content_id": str(attempt["content_id"])}
        )
        record = {
            **attempt,
            "user_id": user_id,
            "attempt_number": prior_count + 1,
        }
        try:
            self.db["quiz_attempts"].insert_one(dict(record))
        except DuplicateKeyError:
            deduped = self.db["quiz_attempts"].find_one(
                {"user_id": user_id, "submission_id": str(attempt["submission_id"])},
                {"_id": 0},
            )
            if deduped:
                return QuizAttemptRecord.model_validate(deduped)
        return QuizAttemptRecord.model_validate(record)

    def get_quiz_history(self, user_id: str) -> QuizHistorySummary:
        rows = list(
            self.db["quiz_attempts"]
            .find({"user_id": user_id}, {"_id": 0})
            .sort("completed_at", DESCENDING)
            .limit(100)
        )
        if not rows:
            return QuizHistorySummary(
                total_attempts=0,
                average_accuracy=0,
                topics_quizzed=0,
                recent_attempts=[],
            )
        avg = round(sum(int(r.get("accuracy_percent") or 0) for r in rows) / len(rows))
        unique_topics = {str(r.get("content_id") or r.get("topic") or "") for r in rows}
        return QuizHistorySummary(
            total_attempts=len(rows),
            average_accuracy=avg,
            topics_quizzed=len(unique_topics),
            recent_attempts=[QuizAttemptRecord.model_validate(r) for r in rows[:20]],
        )

    # ------------------------------------------------------------------
    # Coin Rewards & Collectible Characters
    # ------------------------------------------------------------------

    def get_or_create_character_state(self, user_id: str) -> dict[str, Any]:
        doc = self.db["user_characters"].find_one({"user_id": user_id}, {"_id": 0})
        if doc:
            return doc
        initial = {
            "user_id": user_id,
            "coin_balance": 0,
            "lifetime_coins_earned": 0,
            "unlocked_character_ids": ["curio"],
            "selected_character_id": "curio",
            "purchase_history": [],
            "updated_at": now_iso(),
        }
        self.db["user_characters"].update_one(
            {"user_id": user_id},
            {"$setOnInsert": initial},
            upsert=True,
        )
        return initial

    def build_rewards_summary(self, user_id: str) -> UserRewardsSummary:
        state = self.get_or_create_character_state(user_id)
        lifetime = max(0, int(state.get("lifetime_coins_earned") or 0))
        balance = max(0, int(state.get("coin_balance") or 0))
        unlocked = compute_unlocked_character_ids(
            lifetime, state.get("unlocked_character_ids") or ["curio"]
        )
        selected_raw = str(state.get("selected_character_id") or "curio")
        selected: CharacterId = (
            CHARACTER_BY_ID[selected_raw].id if selected_raw in unlocked else "curio"
        )
        tx_rows = list(
            self.db["coin_transactions"]
            .find({"user_id": user_id}, {"_id": 0, "user_id": 0})
            .sort("created_at", DESCENDING)
            .limit(20)
        )
        return UserRewardsSummary(
            coin_balance=balance,
            lifetime_coins_earned=lifetime,
            unlocked_character_ids=unlocked,
            selected_character_id=selected,
            characters=build_character_progress_list(lifetime, unlocked, selected),
            recent_transactions=[CoinTransaction.model_validate(tx) for tx in tx_rows],
        )

    def apply_question_reward(
        self,
        *,
        user_id: str,
        quiz_id: str,
        question_id: str,
        selected_index: int,
    ) -> dict[str, Any]:
        """Authoritatively grade a quiz question and enforce once-per-question coin updates."""
        quiz = self.get_quiz(user_id, quiz_id)
        if not quiz:
            return {"ok": False, "status": 404, "detail": "Quiz session not found. Please start a fresh quiz."}

        questions = quiz.get("questions") or []
        question = next((q for q in questions if q.get("question_id") == question_id), None)
        if not question:
            return {"ok": False, "status": 404, "detail": "Quiz question not found."}

        correct_index = int(question["correctAnswer"])
        is_correct = int(selected_index) == correct_index
        question_key = f"{quiz_id}::{question_id}"
        intended_delta = QUIZ_CORRECT_COIN_REWARD if is_correct else -QUIZ_WRONG_COIN_PENALTY

        state = self.get_or_create_character_state(user_id)

        # Reserve the unique (user_id, question_key) transaction FIRST to prevent race duplicates.
        existing_tx = self.db["coin_transactions"].find_one(
            {"user_id": user_id, "question_key": question_key}, {"_id": 0}
        )
        if existing_tx:
            return {
                "ok": True,
                "data": {
                    "is_correct": is_correct,
                    "correct_index": correct_index,
                    "explanation": str(question.get("explanation") or ""),
                    "concept_reference": str(question.get("concept_reference") or ""),
                    "coin_delta": 0,
                    "applied_delta": 0,
                    "already_answered": True,
                    "newly_unlocked_characters": [],
                    "rewards": self.build_rewards_summary(user_id).model_dump(),
                },
            }

        prev_balance = max(0, int(state.get("coin_balance") or 0))
        prev_lifetime = max(0, int(state.get("lifetime_coins_earned") or 0))
        prev_unlocked = compute_unlocked_character_ids(
            prev_lifetime, state.get("unlocked_character_ids") or ["curio"]
        )

        new_balance = max(0, prev_balance + intended_delta)
        applied_delta = new_balance - prev_balance
        new_lifetime = prev_lifetime + (QUIZ_CORRECT_COIN_REWARD if is_correct else 0)
        new_unlocked = compute_unlocked_character_ids(new_lifetime, prev_unlocked)
        newly_unlocked = [cid for cid in new_unlocked if cid not in prev_unlocked]

        tx_doc = {
            "user_id": user_id,
            "tx_id": f"tx_{secrets.token_hex(8)}",
            "question_key": question_key,
            "quiz_id": quiz_id,
            "question_id": question_id,
            "topic": str(quiz.get("topic") or "Knowledge"),
            "outcome": "correct" if is_correct else "incorrect",
            "delta": intended_delta,
            "applied_delta": applied_delta,
            "balance_after": new_balance,
            "created_at": now_iso(),
        }
        try:
            self.db["coin_transactions"].insert_one(tx_doc)
        except DuplicateKeyError:
            # Concurrent retry lost the race; return idempotent zero-delta outcome.
            return {
                "ok": True,
                "data": {
                    "is_correct": is_correct,
                    "correct_index": correct_index,
                    "explanation": str(question.get("explanation") or ""),
                    "concept_reference": str(question.get("concept_reference") or ""),
                    "coin_delta": 0,
                    "applied_delta": 0,
                    "already_answered": True,
                    "newly_unlocked_characters": [],
                    "rewards": self.build_rewards_summary(user_id).model_dump(),
                },
            }

        purchase_entries = [
            {
                "character_id": cid,
                "unlocked_at_lifetime_coins": new_lifetime,
                "unlocked_at": now_iso(),
                "reason": "lifetime_coin_milestone",
            }
            for cid in newly_unlocked
        ]
        update_doc: dict[str, Any] = {
            "$set": {
                "coin_balance": new_balance,
                "lifetime_coins_earned": new_lifetime,
                "unlocked_character_ids": new_unlocked,
                "updated_at": now_iso(),
            }
        }
        if purchase_entries:
            update_doc["$push"] = {"purchase_history": {"$each": purchase_entries}}

        self.db["user_characters"].update_one({"user_id": user_id}, update_doc, upsert=True)

        return {
            "ok": True,
            "data": {
                "is_correct": is_correct,
                "correct_index": correct_index,
                "explanation": str(question.get("explanation") or ""),
                "concept_reference": str(question.get("concept_reference") or ""),
                "coin_delta": intended_delta,
                "applied_delta": applied_delta,
                "already_answered": False,
                "newly_unlocked_characters": newly_unlocked,
                "rewards": self.build_rewards_summary(user_id).model_dump(),
            },
        }

    def select_character(self, user_id: str, character_id: CharacterId) -> dict[str, Any]:
        if character_id not in CHARACTER_BY_ID:
            return {"ok": False, "status": 400, "detail": "Unknown character."}
        state = self.get_or_create_character_state(user_id)
        lifetime = max(0, int(state.get("lifetime_coins_earned") or 0))
        unlocked = compute_unlocked_character_ids(
            lifetime, state.get("unlocked_character_ids") or ["curio"]
        )
        if character_id not in unlocked:
            req = CHARACTER_BY_ID[character_id].unlock_coins
            return {
                "ok": False,
                "status": 403,
                "detail": f"Earn {req} lifetime coins to unlock {CHARACTER_BY_ID[character_id].name}.",
            }
        self.db["user_characters"].update_one(
            {"user_id": user_id},
            {
                "$set": {
                    "selected_character_id": character_id,
                    "unlocked_character_ids": unlocked,
                    "updated_at": now_iso(),
                }
            },
            upsert=True,
        )
        return {"ok": True, "data": self.build_rewards_summary(user_id).model_dump()}

    # ------------------------------------------------------------------
    # Full Account / Data Deletion
    # ------------------------------------------------------------------

    def delete_all_user_data(self, user_id: str) -> None:
        for collection in (
            "users",
            "sessions",
            "user_preferences",
            "interactions",
            "interest_profiles",
            "knowledge_carousels",
            "quizzes",
            "quiz_attempts",
            "coin_transactions",
            "user_characters",
        ):
            self.db[collection].delete_many({"user_id": user_id})
