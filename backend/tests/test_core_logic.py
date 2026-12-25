"""Stdlib-only unit tests for Curiosity Python backend core logic.

Runnable immediately with:
    python3 -m unittest discover -s backend/tests -p "test_core_logic.py" -v
"""

from __future__ import annotations

import ast
import sys
import unittest
from pathlib import Path

BACKEND_ROOT = Path(__file__).resolve().parents[1]
if str(BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(BACKEND_ROOT))

from app.core.scoring import (
    apply_events_to_profile,
    apply_quiz_signal_to_profile,
    compute_interaction_feedback,
    cosine_similarity,
    rank_diverse_concepts,
)
from app.core.security import (
    hash_password,
    new_anonymous_user_id,
    sign_user_id,
    verify_password,
    verify_signed_token,
)
from app.core.taxonomy import AVAILABLE_SUBJECTS, CONCEPT_TAXONOMY, resolve_palette_for_subject


class SecurityCoreTests(unittest.TestCase):
    def test_scrypt_hash_and_verify_roundtrip(self) -> None:
        pw_hash = hash_password("Curiosity!2026")
        self.assertIn(":", pw_hash)
        salt_hex, dk_hex = pw_hash.split(":", 1)
        self.assertEqual(len(salt_hex), 32)
        self.assertEqual(len(dk_hex), 128)  # 64-byte derived key matching Node scryptSync
        self.assertTrue(verify_password("Curiosity!2026", pw_hash))
        self.assertFalse(verify_password("wrong-password", pw_hash))
        self.assertFalse(verify_password("Curiosity!2026", "malformed"))

    def test_hmac_session_signing_and_tamper_rejection(self) -> None:
        secret = "test-only-ephemeral-secret"
        uid = new_anonymous_user_id()
        self.assertTrue(uid.startswith("usr_"))
        token = sign_user_id(uid, secret)
        self.assertEqual(verify_signed_token(token, secret), uid)
        self.assertIsNone(verify_signed_token(token + "tampered", secret))
        self.assertIsNone(verify_signed_token(token, "other-secret"))
        self.assertIsNone(verify_signed_token("bad.token", secret))


