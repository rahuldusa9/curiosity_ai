import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import {
  evaluateAnswerChoice,
  generateQuizForDiscoverTopic,
  submitQuizAttemptForUser,
  validateAndNormalizeQuizQuestions,
} from "@/lib/server/quiz-generator";
import { deleteAllUserData, getUserQuizHistory } from "@/lib/server/store";
import { CurioQuizModal } from "@/components/quiz/CurioQuizModal";
import { CurioMascot, type CurioExpression } from "@/components/quiz/CurioMascot";
import { QuizTransitionCard } from "@/components/quiz/QuizTransitionCard";
import { DiscoverFeed } from "@/components/discover/DiscoverFeed";
import { KnowledgeWorkspace } from "@/components/knowledge/KnowledgeWorkspace";
import { selectCuteEnglishVoice } from "@/lib/quiz-audio";
import { useAppStore } from "@/stores/useAppStore";
import type { DiscoverCard, KnowledgeCarousel, QuizPayload } from "@/schemas/content";

const SAMPLE_CARD: DiscoverCard = {
  schema_version: 1,
  content_id: "cnt_test_bh",
  concept_id: "event_horizon",
  concept: "How Black Holes Work",
  subject: "Physics",
  difficulty: "intermediate",
  language: "en",
  summary_blurb:
    "Inside the event horizon, the gravitational escape velocity exceeds the speed of light.",
  design: {
    palette: "midnight_navy",
    composition: "editorial",
    heading_scale: "medium",
    density: "balanced",
    accent_emphasis: "editorial",
  },
  blocks: [
    { type: "heading", text: "How Black Holes Work" },
    {
      type: "paragraph",
      text: "When a massive star exhausts its nuclear fuel, gravity crushes its core past a critical density. Inside the event horizon, the escape velocity exceeds the speed of light, preventing any photon or signal from returning to distant observers.",
    },
  ],
  related_concepts: ["General Relativity", "Time Dilation"],
  word_count: 42,
  estimated_read_seconds: 30,
  generation_model: "test",
  created_at: new Date().toISOString(),
};

function makeMockQuizPayload(): QuizPayload {
  return {
    quiz_id: "quiz_mock_1",
    content_id: SAMPLE_CARD.content_id,
    topic: SAMPLE_CARD.concept,
    subject: SAMPLE_CARD.subject,
    difficulty: "intermediate",
    takeaway: "The event horizon marks the boundary where escape velocity exceeds light speed.",
    generation_model: "mock/groq",
    created_at: new Date().toISOString(),
    questions: [
      {
        question_id: "q_1",
        question: "Why can't light escape from inside a black hole?",
        options: [
          "Because it has no light source",
          "Because escape velocity exceeds the speed of light",
          "Because it absorbs all colours",
          "Because space freezes solid",
        ],
        correctAnswer: 1,
        explanation: "Inside the event horizon, gravity curves spacetime so escape requires exceeding light speed.",
        concept_reference: "Event Horizon",
      },
      {
        question_id: "q_2",
        question: "What triggers the gravitational collapse of a massive star?",
        options: [
          "Running out of nuclear fuel",
          "Colliding with a comet",
          "Losing its magnetic field",
          "Cool surface winds",
        ],
        correctAnswer: 0,
        explanation: "Without nuclear fusion pressure outward, gravity crushes the core inward.",
        concept_reference: "Stellar Collapse",
      },
      {
        question_id: "q_3",
        question: "Which related physics idea connects closely to strong black-hole gravity?",
        options: [
          "Time Dilation",
          "Photosynthesis",
          "Supply Equilibrium",
          "Page Replacement",
        ],
        correctAnswer: 0,
        explanation: "Intense gravitational fields slow clocks near the horizon through gravitational time dilation.",
        concept_reference: "Time Dilation",
      },
    ],
  };
}

