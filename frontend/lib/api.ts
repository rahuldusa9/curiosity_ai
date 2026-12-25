import {
  DiscoverCard,
  DiscoverCardSchema,
  KnowledgeCarousel,
  KnowledgeCarouselSchema,
  PersonalizationSummary,
  PersonalizationSummarySchema,
  QuizAttemptRecord,
  QuizAttemptRecordSchema,
  QuizAttemptSubmission,
  QuizHistorySummary,
  QuizHistorySummarySchema,
  QuizPayload,
  QuizPayloadSchema,
  QuizSingleAnswerResponse,
  QuizSingleAnswerResponseSchema,
  UserPreferences,
  UserPreferencesSchema,
  UserRewardsSummary,
  UserRewardsSummarySchema,
} from "@/schemas/content";
import type { CharacterId } from "@/lib/characters";
import { z } from "zod";

const GUEST_SESSION_STORAGE_KEY = "curiosity_guest_session";
const SESSION_HEADER_NAME = "X-Curiosity-Session";
const SESSION_AUTH_HEADER_NAME = "x-curiosity-session-auth";

let _memorySessionToken: string | null = null;
let _memorySessionIsAuth = false;

function readGuestSessionToken(): string | null {
  if (_memorySessionToken) return _memorySessionToken;
  if (typeof window === "undefined") return null;
  try {
    const saved = window.localStorage.getItem(GUEST_SESSION_STORAGE_KEY);
    if (saved && saved.startsWith("usr_")) {
      _memorySessionToken = saved;
      _memorySessionIsAuth = false;
      return saved;
    }
  } catch {
    // Ignore storage access restrictions
  }
  return null;
}

function storeSessionToken(token: string | null, isAuthenticated?: boolean): void {
  if (!token) {
    _memorySessionToken = null;
    _memorySessionIsAuth = false;
    if (typeof window !== "undefined") {
      try {
        window.localStorage.removeItem(GUEST_SESSION_STORAGE_KEY);
      } catch {
        // ignore
      }
    }
    return;
  }

  const nextIsAuth = isAuthenticated ?? _memorySessionIsAuth;
  _memorySessionToken = token;
  _memorySessionIsAuth = nextIsAuth;

  if (typeof window !== "undefined") {
    try {
      if (nextIsAuth) {
        // Never persist authenticated account tokens in localStorage; keep in memory + HttpOnly cookie
        window.localStorage.removeItem(GUEST_SESSION_STORAGE_KEY);
      } else {
        // Persist anonymous guest session token so reading history & quiz recall survive reloads inside cookie-blocked iframes
        window.localStorage.setItem(GUEST_SESSION_STORAGE_KEY, token);
      }
    } catch {
      // ignore
    }
  }
}

export function clearClientSessionToken(): void {
  storeSessionToken(null, false);
}

export class ApiError extends Error {
  status: number;
  data?: unknown;
  constructor(message: string, status: number, data?: unknown) {
    super(message);
    this.status = status;
    this.data = data;
  }
}

async function requestJson<T>(
  path: string,
  init: RequestInit = {},
  retries = 1
): Promise<T> {
  let attempt = 0;
  while (true) {
    try {
      const token = readGuestSessionToken();
      const headers: Record<string, string> = {
        "Content-Type": "application/json",
        ...((init.headers as Record<string, string>) || {}),
      };
      if (token) {
        headers[SESSION_HEADER_NAME] = token;
      }

      const res = await fetch(path, {
        ...init,
        credentials: "include",
        headers,
      });

      const responseToken = res.headers.get(SESSION_HEADER_NAME);
      const responseAuthFlag = res.headers.get(SESSION_AUTH_HEADER_NAME);
      if (responseToken !== null) {
        if (responseToken === "") {
          storeSessionToken(null, false);
        } else {
          const authBool =
            responseAuthFlag === "1" ? true : responseAuthFlag === "0" ? false : undefined;
          storeSessionToken(responseToken, authBool);
        }
      }

      if (!res.ok) {
        let detail = `Request failed (${res.status})`;
        let errPayload: unknown = undefined;
        try {
          errPayload = await res.json();
          if (
            errPayload &&
            typeof errPayload === "object" &&
            "detail" in errPayload &&
            typeof (errPayload as { detail?: unknown }).detail === "string"
          ) {
            detail = (errPayload as { detail: string }).detail;
          }
        } catch {
          // ignore
        }
        throw new ApiError(detail, res.status, errPayload);
      }
      return (await res.json()) as T;
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.status >= 500 && attempt < retries) {
          attempt += 1;
          await new Promise((r) => setTimeout(r, 600 * attempt));
          continue;
        }
        throw err;
      }
      if (err instanceof DOMException && err.name === "AbortError") {
        throw err;
      }
      if (attempt < retries) {
        attempt += 1;
        await new Promise((r) => setTimeout(r, 600 * attempt));
        continue;
      }
      throw new ApiError("Network connection interrupted. Please check your connection.", 0);
    }
  }
}

