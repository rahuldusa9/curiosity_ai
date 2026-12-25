"""Curiosity FastAPI backend entry point.

Exposes REST endpoints matching the existing Next.js frontend API contract
so cutover can happen incrementally via `PYTHON_BACKEND_URL` in Next.js.
"""

from __future__ import annotations

import logging
import secrets
from contextlib import asynccontextmanager
from typing import Any

from fastapi import FastAPI, HTTPException, Query, Request, Response
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.agents.orchestrator import AgentOrchestrator
from app.config import Settings, get_settings
from app.core.characters import QUIZ_CORRECT_COIN_REWARD, QUIZ_WRONG_COIN_PENALTY
from app.core.featured_topics import select_featured_topics
from app.core.scoring import apply_quiz_signal_to_profile, now_iso
from app.core.security import (
    SESSION_AUTH_HEADER_NAME,
    SESSION_COOKIE_NAME,
    SESSION_HEADER_NAME,
    SESSION_MAX_AGE_SECONDS,
    build_session_cookie_header,
    hash_password,
    new_anonymous_user_id,
    sign_user_id,
    verify_password,
    verify_signed_token,
)
from app.core.taxonomy import AVAILABLE_SUBJECTS
from app.db.mongo import MongoManager
from app.db.repositories import CuriosityRepository
from app.schemas.models import (
    CharacterSelectRequest,
    FeedGenerateRequest,
    FeedResponse,
    InteractionsBatchRequest,
    KnowledgeGenerateRequest,
    LearnedTopicItem,
    LoginRequest,
    PersonalizationSummary,
    PreferencesPatchRequest,
    QuizAttemptSubmission,
    QuizGenerateRequest,
    QuizSingleAnswerRequest,
    RegisterRequest,
    SessionInitRequest,
)

logger = logging.getLogger(__name__)


