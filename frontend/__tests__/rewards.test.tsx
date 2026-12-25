import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import React from "react";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import {
  CHARACTER_CATALOG,
  QUIZ_CORRECT_COIN_REWARD,
  QUIZ_WRONG_COIN_PENALTY,
  computeUnlockedCharacterIds,
} from "@/lib/characters";
import {
  buildRewardsSummary,
  processRemainingQuizRewards,
  processSingleQuizAnswerReward,
  selectCharacterForUser,
} from "@/lib/server/rewards";
import { submitQuizAttemptForUser } from "@/lib/server/quiz-generator";
import { deleteAllUserData, getOrCreateRewards, getStore } from "@/lib/server/store";
import type { QuizPayload } from "@/schemas/content";
import { CompanionMascot } from "@/components/characters/CompanionMascot";
import { CoinIndicator } from "@/components/rewards/CoinIndicator";
import { UnlockCelebrationModal } from "@/components/characters/UnlockCelebrationModal";
import { CharacterCollectionView } from "@/components/characters/CharacterCollectionView";
import { useAppStore } from "@/stores/useAppStore";

function seedQuiz(quizId: string, contentId: string, topic = "Quantum Entanglement"): QuizPayload {
  const payload: QuizPayload = {
    quiz_id: quizId,
    content_id: contentId,
    topic,
    subject: "Physics",
    difficulty: "intermediate",
    takeaway: "Entangled particles share correlated measurement outcomes.",
    generation_model: "test-seed",
    created_at: new Date().toISOString(),
    questions: [
      {
        question_id: "q1",
        question: "What property links two entangled particles?",
        options: ["Shared quantum state", "Identical mass only", "Gravity waves", "Thermal glow"],
        correctAnswer: 0,
        explanation: "Their composite quantum state cannot be factored independently.",
        concept_reference: "Quantum state",
      },
      {
        question_id: "q2",
        question: "Can entanglement send faster-than-light messages?",
        options: ["Yes always", "No", "Only in space", "Only with lasers"],
        correctAnswer: 1,
        explanation: "Measurement outcomes appear random locally, preventing FTL signaling.",
        concept_reference: "No-communication",
      },
      {
        question_id: "q3",
        question: "Which phenomenon breaks classical local hidden variables?",
        options: ["Ohms law", "Bell inequality violation", "Viscosity", "Diffusion"],
        correctAnswer: 1,
        explanation: "Experiments violate Bell inequalities, ruling out local hidden variables.",
        concept_reference: "Bell test",
      },
      {
        question_id: "q4",
        question: "What describes measuring one entangled partner?",
        options: [
          "Correlated outcome instantly determined",
          "Both particles disappear",
          "Energy doubles",
          "Time stops",
        ],
        correctAnswer: 0,
        explanation: "Measuring one fixes the correlated state distribution of the pair.",
        concept_reference: "Correlation",
      },
    ],
  };
  getStore().quizCatalog.set(quizId, payload);
  return payload;
}