export interface SessionAccountResult {
  user_id: string;
  is_new: boolean;
  is_authenticated: boolean;
  email: string | null;
  display_name: string | null;
  preferences: UserPreferences;
  rewards: UserRewardsSummary | null;
}

function parseOptionalRewards(raw: unknown): UserRewardsSummary | null {
  if (!raw) return null;
  const parsed = UserRewardsSummarySchema.safeParse(raw);
  return parsed.success ? parsed.data : null;
}

export async function initSession(payload?: {
  initial_interests?: string[];
  language?: string;
}): Promise<SessionAccountResult> {
  const data = await requestJson<{
    user_id: string;
    is_new: boolean;
    is_authenticated?: boolean;
    email?: string | null;
    display_name?: string | null;
    preferences: unknown;
    rewards?: unknown;
  }>("/api/session", {
    method: "POST",
    body: JSON.stringify(payload || {}),
  });
  return {
    user_id: data.user_id,
    is_new: data.is_new,
    is_authenticated: Boolean(data.is_authenticated),
    email: data.email ?? null,
    display_name: data.display_name ?? null,
    preferences: UserPreferencesSchema.parse(data.preferences),
    rewards: parseOptionalRewards(data.rewards),
  };
}

export async function registerAccount(payload: {
  email: string;
  password: string;
  display_name: string;
}): Promise<SessionAccountResult> {
  const data = await requestJson<{
    user_id: string;
    is_new: boolean;
    is_authenticated?: boolean;
    email?: string | null;
    display_name?: string | null;
    preferences: unknown;
    rewards?: unknown;
  }>("/api/auth/register", {
    method: "POST",
    body: JSON.stringify(payload),
  });
  return {
    user_id: data.user_id,
    is_new: data.is_new,
    is_authenticated: Boolean(data.is_authenticated),
    email: data.email ?? null,
    display_name: data.display_name ?? null,
    preferences: UserPreferencesSchema.parse(data.preferences),
    rewards: parseOptionalRewards(data.rewards),
  };
}

export async function loginAccount(payload: {
  email: string;
  password: string;
}): Promise<SessionAccountResult> {
  const data = await requestJson<{
    user_id: string;
    is_new: boolean;
    is_authenticated?: boolean;
    email?: string | null;
    display_name?: string | null;
    preferences: unknown;
    rewards?: unknown;
  }>("/api/auth/login", {
    method: "POST",
    body: JSON.stringify(payload),
  });
  return {
    user_id: data.user_id,
    is_new: data.is_new,
    is_authenticated: Boolean(data.is_authenticated),
    email: data.email ?? null,
    display_name: data.display_name ?? null,
    preferences: UserPreferencesSchema.parse(data.preferences),
    rewards: parseOptionalRewards(data.rewards),
  };
}

export async function logoutAccount(): Promise<SessionAccountResult> {
  clearClientSessionToken();
  const data = await requestJson<{
    user_id: string;
    is_new: boolean;
    is_authenticated?: boolean;
    email?: string | null;
    display_name?: string | null;
    preferences: unknown;
    rewards?: unknown;
  }>("/api/auth/logout", {
    method: "POST",
  });
  return {
    user_id: data.user_id,
    is_new: data.is_new,
    is_authenticated: Boolean(data.is_authenticated),
    email: data.email ?? null,
    display_name: data.display_name ?? null,
    preferences: UserPreferencesSchema.parse(data.preferences),
    rewards: parseOptionalRewards(data.rewards),
  };
}

