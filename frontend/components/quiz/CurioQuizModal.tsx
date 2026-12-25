"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowRight,
  Check,
  CheckCircle2,
  Loader2,
  RefreshCw,
  Sparkles,
  Volume2,
  VolumeX,
  X,
  XCircle,
} from "lucide-react";
import {
  ApiError,
  generateQuizForTopic,
  submitQuizAnswer,
  submitQuizAttempt,
} from "@/lib/api";
import { getCharacterById } from "@/lib/characters";
import { resolveSubjectPastel } from "@/lib/design-tokens";
import { getUIText, translateDifficulty, translateSubject } from "@/lib/i18n";
import {
  cancelQuizSpeech,
  playQuizCelebrationAudio,
  playQuizFeedbackAudio,
  speakCurioLine,
} from "@/lib/quiz-audio";
import type { QuizAttemptRecord, QuizPayload } from "@/schemas/content";
import { useAppStore } from "@/stores/useAppStore";
import { Button, SubjectMetaLine, SurfaceCard } from "@/components/ui/DesignPrimitives";
import { CompanionMascot, type CompanionExpression } from "@/components/characters/CompanionMascot";
import { CoinGlyph } from "@/components/rewards/CoinIndicator";

export interface QuizTarget {
  content_id: string;
  concept: string;
  subject: string;
  difficulty: "beginner" | "intermediate" | "advanced";
  related_concepts?: string[];
}

interface CurioQuizModalProps {
  card: QuizTarget;
  contentText: string;
  backLabel?: string;
  onClose: () => void;
  onFinishToKnowledge?: () => void;
  onQuizCompleted: (attempt: QuizAttemptRecord) => void;
}

interface CheckedAnswer {
  question_id: string;
  question: string;
  options: string[];
  selected_index: number;
  correct_index: number;
  is_correct: boolean;
  explanation: string;
  concept_reference: string;
  coin_delta?: number;
  applied_delta?: number;
  already_answered?: boolean;
}