describe("Quiz Rewards & Character Collection Engine", () => {
  const testUsers: string[] = [];

  function makeUser(prefix: string): string {
    const id = `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    testUsers.push(id);
    return id;
  }

  beforeEach(() => {
    useAppStore.getState().resetClientState();
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    for (const id of testUsers.splice(0, testUsers.length)) {
      deleteAllUserData(id);
    }
  });

  it("awards +5 coins for correct answers and deducts -1 coin for wrong answers with floor at 0", () => {
    const user = makeUser("usr_basic");
    const quiz = seedQuiz("quiz_basic_1", "cnt_basic_1");

    // Wrong answer at 0 balance floors at 0
    const wrongAtZero = processSingleQuizAnswerReward({
      userId: user,
      quizId: quiz.quiz_id,
      questionId: "q1",
      selectedIndex: 2,
    });
    expect(wrongAtZero.ok).toBe(true);
    if (!wrongAtZero.ok) return;
    expect(wrongAtZero.data.is_correct).toBe(false);
    expect(wrongAtZero.data.coin_delta).toBe(-QUIZ_WRONG_COIN_PENALTY);
    expect(wrongAtZero.data.applied_delta).toBe(0);
    expect(wrongAtZero.data.rewards.coin_balance).toBe(0);
    expect(wrongAtZero.data.rewards.lifetime_coins_earned).toBe(0);

    // Correct answer awards +5
    const correct = processSingleQuizAnswerReward({
      userId: user,
      quizId: quiz.quiz_id,
      questionId: "q2",
      selectedIndex: 1,
    });
    expect(correct.ok).toBe(true);
    if (!correct.ok) return;
    expect(correct.data.is_correct).toBe(true);
    expect(correct.data.coin_delta).toBe(QUIZ_CORRECT_COIN_REWARD);
    expect(correct.data.applied_delta).toBe(5);
    expect(correct.data.rewards.coin_balance).toBe(5);
    expect(correct.data.rewards.lifetime_coins_earned).toBe(5);

    // Subsequent wrong answer deducts -1 -> 4, lifetime remains 5
    const wrong = processSingleQuizAnswerReward({
      userId: user,
      quizId: quiz.quiz_id,
      questionId: "q3",
      selectedIndex: 0,
    });
    expect(wrong.ok).toBe(true);
    if (!wrong.ok) return;
    expect(wrong.data.is_correct).toBe(false);
    expect(wrong.data.applied_delta).toBe(-1);
    expect(wrong.data.rewards.coin_balance).toBe(4);
    expect(wrong.data.rewards.lifetime_coins_earned).toBe(5);
  });

  it("prevents duplicate coin awards from retries, repeated clicks, and final quiz submission", () => {
    const user = makeUser("usr_dedupe");
    const quiz = seedQuiz("quiz_dedupe_1", "cnt_dedupe_1");

    const first = processSingleQuizAnswerReward({
      userId: user,
      quizId: quiz.quiz_id,
      questionId: "q1",
      selectedIndex: 0,
    });
    expect(first.ok && first.data.rewards.coin_balance).toBe(5);

    // Retry same question with correct or different index
    const retry = processSingleQuizAnswerReward({
      userId: user,
      quizId: quiz.quiz_id,
      questionId: "q1",
      selectedIndex: 0,
    });
    expect(retry.ok).toBe(true);
    if (!retry.ok) return;
    expect(retry.data.already_answered).toBe(true);
    expect(retry.data.coin_delta).toBe(0);
    expect(retry.data.rewards.coin_balance).toBe(5);

    // Final submit should only award remaining unanswered questions (q2 correct +5, q3 wrong -1, q4 correct +5 => net +9)
    const submitRes = submitQuizAttemptForUser({
      userId: user,
      submission: {
        submission_id: "qsub_dedupe_test_01",
        quiz_id: quiz.quiz_id,
        content_id: quiz.content_id,
        topic: quiz.topic,
        subject: quiz.subject,
        difficulty: quiz.difficulty,
        answers: [
          { question_id: "q1", selected_index: 0, correct_index: 0 },
          { question_id: "q2", selected_index: 1, correct_index: 1 },
          { question_id: "q3", selected_index: 0, correct_index: 1 },
          { question_id: "q4", selected_index: 0, correct_index: 0 },
        ],
      },
    });
    expect(submitRes.net_coin_delta).toBe(9);
    expect(submitRes.rewards.coin_balance).toBe(14);
    expect(submitRes.rewards.lifetime_coins_earned).toBe(15);

    // Duplicate quiz submission yields 0 extra coins
    const dupSubmit = submitQuizAttemptForUser({
      userId: user,
      submission: {
        submission_id: "qsub_dedupe_test_02",
        quiz_id: quiz.quiz_id,
        content_id: quiz.content_id,
        topic: quiz.topic,
        subject: quiz.subject,
        difficulty: quiz.difficulty,
        answers: [
          { question_id: "q1", selected_index: 0, correct_index: 0 },
          { question_id: "q2", selected_index: 1, correct_index: 1 },
          { question_id: "q3", selected_index: 1, correct_index: 1 },
          { question_id: "q4", selected_index: 0, correct_index: 0 },
        ],
      },
    });
    expect(dupSubmit.already_submitted).toBe(true);
    expect(dupSubmit.net_coin_delta).toBe(0);
    expect(dupSubmit.rewards.coin_balance).toBe(14);
  });

  it("ignores untrusted client-side correct_index for unknown quizzes when awarding coins", () => {
    const user = makeUser("usr_untrusted");
    const outcome = processRemainingQuizRewards({
      userId: user,
      quizId: "quiz_forged_not_on_server",
      answers: [
        { question_id: "q1", selected_index: 0 },
        { question_id: "q2", selected_index: 0 },
      ],
    });
    expect(outcome.net_coin_delta).toBe(0);
    expect(outcome.rewards.coin_balance).toBe(0);
    expect(outcome.rewards.lifetime_coins_earned).toBe(0);
  });

  it("unlocks characters permanently at exact lifetime coin milestones (50, 100, 175, 275, 400)", () => {
    expect(computeUnlockedCharacterIds(0)).toEqual(["curio"]);
    expect(computeUnlockedCharacterIds(49)).toEqual(["curio"]);
    expect(computeUnlockedCharacterIds(50)).toEqual(["curio", "fynix"]);
    expect(computeUnlockedCharacterIds(100)).toEqual(["curio", "fynix", "ollie"]);
    expect(computeUnlockedCharacterIds(175)).toEqual(["curio", "fynix", "ollie", "mochi"]);
    expect(computeUnlockedCharacterIds(275)).toEqual(["curio", "fynix", "ollie", "mochi", "pip"]);
    expect(computeUnlockedCharacterIds(400)).toEqual([
      "curio",
      "fynix",
      "ollie",
      "mochi",
      "pip",
      "bloop",
    ]);

    const user = makeUser("usr_unlock_perm");
    const rec = getOrCreateRewards(user);
    rec.coin_balance = 45;
    rec.lifetime_coins_earned = 45;
    rec.unlocked_character_ids = ["curio"];

    const quiz = seedQuiz("quiz_milestone_1", "cnt_milestone_1");
    const hit50 = processSingleQuizAnswerReward({
      userId: user,
      quizId: quiz.quiz_id,
      questionId: "q1",
      selectedIndex: 0,
    });
    expect(hit50.ok).toBe(true);
    if (!hit50.ok) return;
    expect(hit50.data.newly_unlocked_characters).toEqual(["fynix"]);
    expect(hit50.data.rewards.unlocked_character_ids).toContain("fynix");

    // Lose coins afterwards — Fynix MUST stay permanently unlocked
    const loss = processSingleQuizAnswerReward({
      userId: user,
      quizId: quiz.quiz_id,
      questionId: "q2",
      selectedIndex: 0,
    });
    expect(loss.ok).toBe(true);
    if (!loss.ok) return;
    expect(loss.data.rewards.coin_balance).toBe(49);
    expect(loss.data.rewards.lifetime_coins_earned).toBe(50);
    expect(loss.data.rewards.unlocked_character_ids).toContain("fynix");
  });

  it("allows free selection of unlocked characters, blocks locked ones, and isolates users", () => {
    const userA = makeUser("usr_iso_a");
    const userB = makeUser("usr_iso_b");

    // Locked selection rejected with 403
    const lockedAttempt = selectCharacterForUser({ userId: userA, characterId: "fynix" });
    expect(lockedAttempt.ok).toBe(false);
    if (lockedAttempt.ok) return;
    expect(lockedAttempt.status).toBe(403);

    // Grant lifetime coins to userA only
    const recA = getOrCreateRewards(userA);
    recA.coin_balance = 60;
    recA.lifetime_coins_earned = 60;
    recA.unlocked_character_ids = ["curio", "fynix"];

    const selectRes = selectCharacterForUser({ userId: userA, characterId: "fynix" });
    expect(selectRes.ok).toBe(true);
    if (!selectRes.ok) return;
    expect(selectRes.rewards.selected_character_id).toBe("fynix");
    // Zero coin deduction on selection
    expect(selectRes.rewards.coin_balance).toBe(60);

    // User B stays completely isolated at 0 coins with Curio
    const summaryB = buildRewardsSummary(userB);
    expect(summaryB.coin_balance).toBe(0);
    expect(summaryB.selected_character_id).toBe("curio");
    expect(summaryB.unlocked_character_ids).toEqual(["curio"]);
  });

  it("renders all 6 CompanionMascot illustrations, CoinIndicator, UnlockCelebrationModal, and CharacterCollectionView", async () => {
    for (const def of CHARACTER_CATALOG) {
      const { unmount } = render(
        <CompanionMascot characterId={def.id} expression="happy" size={80} />
      );
      expect(screen.getByRole("img")).toBeTruthy();
      unmount();
    }

    const user = makeUser("usr_ui");
    const rec = getOrCreateRewards(user);
    rec.coin_balance = 65;
    rec.lifetime_coins_earned = 65;
    rec.unlocked_character_ids = ["curio", "fynix"];
    const summary = buildRewardsSummary(user);

    useAppStore.getState().setSession(user, {
      explicit_interests: [],
      excluded_subjects: [],
      subject_weights: {},
      complexity: "intermediate",
      preferred_length: "balanced",
      language: "en",
      personalization_enabled: true,
      onboarding_completed: true,
    }, { rewards: summary });

    render(<CoinIndicator />);
    expect(screen.getByText("65")).toBeTruthy();

    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input);
        if (url.includes("/api/characters/select") && init?.method === "POST") {
          const updated = {
            ...summary,
            selected_character_id: "fynix" as const,
            characters: summary.characters.map((c) => ({
              ...c,
              selected: c.id === "fynix",
            })),
          };
          return new Response(JSON.stringify(updated), { status: 200 });
        }
        return new Response(JSON.stringify(summary), { status: 200 });
      })
    );

    const { unmount: unmountCollection } = render(<CharacterCollectionView />);
    await waitFor(() => {
      expect(screen.getByText("Your Reading Companions")).toBeTruthy();
    });
    expect(screen.getByRole("button", { name: "Equip Fynix" })).toBeTruthy();
    expect(screen.getByText("Bloop")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Equip Fynix" }));
    await waitFor(() => {
      expect(screen.getByText("Fynix is now your active quiz companion.")).toBeTruthy();
    });
    unmountCollection();

    const onClose = vi.fn();
    render(<UnlockCelebrationModal characterId="fynix" onClose={onClose} />);
    expect(screen.getByText("New Companion Unlocked")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Equip Fynix" })).toBeTruthy();
  });
});