export async function fetchSubjects(): Promise<string[]> {
  const data = await requestJson<{ subjects: string[] }>("/api/subjects", { method: "GET" });
  return data.subjects;
}

export interface FeaturedTopicBox {
  id: string;
  subject: string;
  title: string;
  excerpt: string;
  topicQuery: string;
  gradientClass: string;
  borderClass: string;
  accent: string;
  illustration: "ai" | "physics" | "psychology" | "economics" | "math" | "discover";
}

export async function fetchFeaturedTopics(signal?: AbortSignal): Promise<{
  language: string;
  items: FeaturedTopicBox[];
}> {
  return requestJson<{ language: string; items: FeaturedTopicBox[] }>(
    "/api/topics/featured",
    { method: "GET", cache: "no-store", signal }
  );
}

export async function fetchFeed(params: {
  limit?: number;
  excludeIds?: string[];
  avoidHeadings?: string[];
  signal?: AbortSignal;
}): Promise<{ items: DiscoverCard[]; next_cursor: string | null }> {
  const search = new URLSearchParams();
  search.set("limit", String(params.limit ?? 5));
  if (params.excludeIds && params.excludeIds.length > 0) {
    search.set("exclude", params.excludeIds.join(","));
  }
  if (params.avoidHeadings && params.avoidHeadings.length > 0) {
    search.set("avoid", params.avoidHeadings.slice(-20).join("||"));
  }
  const data = await requestJson<{ items: unknown[]; next_cursor: string | null }>(
    `/api/feed?${search.toString()}`,
    { method: "GET", cache: "no-store", signal: params.signal }
  );
  const parsedItems = z.array(DiscoverCardSchema).parse(data.items);
  return { items: parsedItems, next_cursor: data.next_cursor };
}

export async function generateMoreFeed(params: {
  count?: number;
  excludeIds?: string[];
  avoidHeadings?: string[];
  signal?: AbortSignal;
}): Promise<{ items: DiscoverCard[] }> {
  const data = await requestJson<{ items: unknown[] }>("/api/feed/generate", {
    method: "POST",
    signal: params.signal,
    body: JSON.stringify({
      count: params.count ?? 5,
      exclude_content_ids: params.excludeIds ?? [],
      avoid_headings: (params.avoidHeadings ?? []).slice(-20),
    }),
  });
  return { items: z.array(DiscoverCardSchema).parse(data.items) };
}

export async function generateKnowledgeCarousel(
  topic: string,
  signal?: AbortSignal
): Promise<KnowledgeCarousel> {
  const data = await requestJson<{ carousel: unknown }>("/api/knowledge/generate", {
    method: "POST",
    signal,
    body: JSON.stringify({ topic }),
  });
  return KnowledgeCarouselSchema.parse(data.carousel);
}

export async function listKnowledgeCarousels(): Promise<
  Array<{
    carousel_id: string;
    topic: string;
    subject: string;
    difficulty: "beginner" | "intermediate" | "advanced";
    created_at: string;
  }>
> {
  const data = await requestJson<{
    items: Array<{
      carousel_id: string;
      topic: string;
      subject: string;
      difficulty: "beginner" | "intermediate" | "advanced";
      created_at: string;
    }>;
  }>("/api/knowledge", { method: "GET" });
  return data.items;
}

export async function fetchKnowledgeCarousel(carouselId: string): Promise<KnowledgeCarousel> {
  const data = await requestJson<unknown>(`/api/knowledge/${carouselId}`, { method: "GET" });
  return KnowledgeCarouselSchema.parse(data);
}

export async function fetchPreferences(): Promise<UserPreferences> {
  const data = await requestJson<unknown>("/api/preferences", { method: "GET" });
  return UserPreferencesSchema.parse(data);
}

export async function updatePreferences(
  patch: Record<string, unknown>
): Promise<UserPreferences> {
  const data = await requestJson<unknown>("/api/preferences", {
    method: "PATCH",
    body: JSON.stringify(patch),
  });
  return UserPreferencesSchema.parse(data);
}

const _pendingInteractionFlushes = new Set<Promise<void>>();

export async function waitForPendingInteractions(): Promise<void> {
  if (_pendingInteractionFlushes.size === 0) return;
  await Promise.allSettled(Array.from(_pendingInteractionFlushes));
}