def create_app(settings: Settings | None = None) -> FastAPI:
    cfg = settings or get_settings()
    logging.basicConfig(level=getattr(logging, cfg.log_level.upper(), logging.INFO))

    mongo = MongoManager(cfg)

    @asynccontextmanager
    async def lifespan(app: FastAPI):
        app.state.settings = cfg
        app.state.mongo = mongo
        app.state.repo = None
        app.state.orchestrator = None
        if mongo.connect():
            repo = CuriosityRepository(mongo.db, vector_index_name=mongo.vector_index_name)
            app.state.repo = repo
            app.state.orchestrator = AgentOrchestrator(cfg, mongo, repo)
        try:
            yield
        finally:
            mongo.close()

    app = FastAPI(
        title="Curiosity API",
        version="2.0.0",
        description="Python + FastAPI + LangGraph + MongoDB Atlas backend for Curiosity",
        lifespan=lifespan,
    )
    app.state.settings = cfg
    app.state.mongo = mongo

    app.add_middleware(
        CORSMiddleware,
        allow_origins=cfg.cors_origin_list,
        allow_credentials=True,
        allow_methods=["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
        allow_headers=[
            "Content-Type",
            "Authorization",
            SESSION_HEADER_NAME,
            SESSION_AUTH_HEADER_NAME,
            "X-Internal-Token",
        ],
        expose_headers=[SESSION_HEADER_NAME, SESSION_AUTH_HEADER_NAME],
    )

    # ------------------------------------------------------------------
    # Internal helpers (auth, repository guard, cookie attachment)
    # ------------------------------------------------------------------

    def _require_repo(request: Request) -> CuriosityRepository:
        repo = getattr(request.app.state, "repo", None)
        if repo is None:
            raise HTTPException(
                status_code=503,
                detail="Database is not connected. Configure MONGODB_URI in backend/.env.",
            )
        return repo

    def _require_orchestrator(request: Request) -> AgentOrchestrator:
        orch = getattr(request.app.state, "orchestrator", None)
        if orch is None:
            raise HTTPException(
                status_code=503,
                detail="Agent orchestrator is not initialized. Check MONGODB_URI configuration.",
            )
        return orch

    def _extract_signed_token(request: Request) -> str | None:
        header_tok = request.headers.get(SESSION_HEADER_NAME)
        if header_tok and header_tok.strip():
            return header_tok.strip()
        auth_header = request.headers.get("authorization", "")
        if auth_header.lower().startswith("bearer "):
            tok = auth_header[7:].strip()
            if tok:
                return tok
        cookie_tok = request.cookies.get(SESSION_COOKIE_NAME)
        if cookie_tok and cookie_tok.strip():
            return cookie_tok.strip()
        return None

    def _get_optional_user_id(request: Request) -> str | None:
        token = _extract_signed_token(request)
        if not token:
            return None
        return verify_signed_token(token, cfg.session_secret)

    def _is_secure_request(request: Request) -> bool:
        proto = (request.headers.get("x-forwarded-proto") or request.url.scheme or "").lower()
        return cfg.is_production or proto == "https"

    def _attach_session(
        response: Response,
        request: Request,
        user_id: str,
        repo: CuriosityRepository | None,
        *,
        is_authenticated: bool | None = None,
    ) -> str:
        signed = sign_user_id(user_id, cfg.session_secret)
        cookie_val = build_session_cookie_header(
            signed,
            max_age=SESSION_MAX_AGE_SECONDS,
            secure=_is_secure_request(request),
        )
        response.headers.append("Set-Cookie", cookie_val)
        response.headers[SESSION_HEADER_NAME] = signed
        if is_authenticated is None and repo is not None:
            user_doc = repo.get_user_public(user_id) or {}
            is_authenticated = bool(user_doc.get("is_authenticated"))
        response.headers[SESSION_AUTH_HEADER_NAME] = "1" if is_authenticated else "0"
        if repo is not None:
            repo.record_session(user_id, signed)
        return signed

    def _ensure_user(request: Request) -> tuple[str, bool, CuriosityRepository]:
        repo = _require_repo(request)
        existing = _get_optional_user_id(request)
        is_new = existing is None
        user_id = existing or new_anonymous_user_id()
        repo.upsert_user(user_id)
        return user_id, is_new, repo

    def _build_personalization_summary(user_id: str, repo: CuriosityRepository) -> PersonalizationSummary:
        prefs = repo.get_preferences(user_id)
        # Ensure any answers not yet scored via /api/quiz/answer still receive server-side rewards
        for entry in payload.answers:
            repo.apply_question_reward(
                user_id=user_id,
                quiz_id=payload.quiz_id,
                question_id=entry.question_id,
                selected_index=entry.selected_index,
            )

        profile = repo.get_interest_profile(user_id)
        topic_stats = profile.get("topic_stats") or {}
        explicit_lower = {s.strip().lower() for s in prefs.explicit_interests if s.strip()}
        merged: dict[str, LearnedTopicItem] = {}
        for topic, stats in topic_stats.items():
            if int(stats.get("interaction_count") or 0) <= 0:
                continue
            key = topic.strip().lower()
            merged[key] = LearnedTopicItem(
                topic=topic,
                score=round(float(stats.get("score") or 0.0), 3),
                interaction_count=int(stats.get("interaction_count") or 0),
                total_active_seconds=round(float(stats.get("total_active_seconds") or 0.0), 1),
                is_explicit=key in explicit_lower,
            )
        for explicit_topic in prefs.explicit_interests:
            clean = explicit_topic.strip()
            if not clean:
                continue
            key = clean.lower()
            if key in merged:
                merged[key].is_explicit = True
            else:
                merged[key] = LearnedTopicItem(
                    topic=clean,
                    score=0.0,
                    interaction_count=0,
                    total_active_seconds=0.0,
                    is_explicit=True,
                )
        items = sorted(
            merged.values(),
            key=lambda x: (-x.interaction_count, -x.score, -int(x.is_explicit), x.topic.lower()),
        )
        return PersonalizationSummary(
            personalization_enabled=prefs.personalization_enabled,
            interaction_count=int(profile.get("interaction_count") or 0),
            learned_topics=items,
            recent_concepts=list(profile.get("recent_concepts") or [])[-10:],
            short_term_active=bool(profile.get("short_term_active")),
            long_term_active=bool(profile.get("long_term_active")),
            last_updated_at=profile.get("last_interaction_at"),
        )

    # ------------------------------------------------------------------
    # Health & Reference
    # ------------------------------------------------------------------

    @app.get("/api/health")
    def health(request: Request) -> dict[str, Any]:
        mongo_mgr: MongoManager = request.app.state.mongo
        db_ok = mongo_mgr.ping() if mongo_mgr.configured else False
        return {
            "status": "ok",
            "backend": "python-fastapi-langgraph",
            "database": "connected" if db_ok else ("configured-unreachable" if mongo_mgr.configured else "unconfigured"),
            "groq_configured": bool(cfg.groq_api_key.strip()),
            "environment": cfg.environment,
        }

    @app.get("/api/subjects")
    def get_subjects() -> dict[str, list[str]]:
        return {"subjects": AVAILABLE_SUBJECTS}

    @app.get("/api/topics/featured")
    def get_featured_topics(request: Request, response: Response) -> dict[str, Any]:
        user_id, is_new, repo = _ensure_user(request)
        prefs = repo.get_preferences(user_id)
        lang, items = select_featured_topics(
            language=prefs.language,
            explicit_interests=prefs.explicit_interests,
            excluded_subjects=prefs.excluded_subjects,
            limit=6,
        )
        response.headers["Cache-Control"] = "no-store, no-cache, must-revalidate"
        if is_new:
            _attach_session(response, request, user_id, repo)
        return {"language": lang, "items": items, "generated_at": now_iso()}

    # ------------------------------------------------------------------
    # Session & Authentication
    # ------------------------------------------------------------------

    @app.post("/api/session")
    def init_session(payload: SessionInitRequest, request: Request, response: Response) -> dict[str, Any]:
        user_id, is_new, repo = _ensure_user(request)
        user_doc = repo.get_user_public(user_id) or {}
        prefs = repo.get_preferences(user_id)

        if payload.initial_interests:
            cleaned = list(
                dict.fromkeys(
                    " ".join(str(x).strip().split())[:60]
                    for x in payload.initial_interests
                    if len(str(x).strip()) >= 2
                )
            )[:20]
            if cleaned:
                prefs.explicit_interests = cleaned
                prefs.onboarding_completed = True
                if payload.language and len(payload.language.strip()) >= 2:
                    prefs.language = payload.language.strip().lower()[:10]
                repo.save_preferences(user_id, prefs)

        _attach_session(response, request, user_id, repo)
        return {
            "user_id": user_id,
            "is_new": is_new,
            "is_authenticated": bool(user_doc.get("is_authenticated")),
            "email": user_doc.get("email"),
            "display_name": user_doc.get("display_name"),
            "preferences": prefs.model_dump(),
            "rewards": repo.build_rewards_summary(user_id).model_dump(),
        }

    @app.post("/api/auth/register")
    def register(payload: RegisterRequest, request: Request, response: Response) -> dict[str, Any]:
        user_id, _, repo = _ensure_user(request)
        try:
            user_doc = repo.register_user(
                user_id=user_id,
                email=payload.email,
                display_name=payload.display_name,
                password_hash=hash_password(payload.password),
            )
        except ValueError as exc:
            raise HTTPException(status_code=409, detail=str(exc)) from exc

        _attach_session(response, request, user_id, repo, is_authenticated=True)
        return {
            "user_id": user_id,
            "is_new": False,
            "is_authenticated": True,
            "email": user_doc.get("email"),
            "display_name": user_doc.get("display_name"),
            "preferences": repo.get_preferences(user_id).model_dump(),
            "rewards": repo.build_rewards_summary(user_id).model_dump(),
        }

    @app.post("/api/auth/login")
    def login(payload: LoginRequest, request: Request, response: Response) -> dict[str, Any]:
        repo = _require_repo(request)
        user_doc = repo.get_user_by_email(payload.email)
        if not user_doc or not verify_password(payload.password, str(user_doc.get("password_hash") or "")):
            raise HTTPException(status_code=401, detail="Invalid email or password.")

        user_id = str(user_doc["user_id"])
        _attach_session(response, request, user_id, repo, is_authenticated=True)
        return {
            "user_id": user_id,
            "is_new": False,
            "is_authenticated": True,
            "email": user_doc.get("email"),
            "display_name": user_doc.get("display_name"),
            "preferences": repo.get_preferences(user_id).model_dump(),
            "rewards": repo.build_rewards_summary(user_id).model_dump(),
        }

    @app.post("/api/auth/logout")
    def logout(request: Request, response: Response) -> dict[str, Any]:
        repo = _require_repo(request)
        token = _extract_signed_token(request)
        if token:
            repo.revoke_session_token(token)
        fresh_user_id = new_anonymous_user_id()
        repo.upsert_user(fresh_user_id)
        prefs = repo.get_preferences(fresh_user_id)
        _attach_session(response, request, fresh_user_id, repo, is_authenticated=False)
        return {
            "user_id": fresh_user_id,
            "is_new": True,
            "is_authenticated": False,
            "email": None,
            "display_name": None,
            "preferences": prefs.model_dump(),
            "rewards": repo.build_rewards_summary(fresh_user_id).model_dump(),
        }

    @app.delete("/api/user/data")
    def delete_user_data(request: Request, response: Response) -> dict[str, str]:
        repo = _require_repo(request)
        user_id = _get_optional_user_id(request)
        if user_id:
            repo.delete_all_user_data(user_id)
        cookie_val = build_session_cookie_header(
            "",
            max_age=0,
            secure=_is_secure_request(request),
        )
        response.headers.append("Set-Cookie", cookie_val)
        return {"status": "user_data_deleted"}

    # ------------------------------------------------------------------
    # Preferences, Interactions & Personalization
    # ------------------------------------------------------------------

    @app.get("/api/preferences")
    def get_preferences(request: Request, response: Response) -> dict[str, Any]:
        user_id, is_new, repo = _ensure_user(request)
        if is_new:
            _attach_session(response, request, user_id, repo)
        return repo.get_preferences(user_id).model_dump()

    @app.patch("/api/preferences")
    def patch_preferences(
        payload: PreferencesPatchRequest,
        request: Request,
        response: Response,
    ) -> dict[str, Any]:
        user_id, is_new, repo = _ensure_user(request)
        prefs = repo.get_preferences(user_id)

        if payload.explicit_interests is not None:
            prefs.explicit_interests = list(
                dict.fromkeys(" ".join(x.split())[:60] for x in payload.explicit_interests if len(x.strip()) >= 2)
            )[:25]
        if payload.excluded_subjects is not None:
            prefs.excluded_subjects = [x.strip()[:60] for x in payload.excluded_subjects if x.strip()][:20]
        if payload.add_interest:
            clean = " ".join(payload.add_interest.strip().split())[:60]
            if len(clean) >= 2:
                if clean.lower() not in {x.lower() for x in prefs.explicit_interests}:
                    prefs.explicit_interests.append(clean)
                prefs.excluded_subjects = [
                    x for x in prefs.excluded_subjects if x.lower() != clean.lower()
                ]
        if payload.remove_interest:
            target = payload.remove_interest.strip().lower()
            prefs.explicit_interests = [x for x in prefs.explicit_interests if x.lower() != target]
        if payload.subject_weights is not None:
            prefs.subject_weights = {
                str(k).strip()[:60]: max(0.3, min(1.8, float(v)))
                for k, v in payload.subject_weights.items()
            }
        if payload.subject_feedback and len(payload.subject_feedback) == 2:
            clean_subj = " ".join(str(payload.subject_feedback[0]).strip().split())[:60]
            direction = str(payload.subject_feedback[1]).strip().lower()
            if clean_subj:
                if direction == "more":
                    prefs.subject_weights[clean_subj] = 1.35
                    prefs.excluded_subjects = [
                        x for x in prefs.excluded_subjects if x.lower() != clean_subj.lower()
                    ]
                elif direction == "less":
                    prefs.subject_weights[clean_subj] = 0.5
                else:
                    prefs.subject_weights.pop(clean_subj, None)
        if payload.complexity is not None:
            prefs.complexity = payload.complexity
        if payload.preferred_length is not None:
            prefs.preferred_length = payload.preferred_length
        if payload.language is not None:
            candidate = payload.language.strip().lower()[:2]
            prefs.language = candidate if candidate in {"en", "es", "fr", "de", "hi", "ja"} else "en"
        if payload.personalization_enabled is not None:
            prefs.personalization_enabled = payload.personalization_enabled
        if payload.onboarding_completed is not None:
            prefs.onboarding_completed = payload.onboarding_completed
        elif prefs.explicit_interests:
            prefs.onboarding_completed = True

        repo.save_preferences(user_id, prefs)
        if is_new:
            _attach_session(response, request, user_id, repo)
        return prefs.model_dump()

    @app.post("/api/interactions")
    def post_interactions(
        payload: InteractionsBatchRequest,
        request: Request,
        response: Response,
    ) -> dict[str, Any]:
        user_id, is_new, repo = _ensure_user(request)
        prefs = repo.get_preferences(user_id)
        if not prefs.personalization_enabled:
            if is_new:
                _attach_session(response, request, user_id, repo)
            return {
                "accepted": 0,
                "duplicates_ignored": 0,
                "profile_updated": False,
            }
        orch = _require_orchestrator(request)
        result = orch.run_interest_analysis(
            user_id,
            [ev.model_dump() for ev in payload.events],
        )
        accepted = int(result.get("processed_count") or 0)
        if is_new:
            _attach_session(response, request, user_id, repo)
        return {
            "accepted": accepted,
            "duplicates_ignored": int(result.get("skipped_duplicates") or 0),
            "profile_updated": accepted > 0,
        }

    @app.get("/api/personalization")
    def get_personalization(request: Request, response: Response) -> dict[str, Any]:
        user_id, is_new, repo = _ensure_user(request)
        if is_new:
            _attach_session(response, request, user_id, repo)
        return _build_personalization_summary(user_id, repo).model_dump()

    @app.post("/api/personalization/reset")
    def reset_personalization(request: Request, response: Response) -> dict[str, Any]:
        user_id, is_new, repo = _ensure_user(request)
        repo.reset_interest_profile(user_id)
        if is_new:
            _attach_session(response, request, user_id, repo)
        return {"status": "learned_profile_reset"}

    # ------------------------------------------------------------------
    # Discover Feed (Recommendation Agent)
    # ------------------------------------------------------------------

    @app.get("/api/feed")
    async def get_feed(
        request: Request,
        response: Response,
        limit: int = Query(default=5, ge=1, le=5),
        exclude: str = Query(default=""),
        avoid: str = Query(default=""),
    ) -> dict[str, Any]:
        user_id, is_new, repo = _ensure_user(request)
        orch = _require_orchestrator(request)
        exclude_ids = [s.strip() for s in exclude.split(",") if s.strip()][:80]
        avoid_headings = [s.strip() for s in avoid.split("||") if s.strip()][-20:]

        result = await orch.run_recommendations(
            user_id=user_id,
            limit=limit,
            exclude_content_ids=exclude_ids,
            avoid_headings=avoid_headings,
        )
        cards = result.get("cards") or []
        if is_new:
            _attach_session(response, request, user_id, repo)
        response.headers["Cache-Control"] = "no-store, no-cache, must-revalidate"
        return FeedResponse(
            items=cards,
            next_cursor=cards[-1]["content_id"] if cards else None,
            has_more=True,
            generated_count=len(cards),
            reused_count=0,
        ).model_dump()

    @app.post("/api/feed/generate")
    async def post_feed_generate(
        payload: FeedGenerateRequest,
        request: Request,
        response: Response,
    ) -> dict[str, Any]:
        user_id, is_new, repo = _ensure_user(request)
        orch = _require_orchestrator(request)
        result = await orch.run_recommendations(
            user_id=user_id,
            limit=payload.count,
            exclude_content_ids=payload.exclude_content_ids,
            avoid_headings=payload.avoid_headings,
        )
        cards = result.get("cards") or []
        if is_new:
            _attach_session(response, request, user_id, repo)
        response.headers["Cache-Control"] = "no-store, no-cache, must-revalidate"
        return FeedResponse(
            items=cards,
            next_cursor=cards[-1]["content_id"] if cards else None,
            has_more=True,
            generated_count=len(cards),
            reused_count=0,
        ).model_dump()

    # ------------------------------------------------------------------
    # Knowledge Carousels (Knowledge Generation Agent)
    # ------------------------------------------------------------------

    @app.get("/api/knowledge")
    def list_knowledge(request: Request, response: Response) -> dict[str, Any]:
        user_id, is_new, repo = _ensure_user(request)
        items = repo.list_carousels(user_id, limit=20)
        if is_new:
            _attach_session(response, request, user_id, repo)
        return {"items": items}

    @app.post("/api/knowledge/generate")
    async def generate_knowledge(
        payload: KnowledgeGenerateRequest,
        request: Request,
        response: Response,
    ) -> dict[str, Any]:
        user_id, is_new, repo = _ensure_user(request)
        orch = _require_orchestrator(request)
        prefs = repo.get_preferences(user_id)
        result = await orch.run_knowledge_generation(
            user_id=user_id,
            topic=payload.topic,
            language=prefs.language,
            difficulty=prefs.complexity,
            preferred_length=prefs.preferred_length,
        )
        carousel = result.get("carousel")
        if not carousel:
            raise HTTPException(status_code=500, detail="Could not generate knowledge guide.")
        if is_new:
            _attach_session(response, request, user_id, repo)
        return {"carousel": carousel}

    @app.get("/api/knowledge/{carousel_id}")
    def get_knowledge_detail(
        carousel_id: str,
        request: Request,
        response: Response,
    ) -> dict[str, Any]:
        user_id, is_new, repo = _ensure_user(request)
        carousel = repo.get_carousel(user_id, carousel_id)
        if not carousel:
            raise HTTPException(status_code=404, detail="Knowledge guide not found.")
        if is_new:
            _attach_session(response, request, user_id, repo)
        return carousel

    # ------------------------------------------------------------------
    # Quizzes, Server-Side Rewards & Collectible Characters
    # ------------------------------------------------------------------

    @app.post("/api/quiz/generate")
    async def generate_quiz(
        payload: QuizGenerateRequest,
        request: Request,
        response: Response,
    ) -> JSONResponse:
        user_id, is_new, repo = _ensure_user(request)
        history = repo.get_quiz_history(user_id)
        topic_lower = payload.topic.strip().lower()
        existing = next(
            (
                att
                for att in history.recent_attempts
                if att.content_id == payload.content_id or att.topic.strip().lower() == topic_lower
            ),
            None,
        )
        if existing is not None:
            res = JSONResponse(
                content={
                    "detail": "You have already completed the quiz for this topic.",
                    "already_completed": True,
                    "attempt": existing.model_dump(),
                },
                status_code=409,
            )
            if is_new:
                _attach_session(res, request, user_id, repo)
            return res

        orch = _require_orchestrator(request)
        prefs = repo.get_preferences(user_id)
        result = await orch.run_quiz_generation(
            {
                "user_id": user_id,
                "content_id": payload.content_id,
                "topic": payload.topic,
                "subject": payload.subject,
                "content_text": payload.content_text,
                "related_concepts": payload.related_concepts,
                "difficulty": payload.difficulty or prefs.complexity,
                "question_count": payload.question_count,
                "previous_questions": payload.previous_questions,
                "attempt_seed": payload.attempt_seed,
                "attempt": 0,
                "max_attempts": 2,
            }
        )
        quiz = result.get("quiz")
        if not quiz:
            raise HTTPException(status_code=500, detail="Could not generate quiz.")
        res = JSONResponse(content={"quiz": quiz})
        if is_new:
            _attach_session(res, request, user_id, repo)
        return res

    @app.post("/api/quiz/answer")
    def answer_quiz_question(
        payload: QuizSingleAnswerRequest,
        request: Request,
        response: Response,
    ) -> JSONResponse:
        user_id, is_new, repo = _ensure_user(request)
        outcome = repo.apply_question_reward(
            user_id=user_id,
            quiz_id=payload.quiz_id,
            question_id=payload.question_id,
            selected_index=payload.selected_index,
        )
        status_code = 200 if outcome.get("ok") else int(outcome.get("status") or 400)
        body = outcome["data"] if outcome.get("ok") else {"detail": outcome.get("detail")}
        res = JSONResponse(content=body, status_code=status_code)
        if is_new:
            _attach_session(res, request, user_id, repo)
        return res

    @app.post("/api/quiz/submit")
    def submit_quiz(
        payload: QuizAttemptSubmission,
        request: Request,
        response: Response,
    ) -> dict[str, Any]:
        user_id, is_new, repo = _ensure_user(request)
        quiz = repo.get_quiz(user_id, payload.quiz_id)
        if not quiz:
            raise HTTPException(status_code=404, detail="Quiz session not found.")

        answer_key = {
            str(q["question_id"]): int(q["correctAnswer"])
            for q in (quiz.get("questions") or [])
        }
        total = max(len(payload.answers), len(answer_key))
        correct = sum(
            1
            for entry in payload.answers
            if answer_key.get(entry.question_id) == entry.selected_index
        )
        accuracy = round((correct / max(1, total)) * 100)
        record = repo.save_quiz_attempt(
            user_id,
            {
                "attempt_id": f"att_{secrets.token_hex(6)}",
                "submission_id": payload.submission_id,
                "quiz_id": payload.quiz_id,
                "content_id": payload.content_id,
                "topic": payload.topic,
                "subject": payload.subject,
                "difficulty": payload.difficulty,
                "score": correct,
                "total_questions": total,
                "correct_answers": correct,
                "accuracy_percent": accuracy,
                "completed_at": now_iso(),
                "reward_metadata": {
                    "xp_eligible": True,
                    "base_xp_potential": max(
                        0,
                        correct * QUIZ_CORRECT_COIN_REWARD - (total - correct) * QUIZ_WRONG_COIN_PENALTY,
                    ),
                    "streak_eligible": accuracy >= 50,
                },
            },
        )
        # Ensure any answers not yet scored via /api/quiz/answer still receive server-side rewards
        for entry in payload.answers:
            repo.apply_question_reward(
                user_id=user_id,
                quiz_id=payload.quiz_id,
                question_id=entry.question_id,
                selected_index=entry.selected_index,
            )

        profile = repo.get_interest_profile(user_id)
        updated_profile = apply_quiz_signal_to_profile(profile, payload.subject, accuracy)
        repo.save_interest_profile(user_id, updated_profile)
        if is_new:
            _attach_session(response, request, user_id, repo)
        return record.model_dump()

    @app.get("/api/quiz/history")
    def get_quiz_history(request: Request, response: Response) -> dict[str, Any]:
        user_id, is_new, repo = _ensure_user(request)
        if is_new:
            _attach_session(response, request, user_id, repo)
        return repo.get_quiz_history(user_id).model_dump()

    @app.get("/api/rewards")
    def get_rewards(request: Request, response: Response) -> dict[str, Any]:
        user_id, is_new, repo = _ensure_user(request)
        if is_new:
            _attach_session(response, request, user_id, repo)
        response.headers["Cache-Control"] = "no-store"
        return repo.build_rewards_summary(user_id).model_dump()

    @app.post("/api/characters/select")
    def select_character(
        payload: CharacterSelectRequest,
        request: Request,
        response: Response,
    ) -> JSONResponse:
        user_id, is_new, repo = _ensure_user(request)
        outcome = repo.select_character(user_id, payload.character_id)
        status_code = 200 if outcome.get("ok") else int(outcome.get("status") or 400)
        body = outcome["data"] if outcome.get("ok") else {"detail": outcome.get("detail")}
        res = JSONResponse(content=body, status_code=status_code)
        if is_new:
            _attach_session(res, request, user_id, repo)
        return res

    return app


app = create_app()