function makeSubmissionId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return `qsub_${crypto.randomUUID().replace(/-/g, "").slice(0, 18)}`;
  }
  return `qsub_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}

const OPTION_LETTERS = ["A", "B", "C", "D"] as const;

export function CurioQuizModal({
  card,
  contentText,
  backLabel,
  onClose,
  onFinishToKnowledge,
  onQuizCompleted,
}: CurioQuizModalProps) {
  const soundEnabled = useAppStore((s) => s.quizSoundEnabled);
  const setSoundEnabled = useAppStore((s) => s.setQuizSoundEnabled);
  const activeLang = useAppStore((s) => s.preferences?.language || "en");
  const rewards = useAppStore((s) => s.rewards);
  const setRewards = useAppStore((s) => s.setRewards);
  const triggerCoinPulse = useAppStore((s) => s.triggerCoinPulse);
  const enqueueUnlocks = useAppStore((s) => s.enqueueUnlocks);
  const activeCompanion = getCharacterById(rewards?.selected_character_id || "curio");
  const t = getUIText(activeLang);
  const resolvedBackLabel = backLabel ?? t.quiz.backToKnowledge;

  const performanceMessage = (pct: number) =>
    pct === 100 ? t.quiz.perfPerfect : pct >= 60 ? t.quiz.perfGood : t.quiz.perfKeepGoing;
  const resultsQuip = (pct: number) =>
    pct === 100
      ? t.quiz.resultQuipPerfect
      : pct >= 60
      ? t.quiz.resultQuipGood
      : t.quiz.resultQuipKeepGoing;

  const [quiz, setQuiz] = useState<QuizPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [alreadyCompleted, setAlreadyCompleted] = useState(false);

  const [currentIndex, setCurrentIndex] = useState(0);
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null);
  const [checkedCurrent, setCheckedCurrent] = useState(false);
  const [checkingAnswer, setCheckingAnswer] = useState(false);
  const [answers, setAnswers] = useState<CheckedAnswer[]>([]);
  const [phase, setPhase] = useState<"question" | "results">("question");
  const [netQuizCoins, setNetQuizCoins] = useState<number>(0);
  const [coinBurst, setCoinBurst] = useState<{ tick: number; text: string } | null>(null);

  const [attemptRecord, setAttemptRecord] = useState<QuizAttemptRecord | null>(null);
  const [submittingResults, setSubmittingResults] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const checkingLockRef = useRef(false);
  const previousQuestionsRef = useRef<string[]>([]);
  const submissionIdRef = useRef<string>(makeSubmissionId());
  const submittedIdsRef = useRef<Set<string>>(new Set());
  const abortRef = useRef<AbortController | null>(null);
  const onQuizCompletedRef = useRef(onQuizCompleted);
  onQuizCompletedRef.current = onQuizCompleted;
  const completedRef = useRef(false);
  const relatedConceptsRef = useRef(card.related_concepts);
  relatedConceptsRef.current = card.related_concepts;
  const contentTextRef = useRef(contentText);
  contentTextRef.current = contentText;

  const subjectPastel = useMemo(() => resolveSubjectPastel(card.subject), [card.subject]);

  const loadQuiz = useCallback(
    async (isRetry = false) => {
      if (completedRef.current) return;
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      setLoading(true);
      setErrorMsg(null);
      setAlreadyCompleted(false);
      setCurrentIndex(0);
      setSelectedIndex(null);
      setCheckedCurrent(false);
      setCheckingAnswer(false);
      checkingLockRef.current = false;
      setAnswers([]);
      setNetQuizCoins(0);
      setCoinBurst(null);
      setPhase("question");
      setAttemptRecord(null);
      setSubmitError(null);
      submissionIdRef.current = makeSubmissionId();
      cancelQuizSpeech();

      try {
        const nextQuiz = await generateQuizForTopic(
          {
            content_id: card.content_id,
            topic: card.concept,
            subject: card.subject,
            content_text: contentTextRef.current,
            related_concepts: relatedConceptsRef.current,
            difficulty: card.difficulty,
            question_count: 4,
            previous_questions: isRetry ? previousQuestionsRef.current : [],
            attempt_seed: `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
          },
          controller.signal
        );
        if (controller.signal.aborted || completedRef.current) return;
        previousQuestionsRef.current = [
          ...previousQuestionsRef.current,
          ...nextQuiz.questions.map((q) => q.question),
        ].slice(-10);
        setQuiz(nextQuiz);
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") return;
        if (completedRef.current) return;
        if (err instanceof ApiError && err.status === 409) {
          setAlreadyCompleted(true);
          const payload = err.data as { attempt?: QuizAttemptRecord } | undefined;
          if (payload?.attempt) {
            setAttemptRecord(payload.attempt);
            onQuizCompletedRef.current(payload.attempt);
          }
          setErrorMsg("You have already completed the quiz for this topic.");
          return;
        }
        setErrorMsg(
          err instanceof ApiError
            ? err.message
            : "Could not build your quick quiz right now. Please try again."
        );
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    },
    [card.concept, card.content_id, card.difficulty, card.subject]
  );

  useEffect(() => {
    completedRef.current = false;
    void loadQuiz(false);
    return () => {
      abortRef.current?.abort();
      cancelQuizSpeech();
    };
  }, [card.content_id, loadQuiz]);

  const currentQuestion = quiz?.questions[currentIndex] || null;
  const currentCheckedEntry = answers[currentIndex];

  const handleCheckAnswer = async () => {
    if (!quiz || !currentQuestion || selectedIndex === null || checkedCurrent || checkingLockRef.current) {
      return;
    }

    checkingLockRef.current = true;
    setCheckingAnswer(true);

    let isCorrect = selectedIndex === currentQuestion.correctAnswer;
    let correctIndex = currentQuestion.correctAnswer;
    let explanation = currentQuestion.explanation;
    let conceptReference = currentQuestion.concept_reference;
    let coinDelta: number | undefined;
    let appliedDelta: number | undefined;
    let alreadyAnswered = false;

    try {
      const serverRes = await submitQuizAnswer({
        quiz_id: quiz.quiz_id,
        question_id: currentQuestion.question_id,
        selected_index: selectedIndex,
      });
      isCorrect = serverRes.is_correct;
      correctIndex = serverRes.correct_index;
      explanation = serverRes.explanation;
      conceptReference = serverRes.concept_reference;
      coinDelta = serverRes.coin_delta;
      appliedDelta = serverRes.applied_delta;
      alreadyAnswered = serverRes.already_answered;

      setRewards(serverRes.rewards);
      if (!alreadyAnswered) {
        setNetQuizCoins((prev) => prev + serverRes.applied_delta);
        triggerCoinPulse(serverRes.applied_delta);
        if (serverRes.applied_delta > 0) {
          setCoinBurst({ tick: Date.now(), text: `+${serverRes.applied_delta}` });
        }
      }
      if (serverRes.newly_unlocked_characters.length > 0) {
        enqueueUnlocks(serverRes.newly_unlocked_characters);
      }
    } catch {
      // If mocked/offline test lacks /api/quiz/answer, fall back to display-only grading (never mutate coins client-side).
    } finally {
      setCheckingAnswer(false);
      checkingLockRef.current = false;
    }

    const entry: CheckedAnswer = {
      question_id: currentQuestion.question_id,
      question: currentQuestion.question,
      options: currentQuestion.options,
      selected_index: selectedIndex,
      correct_index: correctIndex,
      is_correct: isCorrect,
      explanation,
      concept_reference: conceptReference,
      coin_delta: coinDelta,
      applied_delta: appliedDelta,
      already_answered: alreadyAnswered,
    };

    setCheckedCurrent(true);
    setAnswers((prev) => [...prev, entry]);
    const quip = isCorrect
      ? t.quiz.correctQuips[currentIndex % t.quiz.correctQuips.length]
      : t.quiz.incorrectQuips[currentIndex % t.quiz.incorrectQuips.length];
    playQuizFeedbackAudio(isCorrect, soundEnabled, quip, activeLang);
  };

  const finalizeAndSubmitQuiz = async (finalAnswers: CheckedAnswer[], activeQuiz: QuizPayload) => {
    completedRef.current = true;
    setPhase("results");
    cancelQuizSpeech();

    const localCorrect = finalAnswers.filter((a) => a.is_correct).length;
    const localAccuracy =
      activeQuiz.questions.length > 0
        ? Math.round((localCorrect / activeQuiz.questions.length) * 100)
        : 0;
    playQuizCelebrationAudio(soundEnabled, resultsQuip(localAccuracy), activeLang);

    const subId = submissionIdRef.current;
    if (submittedIdsRef.current.has(subId)) return;
    submittedIdsRef.current.add(subId);
    setSubmittingResults(true);
    setSubmitError(null);

    try {
      const res = await submitQuizAttempt({
        submission_id: subId,
        quiz_id: activeQuiz.quiz_id,
        content_id: activeQuiz.content_id,
        topic: activeQuiz.topic,
        subject: activeQuiz.subject,
        difficulty: activeQuiz.difficulty,
        answers: finalAnswers.map((a) => ({
          question_id: a.question_id,
          selected_index: a.selected_index,
          correct_index: a.correct_index,
        })),
      });
      setAttemptRecord(res.attempt);
      if (res.rewards) {
        setRewards(res.rewards);
      }
      if (res.net_coin_delta !== 0) {
        setNetQuizCoins((prev) => prev + res.net_coin_delta);
        triggerCoinPulse(res.net_coin_delta);
      }
      if (res.newly_unlocked_characters.length > 0) {
        enqueueUnlocks(res.newly_unlocked_characters);
      }
      onQuizCompletedRef.current(res.attempt);
    } catch {
      submittedIdsRef.current.delete(subId);
      setSubmitError("Score calculated locally; could not sync quiz history to your session.");
    } finally {
      setSubmittingResults(false);
    }
  };

  const handleNext = () => {
    if (!quiz || !checkedCurrent) return;
    cancelQuizSpeech();
    if (currentIndex + 1 < quiz.questions.length) {
      setCurrentIndex((prev) => prev + 1);
      setSelectedIndex(null);
      setCheckedCurrent(false);
    } else {
      void finalizeAndSubmitQuiz(answers, quiz);
    }
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        cancelQuizSpeech();
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  const totalQuestions = quiz?.questions.length || 0;
  const correctCount =
    attemptRecord?.correct_answers ?? answers.filter((a) => a.is_correct).length;
  const accuracyPercent =
    attemptRecord?.accuracy_percent ??
    (totalQuestions > 0 ? Math.round((correctCount / totalQuestions) * 100) : 0);

  // Determine companion's live mood & speech bubble message during the quiz
  const curioState: { expression: CompanionExpression; line: string } = (() => {
    if (checkedCurrent && currentCheckedEntry) {
      if (currentCheckedEntry.is_correct) {
        return {
          expression: "excited",
          line: t.quiz.correctQuips[currentIndex % t.quiz.correctQuips.length],
        };
      }
      return {
        expression: "confused",
        line: t.quiz.incorrectQuips[currentIndex % t.quiz.incorrectQuips.length],
      };
    }
    if (selectedIndex !== null) {
      return {
        expression: "happy",
        line: t.quiz.lockedInLine,
      };
    }
    return {
      expression: "thinking",
      line: currentIndex === 0 ? t.quiz.thinkingFirstLine : t.quiz.thinkingNextLine,
    };
  })();

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Quick quiz for ${card.concept}`}
      className="fixed inset-0 z-50 flex flex-col bg-[#FAF8F3] text-[#292735]"
    >
      {/* Clean Playful Header */}
      <header className="flex shrink-0 items-center justify-between gap-4 border-b border-[#292735]/10 bg-[#FFFDF9] px-4 py-3 sm:px-8">
        <div className="min-w-0 flex-1">
          <SubjectMetaLine
            subject={translateSubject(card.subject, activeLang)}
            secondary={translateDifficulty(card.difficulty, activeLang)}
          />
          <h2 className="mt-0.5 truncate font-editorial text-base sm:text-lg font-semibold text-[#292735]">
            {card.concept}
          </h2>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <div
            aria-label={`Current coin balance: ${rewards?.coin_balance ?? 0}`}
            className="relative inline-flex items-center gap-1.5 rounded-control border border-[#C9A13B]/35 bg-[#FEF9E6] px-2.5 py-1.5 text-xs font-semibold text-[#5E460D] whitespace-nowrap"
          >
            <CoinGlyph className="h-4 w-4 shrink-0" />
            <span className="font-mono tabular-nums">{rewards?.coin_balance ?? 0}</span>
            {coinBurst ? (
              <span
                key={coinBurst.tick}
                aria-hidden="true"
                className="animate-coin-rise pointer-events-none absolute -top-2 right-1 font-mono text-xs font-bold text-[#3E6B55]"
              >
                {coinBurst.text}
              </span>
            ) : null}
          </div>

          <button
            type="button"
            onClick={() => {
              const next = !soundEnabled;
              setSoundEnabled(next);
              if (next) {
                const welcomeLine =
                  phase === "results" ? resultsQuip(accuracyPercent) : curioState.line;
                speakCurioLine(welcomeLine, true, "cheerful", activeLang);
              } else {
                cancelQuizSpeech();
              }
            }}
            aria-pressed={soundEnabled}
            aria-label={soundEnabled ? "Mute quiz audio feedback" : "Enable quiz audio feedback"}
            className={`inline-flex items-center gap-1.5 rounded-control border px-3 py-2 text-xs font-medium transition-colors whitespace-nowrap ${
              soundEnabled
                ? "border-[#8875B9] bg-[#E9E1F8]/80 text-[#292735]"
                : "border-[#292735]/12 bg-[#FAF8F3] text-[#625F6E] hover:text-[#292735]"
            }`}
          >
            {soundEnabled ? (
              <Volume2 className="h-3.5 w-3.5 text-[#6D59A2]" />
            ) : (
              <VolumeX className="h-3.5 w-3.5" />
            )}
            <span className="hidden sm:inline">
              {soundEnabled ? t.quiz.voiceOn : t.quiz.soundOff}
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              cancelQuizSpeech();
              onClose();
            }}
            aria-label="Close quiz"
            className="flex h-9 w-9 items-center justify-center rounded-control border border-[#292735]/12 bg-[#FFFDF9] text-[#625F6E] transition-colors hover:bg-[#FAF8F3] hover:text-[#292735]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </header>

      {/* Main Quiz Canvas */}
      <div className="scroll-centered flex-1 overflow-y-auto px-4 py-6 sm:px-8 sm:py-9">
        <div className="mx-auto w-full max-w-2xl">
          {loading ? (
            <SurfaceCard className="p-7 sm:p-9 space-y-5 animate-curio-pop">
              <div className="flex items-center gap-5">
                <CompanionMascot characterId={activeCompanion.id} expression="thinking" size={112} />
                <div className="space-y-1.5">
                  <div className="flex items-center gap-2 text-xs font-medium text-[#6D59A2]">
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    <span>{t.quiz.thinkingQuestions}</span>
                  </div>
                  <h3 className="font-editorial text-2xl font-semibold text-[#292735]">
                    {t.quiz.preparingQuiz}
                  </h3>
                  <p className="text-sm leading-relaxed text-[#625F6E]">
                    {t.quiz.preparingDesc(translateDifficulty(card.difficulty, activeLang))}
                  </p>
                </div>
              </div>

              <div className="space-y-3 animate-pulse pt-2">
                <div className="h-12 w-full rounded-[14px] bg-[#E9E1F8]/70" />
                <div className="h-12 w-full rounded-[14px] bg-[#F7E9B5]/65" />
                <div className="h-12 w-full rounded-[14px] bg-[#D9EDE2]/65" />
                <div className="h-12 w-full rounded-[14px] bg-[#DCE8F5]/65" />
              </div>
            </SurfaceCard>
          ) : errorMsg || !quiz ? (
            <SurfaceCard className="p-7 sm:p-9 space-y-5 animate-curio-pop">
              <div className="flex items-center gap-5">
                <CompanionMascot
                  characterId={activeCompanion.id}
                  expression={alreadyCompleted ? "celebrating" : "confused"}
                  size={112}
                />
                <div className="space-y-1">
                  <div className="text-xs font-medium text-[#6D59A2]">
                    {alreadyCompleted ? t.quiz.alreadyCompletedLabel : t.quiz.quizUnavailable}
                  </div>
                  <h3 className="font-editorial text-2xl font-semibold text-[#292735]">
                    {alreadyCompleted ? t.quiz.alreadyFinishedTitle : t.quiz.oopsTitle}
                  </h3>
                </div>
              </div>
              <p className="text-sm leading-relaxed text-[#625F6E]">
                {alreadyCompleted && attemptRecord
                  ? t.quiz.alreadyFinishedBody(
                      attemptRecord.score,
                      attemptRecord.total_questions,
                      attemptRecord.accuracy_percent
                    )
                  : errorMsg || "Please try generating again or return to your topic cards."}
              </p>
              <div className="flex flex-wrap gap-3">
                {!alreadyCompleted ? (
                  <Button type="button" onClick={() => void loadQuiz(false)}>
                    <RefreshCw className="h-4 w-4" />
                    <span>{t.quiz.retry}</span>
                  </Button>
                ) : null}
                <Button
                  type="button"
                  variant={alreadyCompleted ? "primary" : "secondary"}
                  onClick={() => {
                    cancelQuizSpeech();
                    if (alreadyCompleted && onFinishToKnowledge) {
                      onFinishToKnowledge();
                    } else {
                      onClose();
                    }
                  }}
                >
                  <span>{resolvedBackLabel}</span>
                  <ArrowRight className="h-4 w-4" />
                </Button>
              </div>
            </SurfaceCard>
          ) : phase === "question" && currentQuestion ? (
            <div className="space-y-5">
              {/* Playful Segmented Progress Bar */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between text-xs text-[#625F6E]">
                  <span className="font-mono tabular-nums font-semibold text-[#292735]">
                    {t.quiz.questionOf(currentIndex + 1, totalQuestions)}
                  </span>
                  <span className="truncate max-w-[30ch]">
                    {t.quiz.focusLabel} {currentQuestion.concept_reference}
                  </span>
                </div>

                <div
                  role="progressbar"
                  aria-valuenow={currentIndex + (checkedCurrent ? 1 : 0)}
                  aria-valuemin={0}
                  aria-valuemax={totalQuestions}
                  aria-label="Quiz progress"
                  className="grid gap-2"
                  style={{ gridTemplateColumns: `repeat(${totalQuestions}, minmax(0, 1fr))` }}
                >
                  {quiz.questions.map((q, idx) => {
                    const pastAns = answers[idx];
                    const isCurrent = idx === currentIndex;
                    let pillColor = "bg-[#292735]/10";
                    if (pastAns) {
                      pillColor = pastAns.is_correct ? "bg-[#6C9B83]" : "bg-[#D98F7C]";
                    } else if (isCurrent) {
                      pillColor = "bg-[#8875B9]";
                    }
                    return (
                      <div key={q.question_id} className="flex items-center gap-1.5">
                        <div
                          className={`h-2.5 w-full rounded-full transition-all duration-300 ${pillColor} ${
                            isCurrent ? "scale-y-110 shadow-soft" : ""
                          }`}
                        />
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Active Companion Reaction Strip */}
              <div className="flex items-center gap-4">
                <CompanionMascot
                  characterId={activeCompanion.id}
                  expression={curioState.expression}
                  size={106}
                  className="shrink-0"
                />
                <div className="relative flex-1 rounded-[16px] border border-[#292735]/10 bg-[#FFFDF9] px-4 py-3 shadow-soft transition-all duration-200">
                  <span
                    aria-hidden="true"
                    className="absolute -left-1.5 top-5 h-3 w-3 rotate-45 border-b border-l border-[#292735]/10 bg-[#FFFDF9]"
                  />
                  <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#6D59A2]">
                    <span className="font-playful">{activeCompanion.name}</span>
                    <Sparkles className="h-3 w-3" />
                  </div>
                  <p className="text-sm font-medium text-[#292735]">{curioState.line}</p>
                </div>
              </div>

              {/* Single Question Card */}
              <SurfaceCard
                key={currentQuestion.question_id}
                className="p-5 sm:p-8 space-y-5 animate-curio-pop"
              >
                <h3 className="font-editorial text-xl sm:text-2xl font-semibold leading-snug text-[#292735]">
                  {currentQuestion.question}
                </h3>

                <div className="space-y-3" role="radiogroup" aria-label="Answer options">
                  {currentQuestion.options.map((opt, idx) => {
                    const isSelected = selectedIndex === idx;
                    const isCorrectOption = idx === currentQuestion.correctAnswer;

                    let cardStyle =
                      "border-[#292735]/12 bg-[#FFFDF9] hover:border-[#8875B9]/60 hover:bg-[#FAF8F3] hover:-translate-y-0.5";
                    let letterStyle = "bg-[#FAF8F3] text-[#625F6E] border-[#292735]/12";
                    let statusTag: React.ReactNode = null;

                    if (!checkedCurrent && isSelected) {
                      cardStyle =
                        "border-[#8875B9] bg-[#E9E1F8]/75 shadow-soft -translate-y-0.5";
                      letterStyle = "bg-[#8875B9] text-[#FFFDF9] border-[#8875B9]";
                    } else if (checkedCurrent) {
                      if (isCorrectOption) {
                        cardStyle = "border-[#6C9B83] bg-[#D9EDE2]/85 shadow-soft";
                        letterStyle = "bg-[#6C9B83] text-[#FFFDF9] border-[#6C9B83]";
                        statusTag = (
                          <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#3B6B53] shrink-0">
                            <CheckCircle2 className="h-4 w-4" />
                            <span>{t.quiz.correct}</span>
                          </span>
                        );
                      } else if (isSelected && !isCorrectOption) {
                        cardStyle = "border-[#D98F7C] bg-[#F4D9CD]/85";
                        letterStyle = "bg-[#D98F7C] text-[#FFFDF9] border-[#D98F7C]";
                        statusTag = (
                          <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#9F3A2B] shrink-0">
                            <XCircle className="h-4 w-4" />
                            <span>{t.quiz.incorrect}</span>
                          </span>
                        );
                      } else {
                        cardStyle = "border-[#292735]/8 bg-[#FAF8F3]/70 opacity-75";
                      }
                    }

                    return (
                      <button
                        key={`${currentQuestion.question_id}-${idx}`}
                        type="button"
                        role="radio"
                        aria-checked={isSelected}
                        disabled={checkedCurrent}
                        onClick={() => setSelectedIndex(idx)}
                        className={`flex w-full min-h-[54px] items-center justify-between gap-3 rounded-[14px] border px-4 py-3.5 text-left transition-all duration-150 ${cardStyle}`}
                      >
                        <div className="flex items-start gap-3.5 min-w-0">
                          <span
                            className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-subtle border font-mono text-xs font-semibold transition-colors ${letterStyle}`}
                          >
                            {checkedCurrent && isCorrectOption ? (
                              <Check className="h-3.5 w-3.5" />
                            ) : (
                              OPTION_LETTERS[idx]
                            )}
                          </span>
                          <span className="text-sm sm:text-[15px] leading-relaxed text-[#292735]">
                            {opt}
                          </span>
                        </div>
                        {statusTag}
                      </button>
                    );
                  })}
                </div>

                {/* Explanation & Coin Reward Reveal After Checking */}
                {checkedCurrent ? (
                  <div
                    className={`rounded-[14px] border p-4 space-y-1.5 animate-curio-pop ${
                      currentCheckedEntry?.is_correct
                        ? "border-[#6C9B83]/50 bg-[#D9EDE2]/50"
                        : "border-[#D98F7C]/55 bg-[#F4D9CD]/50"
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold text-[#292735]">
                      <div className="flex items-center gap-2">
                        {currentCheckedEntry?.is_correct ? (
                          <>
                            <CheckCircle2 className="h-4 w-4 text-[#4D7D65]" />
                            <span>{t.quiz.correctWellDone}</span>
                          </>
                        ) : (
                          <>
                            <XCircle className="h-4 w-4 text-[#9F3A2B]" />
                            <span>{t.quiz.notQuiteWhy}</span>
                          </>
                        )}
                      </div>
                      {typeof currentCheckedEntry?.coin_delta === "number" &&
                      !currentCheckedEntry.already_answered ? (
                        <span
                          className={`inline-flex items-center gap-1 rounded-subtle px-2 py-0.5 font-mono tabular-nums text-[11px] font-semibold ${
                            currentCheckedEntry.is_correct
                              ? "bg-[#6C9B83]/18 text-[#2F5D46]"
                              : "bg-[#D98F7C]/22 text-[#8E3224]"
                          }`}
                        >
                          <CoinGlyph className="h-3.5 w-3.5" />
                          <span>
                            {currentCheckedEntry.is_correct
                              ? `+${currentCheckedEntry.applied_delta ?? 5} coins`
                              : currentCheckedEntry.applied_delta === 0
                              ? "0 coins"
                              : `${currentCheckedEntry.applied_delta ?? -1} coin`}
                          </span>
                        </span>
                      ) : null}
                    </div>
                    <p className="text-sm leading-relaxed text-[#292735]">
                      {currentCheckedEntry?.explanation || currentQuestion.explanation}
                    </p>
                  </div>
                ) : null}

                {/* Action Footer */}
                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#292735]/10 pt-4">
                  <span className="text-xs text-[#625F6E]">
                    {checkedCurrent ? t.quiz.readyHint : t.quiz.pickOptionHint}
                  </span>

                  {!checkedCurrent ? (
                    <Button
                      type="button"
                      disabled={selectedIndex === null || checkingAnswer}
                      onClick={() => void handleCheckAnswer()}
                      className="bg-[#8875B9] text-[#FFFDF9] hover:bg-[#7562A8]"
                    >
                      {checkingAnswer ? (
                        <>
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          <span>Checking...</span>
                        </>
                      ) : (
                        <span>{t.quiz.checkAnswer}</span>
                      )}
                    </Button>
                  ) : (
                    <Button type="button" onClick={handleNext}>
                      <span>
                        {currentIndex + 1 < totalQuestions
                          ? t.quiz.nextQuestion
                          : t.quiz.seeResults}
                      </span>
                      <ArrowRight className="h-4 w-4" />
                    </Button>
                  )}
                </div>
              </SurfaceCard>
            </div>
          ) : (
            /* Playful Celebratory Results Screen */
            <div className="space-y-6 animate-curio-pop">
              <SurfaceCard
                className="p-6 sm:p-8 space-y-6"
                style={{
                  backgroundImage: `linear-gradient(155deg, ${subjectPastel.bg}75 0%, #FFFDF9 55%, #F7E9B545 100%)`,
                }}
              >
                <div className="flex flex-col gap-5 border-b border-[#292735]/10 pb-6 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex items-center gap-5">
                    <CompanionMascot
                      characterId={activeCompanion.id}
                      expression={accuracyPercent >= 60 ? "celebrating" : "happy"}
                      size={136}
                      className="shrink-0"
                    />
                    <div className="space-y-1.5">
                      <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#6D59A2]">
                        <Sparkles className="h-3.5 w-3.5" />
                        <span>{t.quiz.quizComplete}</span>
                      </div>
                      <h3 className="font-editorial text-2xl sm:text-3xl font-semibold tracking-tight text-[#292735]">
                        {performanceMessage(accuracyPercent)}
                      </h3>
                      <p className="text-sm text-[#625F6E]">
                        {activeCompanion.name}: &ldquo;{resultsQuip(accuracyPercent)}&rdquo;
                      </p>
                    </div>
                  </div>

                  <div className="flex items-baseline gap-4 self-start sm:self-center rounded-[16px] border border-[#292735]/10 bg-[#FFFDF9] px-5 py-3.5 shadow-soft shrink-0">
                    <div>
                      <div className="text-[11px] font-medium text-[#625F6E]">
                        {t.quiz.scoreLabel}
                      </div>
                      <div className="font-editorial text-2xl font-semibold tabular-nums text-[#292735]">
                        {correctCount}/{totalQuestions}
                      </div>
                    </div>
                    <div className="h-8 w-px bg-[#292735]/10" aria-hidden="true" />
                    <div>
                      <div className="text-[11px] font-medium text-[#625F6E]">
                        {t.quiz.accuracyLabel}
                      </div>
                      <div className="font-editorial text-2xl font-semibold tabular-nums text-[#6D59A2]">
                        {accuracyPercent}%
                      </div>
                    </div>
                    <div className="h-8 w-px bg-[#292735]/10" aria-hidden="true" />
                    <div>
                      <div className="text-[11px] font-medium text-[#7D6117]">Coins</div>
                      <div
                        className={`flex items-center gap-1 font-editorial text-2xl font-semibold tabular-nums ${
                          netQuizCoins >= 0 ? "text-[#3E6B55]" : "text-[#9F3A2B]"
                        }`}
                      >
                        <CoinGlyph className="h-4 w-4 shrink-0" />
                        <span>{netQuizCoins > 0 ? `+${netQuizCoins}` : netQuizCoins}</span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Key Learning Takeaway */}
                <div className="rounded-[14px] border border-[#292735]/10 bg-[#FAF8F3] p-4 space-y-1">
                  <div className="text-xs font-semibold text-[#6D59A2]">{t.quiz.keyTakeaway}</div>
                  <p className="text-sm leading-relaxed text-[#292735]">{quiz.takeaway}</p>
                </div>

                {submittingResults ? (
                  <div className="flex items-center gap-2 text-xs text-[#625F6E]">
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    <span>{t.quiz.savingAttempt}</span>
                  </div>
                ) : submitError ? (
                  <p className="text-xs text-[#9F3A2B]">{submitError}</p>
                ) : attemptRecord ? (
                  <p className="text-xs text-[#625F6E]">{t.quiz.savedProfile}</p>
                ) : null}

                {/* Answer Breakdown */}
                <div className="space-y-3">
                  <div className="text-xs font-semibold text-[#625F6E]">
                    {t.quiz.questionBreakdown}
                  </div>
                  <div className="space-y-3">
                    {answers.map((ans, idx) => (
                      <div
                        key={ans.question_id}
                        className={`rounded-[14px] border p-4 space-y-2 ${
                          ans.is_correct
                            ? "border-[#6C9B83]/45 bg-[#D9EDE2]/45"
                            : "border-[#D98F7C]/50 bg-[#F4D9CD]/40"
                        }`}
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="text-sm font-semibold text-[#292735]">
                            {idx + 1}. {ans.question}
                          </div>
                          {ans.is_correct ? (
                            <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#3B6B53] shrink-0">
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              <span>{t.quiz.correct}</span>
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#9F3A2B] shrink-0">
                              <XCircle className="h-3.5 w-3.5" />
                              <span>{t.quiz.missed}</span>
                            </span>
                          )}
                        </div>
                        {!ans.is_correct ? (
                          <div className="text-xs text-[#625F6E] space-y-0.5">
                            <div>
                              {t.quiz.yourChoice}{" "}
                              <span className="font-medium text-[#292735]">
                                {ans.options[ans.selected_index]}
                              </span>
                            </div>
                            <div>
                              {t.quiz.correctAnswer}{" "}
                              <span className="font-medium text-[#3B6B53]">
                                {ans.options[ans.correct_index]}
                              </span>
                            </div>
                          </div>
                        ) : null}
                        <p className="text-xs leading-relaxed text-[#625F6E]">{ans.explanation}</p>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Result Actions — single attempt, return directly to Knowledge */}
                <div className="flex items-center justify-end border-t border-[#292735]/10 pt-5">
                  <Button
                    type="button"
                    onClick={() => {
                      cancelQuizSpeech();
                      if (onFinishToKnowledge) {
                        onFinishToKnowledge();
                      } else {
                        onClose();
                      }
                    }}
                    className="bg-[#8875B9] text-[#FFFDF9] hover:bg-[#7562A8]"
                  >
                    <span>{resolvedBackLabel}</span>
                    <ArrowRight className="h-4 w-4" />
                  </Button>
                </div>
              </SurfaceCard>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