class ScoringAndRecommendationTests(unittest.TestCase):
    def test_interaction_feedback_rewards_dwell_and_penalizes_quick_skip(self) -> None:
        _, dwell_score = compute_interaction_feedback(
            {
                "event_type": "dwell",
                "active_ms": 50_000,
                "estimated_read_seconds": 45,
                "scroll_depth": 0.9,
                "is_revisit": True,
            }
        )
        _, skip_score = compute_interaction_feedback(
            {
                "event_type": "quick_skip",
                "active_ms": 800,
                "estimated_read_seconds": 45,
                "scroll_depth": 0.05,
            }
        )
        self.assertGreater(dwell_score, 0.7)
        self.assertLess(skip_score, 0.0)

    def test_short_and_long_term_ema_profiles_update_independently(self) -> None:
        profile = apply_events_to_profile(
            {},
            [
                {
                    "event_id": "e1",
                    "concept_id": "quantum_entanglement",
                    "subject": "Physics",
                    "event_type": "dwell",
                    "active_ms": 48_000,
                    "estimated_read_seconds": 45,
                    "scroll_depth": 0.95,
                    "is_revisit": False,
                }
            ],
        )
        self.assertEqual(profile["interaction_count"], 1)
        self.assertTrue(profile["short_term_active"])
        self.assertFalse(profile["long_term_active"])
        st = profile["short_term_stats"]["Physics"]
        lt = profile["long_term_stats"]["Physics"]
        self.assertGreater(st, lt)

        profile = apply_quiz_signal_to_profile(profile, "Physics", 100)
        profile = apply_quiz_signal_to_profile(profile, "Mathematics", 75)
        self.assertTrue(profile["long_term_active"])

    def test_cosine_similarity(self) -> None:
        self.assertAlmostEqual(cosine_similarity([1.0, 0.0], [1.0, 0.0]), 1.0, places=6)
        self.assertAlmostEqual(cosine_similarity([1.0, 0.0], [0.0, 1.0]), 0.0, places=6)
        self.assertEqual(cosine_similarity([], [1.0]), 0.0)

    def test_diverse_ranking_respects_exclusions_and_recent_concepts(self) -> None:
        concepts = [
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
        ranked = rank_diverse_concepts(
            concepts,
            {
                "explicit_interests": ["Physics"],
                "excluded_subjects": ["History"],
                "subject_weights": {},
                "complexity": "intermediate",
                "personalization_enabled": True,
            },
            {
                "recent_concepts": ["quantum_entanglement"],
                "exposed_concept_ids": ["special_relativity"],
                "topic_stats": {"Physics": {"score": 0.8}},
            },
            limit=5,
            seed=42,
        )
        self.assertEqual(len(ranked), 5)
        subjects = [c["subject"] for c in ranked]
        ids = [c["concept_id"] for c in ranked]
        self.assertNotIn("History", subjects)
        self.assertNotIn("quantum_entanglement", ids)
        self.assertLessEqual(subjects.count("Physics"), 2)

    def test_taxonomy_subjects_and_palette_lookup(self) -> None:
        self.assertGreaterEqual(len(AVAILABLE_SUBJECTS), 8)
        self.assertEqual(resolve_palette_for_subject("Biology"), "sage_forest")
        self.assertEqual(resolve_palette_for_subject("Custom Origami"), "indigo_lavender")


class ContractParityStaticTests(unittest.TestCase):
    def test_models_define_all_23_content_block_types(self) -> None:
        models_path = BACKEND_ROOT / "app" / "schemas" / "models.py"
        tree = ast.parse(models_path.read_text(encoding="utf-8"))
        block_names: list[str] = []
        for node in tree.body:
            if isinstance(node, ast.AnnAssign) and getattr(node.target, "id", None) == "CONTENT_BLOCK_TYPE_NAMES":
                if isinstance(node.value, ast.Tuple):
                    block_names = [elt.value for elt in node.value.elts if isinstance(elt, ast.Constant)]
        self.assertEqual(len(block_names), 23)
        self.assertEqual(len(set(block_names)), 23)
        self.assertIn("equation", block_names)
        self.assertIn("scatter_chart", block_names)
        self.assertIn("hierarchy_diagram", block_names)

    def test_character_milestones_match_frontend_contract(self) -> None:
        chars_path = BACKEND_ROOT / "app" / "core" / "characters.py"
        source = chars_path.read_text(encoding="utf-8")
        for expected in (
            "QUIZ_CORRECT_COIN_REWARD = 5",
            "QUIZ_WRONG_COIN_PENALTY = 1",
            "unlock_coins=0",
            "unlock_coins=50",
            "unlock_coins=100",
            "unlock_coins=175",
            "unlock_coins=275",
            "unlock_coins=400",
        ):
            self.assertIn(expected, source)

        try:
            from app.core.characters import (
                build_character_progress_list,
                compute_unlocked_character_ids,
            )
        except ModuleNotFoundError:
            self.skipTest("pydantic not installed in this container; static AST checks verified.")

        self.assertEqual(compute_unlocked_character_ids(0), ["curio"])
        self.assertEqual(compute_unlocked_character_ids(50), ["curio", "fynix"])
        self.assertEqual(
            compute_unlocked_character_ids(400),
            ["curio", "fynix", "ollie", "mochi", "pip", "bloop"],
        )
        # Permanent unlock preserved even if existing list contains higher character.
        self.assertIn("ollie", compute_unlocked_character_ids(20, ["curio", "ollie"]))
        progress = build_character_progress_list(50, ["curio", "fynix"], "fynix")
        selected = [c for c in progress if c.selected]
        self.assertEqual(selected[0].id, "fynix")


if __name__ == "__main__":
    unittest.main()