export async function fetchPersonalizationSummary(): Promise<PersonalizationSummary> {
  await waitForPendingInteractions();
  const data = await requestJson<unknown>("/api/personalization", { method: "GET" });
  return PersonalizationSummarySchema.parse(data);
}

export async function resetPersonalization(): Promise<void> {
  await waitForPendingInteractions();
  await requestJson("/api/personalization/reset", { method: "POST" });
}

export async function deleteAllUserData(): Promise<void> {
  await waitForPendingInteractions();
  await requestJson("/api/user/data", { method: "DELETE" });
  clearClientSessionToken();
}

export interface InteractionPayload {
  event_id: string;
  content_id: string;
  concept_id: string;
  subject: string;
  event_type: "impression" | "dwell" | "quick_skip" | "revisit" | "scroll_progress";
  active_ms: number;
  estimated_read_seconds: number;
  word_count: number;
  scroll_depth: number;
  is_revisit: boolean;
}

export async function sendInteractionsBatch(events: InteractionPayload[]): Promise<void> {
  if (events.length === 0) return;
  const task = requestJson<unknown>("/api/interactions", {
    method: "POST",
    keepalive: true,
    body: JSON.stringify({ events }),
  }).then(() => undefined);

  _pendingInteractionFlushes.add(task);
  try {
    await task;
  } finally {
    _pendingInteractionFlushes.delete(task);
  }
}

export async function generateQuizForTopic(
  payload: {
    content_id: string;
    topic: string;
    subject: string;
    content_text: string;
    related_concepts?: string[];
    difficulty?: "beginner" | "intermediate" | "advanced";
    question_count?: number;
    previous_questions?: string[];
    attempt_seed?: string;
  },
  signal?: AbortSignal
): Promise<QuizPayload> {
  const data = await requestJson<{ quiz: unknown }>("/api/quiz/generate", {
    method: "POST",
    signal,
    body: JSON.stringify(payload),
  });
  return QuizPayloadSchema.parse(data.quiz);
}

export async function submitQuizAnswer(payload: {
  quiz_id: string;
  question_id: string;
  selected_index: number;
}): Promise<QuizSingleAnswerResponse> {
  const data = await requestJson<unknown>(
    "/api/quiz/answer",
    {
      method: "POST",
      body: JSON.stringify(payload),
    },
    0
  );
  return QuizSingleAnswerResponseSchema.parse(data);
}

export async function submitQuizAttempt(
  payload: QuizAttemptSubmission
): Promise<{
  attempt: QuizAttemptRecord;
  already_submitted: boolean;
  net_coin_delta: number;
  newly_unlocked_characters: CharacterId[];
  rewards: UserRewardsSummary | null;
}> {
  const data = await requestJson<{
    attempt: unknown;
    already_submitted: boolean;
    net_coin_delta?: number;
    newly_unlocked_characters?: string[];
    rewards?: unknown;
  }>("/api/quiz/submit", {
    method: "POST",
    body: JSON.stringify(payload),
  });
  return {
    attempt: QuizAttemptRecordSchema.parse(data.attempt),
    already_submitted: Boolean(data.already_submitted),
    net_coin_delta: typeof data.net_coin_delta === "number" ? data.net_coin_delta : 0,
    newly_unlocked_characters: Array.isArray(data.newly_unlocked_characters)
      ? (data.newly_unlocked_characters as CharacterId[])
      : [],
    rewards: parseOptionalRewards(data.rewards),
  };
}

export async function fetchQuizHistory(): Promise<QuizHistorySummary> {
  const data = await requestJson<unknown>("/api/quiz/history", { method: "GET" });
  return QuizHistorySummarySchema.parse(data);
}

export async function fetchRewards(): Promise<UserRewardsSummary> {
  const data = await requestJson<unknown>("/api/rewards", {
    method: "GET",
    cache: "no-store",
  });
  return UserRewardsSummarySchema.parse(data);
}

export async function selectCompanionCharacter(
  characterId: CharacterId
): Promise<UserRewardsSummary> {
  const data = await requestJson<unknown>("/api/characters/select", {
    method: "POST",
    body: JSON.stringify({ character_id: characterId }),
  });
  return UserRewardsSummarySchema.parse(data);
}