describe("Curio Quick Quizzes — validation, generation fallback, and session isolation", () => {
  beforeEach(() => {
    useAppStore.getState().resetClientState();
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it("validates and normalizes AI-generated questions while rejecting malformed entries", () => {
    const raw = [
      {
        question: "Why does virtual memory use a page table?",
        options: [
          "To map virtual addresses to physical RAM frames",
          "To double physical DRAM capacity chemically",
          "To bypass CPU caches permanently",
          "To delete unused browser tabs automatically",
        ],
        correctAnswer: 0,
        explanation: "Page tables translate each process's virtual pages to actual physical frames.",
        concept_reference: "Virtual Memory",
      },
      {
        // Duplicate option -> should be rejected
        question: "Broken duplicate option question?",
        options: ["Same", "same", "C", "D"],
        correctAnswer: 0,
        explanation: "Should not pass duplicate check.",
      },
      {
        // Out of range correctAnswer -> should be rejected
        question: "Out of range index question?",
        options: ["One", "Two", "Three", "Four"],
        correctAnswer: 9,
        explanation: "Should not pass index check.",
      },
    ];

    const normalized = validateAndNormalizeQuizQuestions(raw, "Virtual Memory", "seed_1");
    expect(normalized).toHaveLength(1);
    expect(normalized[0].options).toHaveLength(4);
    expect(normalized[0].options[normalized[0].correctAnswer]).toBe(
      "To map virtual addresses to physical RAM frames"
    );
  });

  it("evaluates answers accurately and rejects out-of-range selections", () => {
    const q = makeMockQuizPayload().questions[0];
    const ok = evaluateAnswerChoice(q, 1);
    expect(ok.is_correct).toBe(true);
    expect(ok.correct_index).toBe(1);

    const wrong = evaluateAnswerChoice(q, 2);
    expect(wrong.is_correct).toBe(false);
    expect(wrong.correct_index).toBe(1);
    expect(wrong.explanation).toContain("event horizon");

    expect(() => evaluateAnswerChoice(q, 4)).toThrow();
  });

  it("generates a validated quiz grounded in topic content even when Groq fails or returns malformed data", async () => {
    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValue(new Response("not-json", { status: 500 }));

    const quiz = await generateQuizForDiscoverTopic({
      contentId: SAMPLE_CARD.content_id,
      topic: SAMPLE_CARD.concept,
      subject: SAMPLE_CARD.subject,
      contentText:
        "When a massive star exhausts its nuclear fuel, gravity crushes its core past a critical density. Inside the event horizon, the escape velocity exceeds the speed of light, preventing any photon or signal from returning. Distant observers never receive signals from inside.",
      relatedConcepts: SAMPLE_CARD.related_concepts,
      difficulty: "intermediate",
      language: "en",
      questionCount: 4,
    });

    expect(quiz.questions).toHaveLength(4);
    expect(quiz.topic).toBe("How Black Holes Work");
    quiz.questions.forEach((q) => {
      expect(q.options).toHaveLength(4);
      expect(q.correctAnswer).toBeGreaterThanOrEqual(0);
      expect(q.correctAnswer).toBeLessThanOrEqual(3);
      expect(q.explanation.length).toBeGreaterThanOrEqual(10);
    });
    fetchSpy.mockRestore();
  });

  it("isolates quiz history per user and prevents duplicate submissions", () => {
    const userA = "usr_iso_a";
    const userB = "usr_iso_b";
    deleteAllUserData(userA);
    deleteAllUserData(userB);

    const first = submitQuizAttemptForUser({
      userId: userA,
      submission: {
        submission_id: "qsub_unique_1",
        quiz_id: "quiz_missing_1",
        content_id: "cnt_1",
        topic: "How Black Holes Work",
        subject: "Physics",
        difficulty: "intermediate",
        answers: [
          { question_id: "q1", selected_index: 1, correct_index: 1 },
          { question_id: "q2", selected_index: 0, correct_index: 0 },
          { question_id: "q3", selected_index: 2, correct_index: 0 },
        ],
      },
    });

    expect(first.already_submitted).toBe(false);
    expect(first.attempt.score).toBe(2);
    expect(first.attempt.total_questions).toBe(3);
    expect(first.attempt.accuracy_percent).toBe(67);
    expect(first.attempt.reward_metadata.xp_eligible).toBe(true);

    // Duplicate submission_id for same user must be idempotent
    const dup = submitQuizAttemptForUser({
      userId: userA,
      submission: {
        submission_id: "qsub_unique_1",
        quiz_id: "quiz_missing_1",
        content_id: "cnt_1",
        topic: "How Black Holes Work",
        subject: "Physics",
        difficulty: "intermediate",
        answers: [
          { question_id: "q1", selected_index: 1, correct_index: 1 },
          { question_id: "q2", selected_index: 0, correct_index: 0 },
          { question_id: "q3", selected_index: 2, correct_index: 0 },
        ],
      },
    });
    expect(dup.already_submitted).toBe(true);
    expect(getUserQuizHistory(userA)).toHaveLength(1);
    expect(getUserQuizHistory(userB)).toHaveLength(0);

    // Reattempting the same topic with a brand new submission_id must ALSO be blocked
    const reattempt = submitQuizAttemptForUser({
      userId: userA,
      submission: {
        submission_id: "qsub_reattempt_999",
        quiz_id: "quiz_missing_999",
        content_id: "cnt_1_new",
        topic: "how black holes work",
        subject: "Physics",
        difficulty: "intermediate",
        answers: [
          { question_id: "q1", selected_index: 0, correct_index: 0 },
          { question_id: "q2", selected_index: 0, correct_index: 0 },
          { question_id: "q3", selected_index: 0, correct_index: 0 },
        ],
      },
    });
    expect(reattempt.already_submitted).toBe(true);
    expect(getUserQuizHistory(userA)).toHaveLength(1);

    // Deleting User A leaves User B untouched
    submitQuizAttemptForUser({
      userId: userB,
      submission: {
        submission_id: "qsub_unique_b",
        quiz_id: "quiz_missing_2",
        content_id: "cnt_2",
        topic: "Virtual Memory",
        subject: "Computer Science",
        difficulty: "beginner",
        answers: [
          { question_id: "q1", selected_index: 0, correct_index: 0 },
          { question_id: "q2", selected_index: 1, correct_index: 1 },
          { question_id: "q3", selected_index: 2, correct_index: 2 },
        ],
      },
    });

    deleteAllUserData(userA);
    expect(getUserQuizHistory(userA)).toHaveLength(0);
    expect(getUserQuizHistory(userB)).toHaveLength(1);
    deleteAllUserData(userB);
  });

  it("renders CurioMascot across all 5 expressions and selects cheerful feminine voice over deep male voices", () => {
    const expressions: CurioExpression[] = [
      "thinking",
      "excited",
      "happy",
      "confused",
      "celebrating",
    ];
    expressions.forEach((expr) => {
      const { unmount } = render(<CurioMascot expression={expr} />);
      expect(screen.getByRole("img", { name: new RegExp(expr, "i") })).toBeInTheDocument();
      unmount();
    });

    const mockVoices = [
      { name: "Google UK English Male", lang: "en-GB", localService: false },
      { name: "Microsoft David Desktop", lang: "en-US", localService: true },
      { name: "Samantha", lang: "en-US", localService: true },
    ] as unknown as SpeechSynthesisVoice[];

    Object.defineProperty(window, "speechSynthesis", {
      configurable: true,
      value: {
        getVoices: () => mockVoices,
        cancel: vi.fn(),
        speak: vi.fn(),
        addEventListener: vi.fn(),
      },
    });

    const picked = selectCuteEnglishVoice();
    expect(picked?.name).toBe("Samantha");
  });

  it("renders Curio pop-up transition card with speech bubble, Let's Go! and Maybe Later actions", () => {
    const onTakeQuiz = vi.fn();
    const onDismiss = vi.fn();
    render(
      <QuizTransitionCard
        topic="How Black Holes Work"
        subject="Physics"
        onTakeQuiz={onTakeQuiz}
        onDismiss={onDismiss}
      />
    );

    expect(screen.getByRole("img", { name: /Curio/i })).toBeInTheDocument();
    expect(screen.getByText(/Curio/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Let's Go!/i }));
    expect(onTakeQuiz).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole("button", { name: /Maybe Later/i }));
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });

  it("hides Play Fresh Quiz reattempt button once QuizTransitionCard is completed", () => {
    render(
      <QuizTransitionCard
        topic="How Black Holes Work"
        subject="Physics"
        completedResult={{ score: 3, total: 4, accuracy: 75 }}
        onTakeQuiz={vi.fn()}
        onDismiss={vi.fn()}
      />
    );
    expect(screen.getByText(/Curio's quiz complete!/i)).toBeInTheDocument();
    expect(screen.getByText(/Score 3\/4 · 75% accuracy/i)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Play Fresh Quiz/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Let's Go!/i })).not.toBeInTheDocument();
  });

  it("walks through single-question flow, hides answers until checked, toggles audio from OFF default, and shows results", async () => {
    const mockQuiz = makeMockQuizPayload();
    const fetchMock = vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
      const url = typeof input === "string" ? input : input.toString();
      if (url.includes("/api/quiz/generate")) {
        return new Response(JSON.stringify({ quiz: mockQuiz }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }
      if (url.includes("/api/quiz/answer")) {
        const body = JSON.parse(String(init?.body || "{}")) as {
          question_id?: string;
          selected_index?: number;
        };
        const q = mockQuiz.questions.find((item) => item.question_id === body.question_id) || mockQuiz.questions[0];
        const isCorrect = body.selected_index === q.correctAnswer;
        return new Response(
          JSON.stringify({
            is_correct: isCorrect,
            correct_index: q.correctAnswer,
            explanation: q.explanation,
            concept_reference: q.concept_reference,
            coin_delta: isCorrect ? 5 : -1,
            applied_delta: isCorrect ? 5 : -1,
            already_answered: false,
            newly_unlocked_characters: [],
            rewards: {
              coin_balance: isCorrect ? 5 : 0,
              lifetime_coins_earned: isCorrect ? 5 : 0,
              unlocked_character_ids: ["curio"],
              selected_character_id: "curio",
              characters: [],
              recent_transactions: [],
            },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      if (url.includes("/api/quiz/submit")) {
        return new Response(
          JSON.stringify({
            already_submitted: false,
            net_coin_delta: 0,
            newly_unlocked_characters: [],
            attempt: {
              attempt_id: "qat_test_1",
              submission_id: "qsub_test_1",
              user_id: "usr_test",
              quiz_id: mockQuiz.quiz_id,
              content_id: mockQuiz.content_id,
              topic: mockQuiz.topic,
              subject: mockQuiz.subject,
              difficulty: mockQuiz.difficulty,
              score: 3,
              total_questions: 3,
              correct_answers: 3,
              accuracy_percent: 100,
              attempt_number: 1,
              completed_at: new Date().toISOString(),
              reward_metadata: {
                xp_eligible: true,
                base_xp_potential: 45,
                streak_eligible: true,
              },
            },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      return new Response("{}", { status: 404 });
    });

    const onClose = vi.fn();
    const onQuizCompleted = vi.fn();

    const { rerender } = render(
      <CurioQuizModal
        card={SAMPLE_CARD}
        contentText="Inside the event horizon, the escape velocity exceeds the speed of light."
        onClose={onClose}
        onQuizCompleted={onQuizCompleted}
      />
    );

    // Wait for Q1
    await waitFor(() => {
      expect(
        screen.getByText("Why can't light escape from inside a black hole?")
      ).toBeInTheDocument();
    });

    // Audio toggle defaults OFF
    const audioBtn = screen.getByRole("button", { name: /Enable quiz audio feedback/i });
    expect(audioBtn).toHaveAttribute("aria-pressed", "false");

    // Explanation is NOT revealed before checking
    expect(screen.queryByText(/gravity curves spacetime/i)).not.toBeInTheDocument();

    // Check button disabled until option picked
    const checkBtn = screen.getByRole("button", { name: "Check Answer" });
    expect(checkBtn).toBeDisabled();

    // Pick correct answer for Q1
    fireEvent.click(
      screen.getByRole("radio", { name: /Because escape velocity exceeds the speed of light/i })
    );
    expect(checkBtn).toBeEnabled();
    fireEvent.click(checkBtn);

    await waitFor(() => {
      expect(screen.getByText(/Correct! Well done\./i)).toBeInTheDocument();
    });
    expect(screen.getByText(/\+5 coins/i)).toBeInTheDocument();
    expect(screen.getByText(/gravity curves spacetime/i)).toBeInTheDocument();

    // Q2
    fireEvent.click(screen.getByRole("button", { name: "Next Question" }));
    expect(
      screen.getByText("What triggers the gravitational collapse of a massive star?")
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole("radio", { name: /Running out of nuclear fuel/i }));
    fireEvent.click(screen.getByRole("button", { name: "Check Answer" }));
    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Next Question" })).toBeInTheDocument();
    });

    // Q3
    fireEvent.click(screen.getByRole("button", { name: "Next Question" }));
    fireEvent.click(screen.getByRole("radio", { name: /Time Dilation/i }));
    fireEvent.click(screen.getByRole("button", { name: "Check Answer" }));
    await waitFor(() => {
      expect(screen.getByRole("button", { name: "See Results" })).toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole("button", { name: "See Results" }));

    // Results screen
    await waitFor(() => {
      expect(screen.getByText("Brilliant! You've mastered this topic!")).toBeInTheDocument();
    });
    expect(screen.getByText("3/3")).toBeInTheDocument();
    expect(screen.getByText("100%")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Try Again/i })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Back to Knowledge/i })).toBeInTheDocument();
    expect(onQuizCompleted).toHaveBeenCalledTimes(1);

    // Re-render with a brand-new inline callback reference (simulating KnowledgeWorkspace updating Zustand)
    rerender(
      <CurioQuizModal
        card={SAMPLE_CARD}
        contentText="Inside the event horizon, the escape velocity exceeds the speed of light."
        onClose={onClose}
        onQuizCompleted={() => {}}
      />
    );
    const generateCalls = fetchMock.mock.calls.filter((call) =>
      String(call[0]).includes("/api/quiz/generate")
    );
    expect(generateCalls).toHaveLength(1);
    expect(screen.getByText("Brilliant! You've mastered this topic!")).toBeInTheDocument();
    expect(screen.queryByText(/already finished this quiz/i)).not.toBeInTheDocument();

    fetchMock.mockRestore();
  });

  it("shows Curio quiz ONLY in Knowledge after the 10 flash cards and not in Discover", () => {
    vi.stubGlobal(
      "IntersectionObserver",
      class {
        observe = vi.fn();
        unobserve = vi.fn();
        disconnect = vi.fn();
      }
    );
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValue(new Response(JSON.stringify({ accepted: 1 }), { status: 200 }));

    useAppStore.getState().setSession("usr_place_test", {
      explicit_interests: ["Physics"],
      excluded_subjects: [],
      subject_weights: {},
      complexity: "intermediate",
      preferred_length: "balanced",
      language: "en",
      personalization_enabled: true,
      onboarding_completed: true,
    });
    useAppStore.getState().setDiscoverCards([SAMPLE_CARD]);

    // 1. DiscoverFeed must have no Quick quiz button or Curio quiz transition
    const { unmount } = render(<DiscoverFeed />);
    expect(screen.getByText("How Black Holes Work")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Quick quiz/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Let's Go!/i })).not.toBeInTheDocument();
    unmount();

    // 2. KnowledgeWorkspace renders 10 flash cards and places Curio's quiz transition ONLY after card 10
    const carousel: KnowledgeCarousel = {
      schema_version: 1,
      type: "carousel",
      carousel_id: "car_test_10",
      topic: "How Black Holes Work",
      subject: "Physics",
      difficulty: "intermediate",
      language: "en",
      generation_model: "test",
      created_at: new Date().toISOString(),
      pages: Array.from({ length: 10 }, (_, idx) => ({
        page_index: idx,
        page_title: `Card ${idx + 1}`,
        pedagogical_role: `Step ${idx + 1}`,
        design: {
          palette: "midnight_navy",
          composition: "editorial",
          heading_scale: "medium",
          density: "balanced",
          accent_emphasis: "editorial",
        },
        blocks: [
          { type: "heading", text: `Flash Card ${idx + 1}` },
          { type: "paragraph", text: `Core concept detail for flash card number ${idx + 1}.` },
        ],
        word_count: 25,
        estimated_read_seconds: 20,
      })),
    };

    useAppStore.getState().openCarousel(carousel, 0);
    const { container } = render(<KnowledgeWorkspace />);

    // Cards 1..9 have NO quiz prompt inside them
    for (let i = 0; i < 9; i++) {
      const slide = container.querySelector(`[data-page-index="${i}"]`);
      expect(slide).not.toBeNull();
      expect(slide?.textContent).not.toContain("Let's Go!");
    }

    // Card 10 (index 9) shows Curio's quiz invitation right after the 10th flash card
    const lastSlide = container.querySelector('[data-page-index="9"]');
    expect(lastSlide).not.toBeNull();
    expect(lastSlide?.textContent).toContain("Let's Go!");
  });
});
