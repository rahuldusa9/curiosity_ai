import crypto from "crypto";
import {
  CHARACTER_BY_ID,
  CHARACTER_CATALOG,
  QUIZ_CORRECT_COIN_REWARD,
  QUIZ_WRONG_COIN_PENALTY,
  computeUnlockedCharacterIds,
  type CharacterId,
} from "@/lib/characters";
import {
  getOrCreateRewards,
  getStore,
  persistRewardsSnapshot,
  type UserRewardsRecord,
} from "@/lib/server/store";
import type {
  CoinTransaction,
  QuizPayload,
  UserRewardsSummary,
} from "@/schemas/content";

const MAX_TRANSACTIONS = 200;

export function makeQuestionRewardKey(quizId: string, questionId: string): string {
  return `${quizId.trim()}:${questionId.trim()}`;
}

export function buildRewardsSummary(userId: string): UserRewardsSummary {
  const rec = getOrCreateRewards(userId);
  const unlockedIds = computeUnlockedCharacterIds(
    rec.lifetime_coins_earned,
    rec.unlocked_character_ids
  );
  const selectedId: CharacterId = unlockedIds.includes(rec.selected_character_id)
    ? rec.selected_character_id
    : "curio";

  const characters = CHARACTER_CATALOG.map((def) => {
    const unlocked = unlockedIds.includes(def.id);
    const coinsRemaining = unlocked
      ? 0
      : Math.max(0, def.unlock_coins - rec.lifetime_coins_earned);
    const progressPercent = unlocked
      ? 100
      : def.unlock_coins > 0
      ? Math.min(99, Math.max(0, Math.round((rec.lifetime_coins_earned / def.unlock_coins) * 100)))
      : 100;

    return {
      id: def.id,
      name: def.name,
      species: def.species,
      emoji: def.emoji,
      personality: def.personality,
      tagline: def.tagline,
      unlock_coins: def.unlock_coins,
      is_default: def.is_default,
      unlocked,
      selected: selectedId === def.id,
      progress_percent: progressPercent,
      coins_remaining: coinsRemaining,
    };
  });

  return {
    coin_balance: Math.max(0, Math.floor(rec.coin_balance)),
    lifetime_coins_earned: Math.max(0, Math.floor(rec.lifetime_coins_earned)),
    unlocked_character_ids: unlockedIds,
    selected_character_id: selectedId,
    characters,
    recent_transactions: rec.transactions.slice(0, 30),
  };
}

function applySingleRewardMutation(params: {
  rec: UserRewardsRecord;
  questionKey: string;
  quizId: string;
  questionId: string;
  topic: string;
  isCorrect: boolean;
}): {
  coin_delta: number;
  applied_delta: number;
  already_answered: boolean;
  newly_unlocked: CharacterId[];
  changed: boolean;
} {
  const { rec, questionKey, quizId, questionId, topic, isCorrect } = params;

  if (rec.processed_question_keys.includes(questionKey)) {
    return {
      coin_delta: 0,
      applied_delta: 0,
      already_answered: true,
      newly_unlocked: [],
      changed: false,
    };
  }

  const prevUnlocked = new Set<CharacterId>(
    computeUnlockedCharacterIds(rec.lifetime_coins_earned, rec.unlocked_character_ids)
  );

  const intendedDelta = isCorrect ? QUIZ_CORRECT_COIN_REWARD : -QUIZ_WRONG_COIN_PENALTY;
  const prevBalance = Math.max(0, Math.floor(rec.coin_balance));
  const nextBalance = Math.max(0, prevBalance + intendedDelta);
  const appliedDelta = nextBalance - prevBalance;

  rec.coin_balance = nextBalance;
  if (isCorrect) {
    // Lifetime earned only moves upward so deductions never relock characters.
    rec.lifetime_coins_earned = Math.max(0, Math.floor(rec.lifetime_coins_earned)) + QUIZ_CORRECT_COIN_REWARD;
  }

  const nextUnlockedList = computeUnlockedCharacterIds(
    rec.lifetime_coins_earned,
    Array.from(prevUnlocked)
  );
  const newlyUnlocked = nextUnlockedList.filter((id) => !prevUnlocked.has(id));
  rec.unlocked_character_ids = nextUnlockedList;
  rec.processed_question_keys.push(questionKey);

  const tx: CoinTransaction = {
    tx_id: `ctx_${crypto.randomBytes(6).toString("hex")}`,
    question_key: questionKey,
    quiz_id: quizId,
    question_id: questionId,
    topic: topic.slice(0, 120),
    outcome: isCorrect ? "correct" : "incorrect",
    delta: intendedDelta,
    applied_delta: appliedDelta,
    balance_after: nextBalance,
    created_at: new Date().toISOString(),
  };
  rec.transactions = [tx, ...rec.transactions].slice(0, MAX_TRANSACTIONS);
  rec.updated_at = tx.created_at;

  return {
    coin_delta: intendedDelta,
    applied_delta: appliedDelta,
    already_answered: false,
    newly_unlocked: newlyUnlocked,
    changed: true,
  };
}

export interface ProcessAnswerResult {
  is_correct: boolean;
  correct_index: number;
  explanation: string;
  concept_reference: string;
  coin_delta: number;
  applied_delta: number;
  already_answered: boolean;
  newly_unlocked_characters: CharacterId[];
  rewards: UserRewardsSummary;
}

