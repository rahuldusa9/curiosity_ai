"""PyMongo MongoDB Atlas client lifecycle and index provisioning.

Creates indexes for all 10 core collections plus optional `concept_catalog`
for Atlas Vector Search:
  - users
  - sessions
  - user_preferences
  - interactions
  - interest_profiles
  - knowledge_carousels
  - quizzes
  - quiz_attempts
  - coin_transactions
  - user_characters
  - concept_catalog (seedable taxonomy for Atlas Vector Search)
"""

from __future__ import annotations

import logging
from typing import Any

from pymongo import ASCENDING, DESCENDING, MongoClient
from pymongo.database import Database
from pymongo.errors import OperationFailure, PyMongoError

from app.config import Settings
from app.core.taxonomy import CONCEPT_TAXONOMY

logger = logging.getLogger(__name__)

COLLECTION_NAMES: tuple[str, ...] = (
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
    "concept_catalog",
)


class MongoManager:
    """Owns the shared PyMongo client and exposes typed collection handles."""

    def __init__(self, settings: Settings) -> None:
        self._uri = settings.mongodb_uri.strip()
        self._db_name = settings.mongodb_db_name.strip() or "curiosity"
        self.vector_index_name = settings.mongodb_vector_index.strip() or "concept_embedding_index"
        self._client: MongoClient[dict[str, Any]] | None = None
        self._db: Database[dict[str, Any]] | None = None

    @property
    def configured(self) -> bool:
        return bool(self._uri)

    @property
    def is_connected(self) -> bool:
        return self._db is not None

    def connect(self) -> bool:
        if not self.configured:
            logger.info("MONGODB_URI is not set; MongoDB persistence is inactive.")
            return False
        if self._client is not None and self._db is not None:
            return True
        client: MongoClient[dict[str, Any]] = MongoClient(
            self._uri,
            serverSelectionTimeoutMS=5000,
            connectTimeoutMS=5000,
            retryWrites=True,
            appname="curiosity-fastapi-backend",
        )
        client.admin.command("ping")
        self._client = client
        self._db = client[self._db_name]
        self.ensure_indexes()
        self.seed_concept_catalog()
        logger.info("Connected to MongoDB database %r and verified indexes.", self._db_name)
        return True

    def close(self) -> None:
        if self._client is not None:
            self._client.close()
        self._client = None
        self._db = None

    def ping(self) -> bool:
        if self._client is None:
            return False
        try:
            self._client.admin.command("ping")
            return True
        except PyMongoError:
            return False

    @property
    def db(self) -> Database[dict[str, Any]]:
        if self._db is None:
            raise RuntimeError(
                "MongoDB is not connected. Set MONGODB_URI in backend/.env and start the server."
            )
        return self._db

    def _safe_create_index(self, collection_name: str, keys: list[tuple[str, int]], **kwargs: Any) -> None:
        try:
            self.db[collection_name].create_index(keys, **kwargs)
        except OperationFailure as exc:
            # Atlas may already have an equivalent index under a different name
            if exc.code in {85, 86}:
                logger.warning(
                    "Skipping index %s on %s due to existing equivalent index: %s",
                    kwargs.get("name"),
                    collection_name,
                    exc.details,
                )
                return
            raise

    def ensure_indexes(self) -> None:
        # users
        self._safe_create_index("users", [("user_id", ASCENDING)], unique=True, name="uq_users_user_id")
        self._safe_create_index(
            "users",
            [("email", ASCENDING)],
            unique=True,
            partialFilterExpression={"email": {"$type": "string"}},
            name="uq_users_email_unique_str",
        )

        # sessions (TTL expiry on expires_at)
        self._safe_create_index(
            "sessions", [("token_hash", ASCENDING)], unique=True, name="uq_sessions_token_hash"
        )
        self._safe_create_index("sessions", [("user_id", ASCENDING)], name="idx_sessions_user_id")
        self._safe_create_index(
            "sessions", [("expires_at", ASCENDING)], expireAfterSeconds=0, name="ttl_sessions_expires_at"
        )

        # user_preferences
        self._safe_create_index(
            "user_preferences", [("user_id", ASCENDING)], unique=True, name="uq_preferences_user_id"
        )

        # interactions (deduplicated per user + event_id)
        self._safe_create_index(
            "interactions",
            [("user_id", ASCENDING), ("event_id", ASCENDING)],
            unique=True,
            name="uq_interactions_user_event",
        )
        self._safe_create_index(
            "interactions",
            [("user_id", ASCENDING), ("created_at", DESCENDING)],
            name="idx_interactions_user_recent",
        )

        # interest_profiles
        self._safe_create_index(
            "interest_profiles", [("user_id", ASCENDING)], unique=True, name="uq_interest_profiles_user_id"
        )

        # knowledge_carousels
        self._safe_create_index(
            "knowledge_carousels", [("carousel_id", ASCENDING)], unique=True, name="uq_carousels_id"
        )
        self._safe_create_index(
            "knowledge_carousels",
            [("user_id", ASCENDING), ("created_at", DESCENDING)],
            name="idx_carousels_user_recent",
        )

        # quizzes (authoritative server answer key)
        self._safe_create_index("quizzes", [("quiz_id", ASCENDING)], unique=True, name="uq_quizzes_id")
        self._safe_create_index(
            "quizzes",
            [("user_id", ASCENDING), ("created_at", DESCENDING)],
            name="idx_quizzes_user_recent",
        )

        # quiz_attempts (idempotent per user + submission_id)
        self._safe_create_index(
            "quiz_attempts",
            [("user_id", ASCENDING), ("submission_id", ASCENDING)],
            unique=True,
            name="uq_quiz_attempts_user_submission",
        )
        self._safe_create_index(
            "quiz_attempts",
            [("user_id", ASCENDING), ("completed_at", DESCENDING)],
            name="idx_quiz_attempts_user_recent",
        )

        # coin_transactions (atomic once-per-question enforcement!)
        self._safe_create_index(
            "coin_transactions",
            [("user_id", ASCENDING), ("question_key", ASCENDING)],
            unique=True,
            name="uq_coin_tx_user_question",
        )
        self._safe_create_index(
            "coin_transactions",
            [("user_id", ASCENDING), ("created_at", DESCENDING)],
            name="idx_coin_tx_user_recent",
        )

        # user_characters (holds coin balance, lifetime coins, unlocked & selected companion)
        self._safe_create_index(
            "user_characters", [("user_id", ASCENDING)], unique=True, name="uq_user_characters_user_id"
        )

        # concept_catalog (used by Recommendation Agent & optional Atlas Vector Search)
        self._safe_create_index(
            "concept_catalog", [("concept_id", ASCENDING)], unique=True, name="uq_concept_catalog_id"
        )
        self._safe_create_index(
            "concept_catalog",
            [("subject", ASCENDING), ("difficulty", ASCENDING)],
            name="idx_concept_catalog_subject_diff",
        )

    def seed_concept_catalog(self) -> None:
        """Idempotently seed the base concept taxonomy without overwriting embeddings."""
        col = self.db["concept_catalog"]
        if col.count_documents({}, limit=len(CONCEPT_TAXONOMY)) >= len(CONCEPT_TAXONOMY):
            return
        for node in CONCEPT_TAXONOMY:
            col.update_one(
                {"concept_id": node.concept_id},
                {
                    "$setOnInsert": {
                        "concept_id": node.concept_id,
                        "name": node.name,
                        "subject": node.subject,
                        "description": node.description,
                        "related_concepts": list(node.related_concepts),
                        "difficulty": node.difficulty,
                    }
                },
                upsert=True,
            )
