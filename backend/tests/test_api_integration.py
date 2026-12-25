"""FastAPI integration tests (run after `pip install -r requirements.txt`).

Usage (from backend/):
    pytest tests/test_api_integration.py -v
"""

from __future__ import annotations

import pytest
from fastapi.testclient import TestClient

from app.config import Settings
from app.main import create_app


class _FakeRepo:
    """Minimal in-memory repository double for exercising FastAPI route contracts."""

    def __init__(self) -> None:
        self.users: dict[str, dict] = {}
        self.prefs: dict[str, dict] = {}
        self.rewards: dict[str, dict] = {}
        self.answered: set[tuple[str, str]] = set()
        self.sessions: set[str] = set()

    def upsert_user(self, user_id: str) -> dict:
        doc = self.users.setdefault(
            user_id,
            {"user_id": user_id, "is_authenticated": False, "email": None, "display_name": None},
        )
        return doc

    def get_user_public(self, user_id: str) -> dict | None:
        return self.users.get(user_id)

    def record_session(self, user_id: str, token: str) -> None:
        self.sessions.add(token)

    def revoke_session_token(self, token: str) -> None:
        self.sessions.discard(token)

    def get_preferences(self, user_id: str):
        from app.schemas.models import UserPreferences

        return UserPreferences.model_validate(self.prefs.get(user_id, {}))

    def save_preferences(self, user_id: str, prefs):
        self.prefs[user_id] = prefs.model_dump()
        return prefs

    def build_rewards_summary(self, user_id: str):
        from app.core.characters import build_character_progress_list, compute_unlocked_character_ids
        from app.schemas.models import UserRewardsSummary

        state = self.rewards.setdefault(
            user_id,
            {
                "coin_balance": 0,
                "lifetime_coins_earned": 0,
                "unlocked_character_ids": ["curio"],
                "selected_character_id": "curio",
            },
        )
        unlocked = compute_unlocked_character_ids(
            state["lifetime_coins_earned"], state["unlocked_character_ids"]
        )
        return UserRewardsSummary(
            coin_balance=state["coin_balance"],
            lifetime_coins_earned=state["lifetime_coins_earned"],
            unlocked_character_ids=unlocked,
            selected_character_id=state["selected_character_id"],
            characters=build_character_progress_list(
                state["lifetime_coins_earned"], unlocked, state["selected_character_id"]
            ),
            recent_transactions=[],
        )

    def apply_question_reward(self, *, user_id: str, quiz_id: str, question_id: str, selected_index: int):
        key = (user_id, f"{quiz_id}::{question_id}")
        if key in self.answered:
            return {
                "ok": True,
                "data": {
                    "is_correct": True,
                    "correct_index": 0,
                    "explanation": "Explained.",
                    "concept_reference": "Topic",
                    "coin_delta": 0,
                    "applied_delta": 0,
                    "already_answered": True,
                    "newly_unlocked_characters": [],
                    "rewards": self.build_rewards_summary(user_id).model_dump(),
                },
            }
        self.answered.add(key)
        state = self.rewards.setdefault(
            user_id,
            {
                "coin_balance": 0,
                "lifetime_coins_earned": 0,
                "unlocked_character_ids": ["curio"],
                "selected_character_id": "curio",
            },
        )
        is_correct = selected_index == 0
        delta = 5 if is_correct else -1
        prev = state["coin_balance"]
        state["coin_balance"] = max(0, prev + delta)
        if is_correct:
            state["lifetime_coins_earned"] += 5
        return {
            "ok": True,
            "data": {
                "is_correct": is_correct,
                "correct_index": 0,
                "explanation": "Explained.",
                "concept_reference": "Topic",
                "coin_delta": delta,
                "applied_delta": state["coin_balance"] - prev,
                "already_answered": False,
                "newly_unlocked_characters": [],
                "rewards": self.build_rewards_summary(user_id).model_dump(),
            },
        }

    def select_character(self, user_id: str, character_id: str):
        summary = self.build_rewards_summary(user_id)
        if character_id not in summary.unlocked_character_ids:
            return {"ok": False, "status": 403, "detail": "Character locked."}
        self.rewards[user_id]["selected_character_id"] = character_id
        return {"ok": True, "data": self.build_rewards_summary(user_id).model_dump()}

    def delete_all_user_data(self, user_id: str) -> None:
        self.users.pop(user_id, None)
        self.prefs.pop(user_id, None)
        self.rewards.pop(user_id, None)


@pytest.fixture
def client() -> TestClient:
    app = create_app(Settings(environment="test", session_secret="test-secret-value-123456", mongodb_uri=""))
    test_client = TestClient(app)
    app.state.repo = _FakeRepo()
    return test_client


def test_health_and_subjects(client: TestClient) -> None:
    health = client.get("/api/health")
    assert health.status_code == 200
    assert health.json()["backend"] == "python-fastapi-langgraph"

    subjects = client.get("/api/subjects")
    assert subjects.status_code == 200
    assert "Physics" in subjects.json()["subjects"]


def test_session_rewards_idempotency_and_locked_character(client: TestClient) -> None:
    sess = client.post("/api/session", json={"initial_interests": ["Physics"]})
    assert sess.status_code == 200
    token = sess.headers["x-curiosity-session"]
    headers = {"x-curiosity-session": token}

    # First correct answer awards +5
    first = client.post(
        "/api/quiz/answer",
        headers=headers,
        json={"quiz_id": "quiz_1", "question_id": "q_1", "selected_index": 0},
    )
    assert first.status_code == 200
    assert first.json()["applied_delta"] == 5
    assert first.json()["already_answered"] is False

    # Repeat attempt on same question awards 0
    repeat = client.post(
        "/api/quiz/answer",
        headers=headers,
        json={"quiz_id": "quiz_1", "question_id": "q_1", "selected_index": 0},
    )
    assert repeat.status_code == 200
    assert repeat.json()["applied_delta"] == 0
    assert repeat.json()["already_answered"] is True

    # Selecting locked character returns 403
    locked = client.post(
        "/api/characters/select",
        headers=headers,
        json={"character_id": "bloop"},
    )
    assert locked.status_code == 403