export function processSingleQuizAnswerReward(params: {
  userId: string;
  quizId: string;
  questionId: string;
  selectedIndex: number;
}): { ok: true; data: ProcessAnswerResult } | { ok: false; status: number; detail: string } {
  const { userId, quizId, questionId, selectedIndex } = params;
  const store = getStore();
  const quiz: QuizPayload | undefined = store.quizCatalog.get(quizId);

  if (!quiz) {
    return {
      ok: false,
      status: 404,
      detail: "Quiz session was not found on the server. Please regenerate the quiz.",
    };
  }

  const question = quiz.questions.find((q) => q.question_id === questionId);
  if (!question) {
    return {
      ok: false,
      status: 404,
      detail: "Question was not found in this quiz.",
    };
  }

  if (!Number.isInteger(selectedIndex) || selectedIndex < 0 || selectedIndex > 3) {
    return {
      ok: false,
      status: 422,
      detail: "Selected answer must be an integer between 0 and 3.",
    };
  }

  const isCorrect = selectedIndex === question.correctAnswer;
  const rec = getOrCreateRewards(userId);
  const questionKey = makeQuestionRewardKey(quizId, questionId);

  const mutation = applySingleRewardMutation({
    rec,
    questionKey,
    quizId,
    questionId,
    topic: quiz.topic,
    isCorrect,
  });

  if (mutation.changed) {
    store.rewards.set(userId, rec);
    persistRewardsSnapshot();
  }

  return {
    ok: true,
    data: {
      is_correct: isCorrect,
      correct_index: question.correctAnswer,
      explanation: question.explanation,
      concept_reference: question.concept_reference,
      coin_delta: mutation.coin_delta,
      applied_delta: mutation.applied_delta,
      already_answered: mutation.already_answered,
      newly_unlocked_characters: mutation.newly_unlocked,
      rewards: buildRewardsSummary(userId),
    },
  };
}

/**
 * Processes rewards for any quiz questions in a full quiz submission that were not already
 * processed via POST /api/quiz/answer. Strictly trusts store.quizCatalog only — never client math.
 */
export function processRemainingQuizRewards(params: {
  userId: string;
  quizId: string;
  answers: Array<{ question_id: string; selected_index: number }>;
}): {
  net_coin_delta: number;
  newly_unlocked_characters: CharacterId[];
  rewards: UserRewardsSummary;
} {
  const { userId, quizId, answers } = params;
  const store = getStore();
  const quiz = store.quizCatalog.get(quizId);

  if (!quiz) {
    return {
      net_coin_delta: 0,
      newly_unlocked_characters: [],
      rewards: buildRewardsSummary(userId),
    };
  }

  const questionMap = new Map(quiz.questions.map((q) => [q.question_id, q]));
  const rec = getOrCreateRewards(userId);
  const unlockedSet = new Set<CharacterId>();
  let netDelta = 0;
  let anyChanged = false;

  const seenInBatch = new Set<string>();
  for (const ans of answers) {
    if (seenInBatch.has(ans.question_id)) continue;
    seenInBatch.add(ans.question_id);

    const question = questionMap.get(ans.question_id);
    if (!question) continue;
    if (!Number.isInteger(ans.selected_index) || ans.selected_index < 0 || ans.selected_index > 3) {
      continue;
    }

    const questionKey = makeQuestionRewardKey(quizId, ans.question_id);
    const isCorrect = ans.selected_index === question.correctAnswer;
    const mutation = applySingleRewardMutation({
      rec,
      questionKey,
      quizId,
      questionId: ans.question_id,
      topic: quiz.topic,
      isCorrect,
    });

    if (mutation.changed) {
      anyChanged = true;
      netDelta += mutation.applied_delta;
      for (const id of mutation.newly_unlocked) {
        unlockedSet.add(id);
      }
    }
  }

  if (anyChanged) {
    store.rewards.set(userId, rec);
    persistRewardsSnapshot();
  }

  return {
    net_coin_delta: netDelta,
    newly_unlocked_characters: Array.from(unlockedSet),
    rewards: buildRewardsSummary(userId),
  };
}

export function selectCharacterForUser(params: {
  userId: string;
  characterId: string;
}):
  | { ok: true; rewards: UserRewardsSummary }
  | { ok: false; status: number; detail: string } {
  const { userId, characterId } = params;
  const cleanId = String(characterId || "").trim().toLowerCase();

  if (!(cleanId in CHARACTER_BY_ID)) {
    return {
      ok: false,
      status: 404,
      detail: "Character not found.",
    };
  }

  const typedId = cleanId as CharacterId;
  const store = getStore();
  const rec = getOrCreateRewards(userId);
  const unlockedIds = computeUnlockedCharacterIds(
    rec.lifetime_coins_earned,
    rec.unlocked_character_ids
  );
  rec.unlocked_character_ids = unlockedIds;

  if (!unlockedIds.includes(typedId)) {
    const def = CHARACTER_BY_ID[typedId];
    return {
      ok: false,
      status: 403,
      detail: `${def.name} unlocks at ${def.unlock_coins} lifetime coins earned.`,
    };
  }

  rec.selected_character_id = typedId;
  rec.updated_at = new Date().toISOString();
  store.rewards.set(userId, rec);
  persistRewardsSnapshot();

  return {
    ok: true,
    rewards: buildRewardsSummary(userId),
  };
}
