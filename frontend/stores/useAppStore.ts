import { create } from "zustand";
import type { CharacterId } from "@/lib/characters";
import type {
  DiscoverCard,
  KnowledgeCarousel,
  UserPreferences,
  UserRewardsSummary,
} from "@/schemas/content";

interface CuriosityState {
  sessionReady: boolean;
  userId: string | null;
  isAuthenticated: boolean;
  userEmail: string | null;
  displayName: string | null;
  preferences: UserPreferences | null;

  // Rewards & character collection state (hydrated from server)
  rewards: UserRewardsSummary | null;
  coinPulseTick: number;
  lastCoinDelta: number;
  pendingUnlocks: CharacterId[];

  // Discover state & preserved reading position
  discoverCards: DiscoverCard[];
  discoverActiveIndex: number;

  // Knowledge state & preserved position
  knowledgeTopicDraft: string;
  activeCarousel: KnowledgeCarousel | null;
  activeCarouselPage: number;
  knowledgeViewMode: "input" | "carousel";

  // Fullscreen state
  isFullscreen: boolean;

  // Quiz session state (strictly per session, audio OFF by default)
  dismissedQuizIds: Record<string, boolean>;
  completedQuizzes: Record<string, { score: number; total: number; accuracy: number }>;
  quizSoundEnabled: boolean;

  setSession: (
    userId: string,
    preferences: UserPreferences,
    auth?: {
      isAuthenticated?: boolean;
      email?: string | null;
      displayName?: string | null;
      rewards?: UserRewardsSummary | null;
    }
  ) => void;
  switchAccountSession: (
    userId: string,
    preferences: UserPreferences,
    auth: {
      isAuthenticated: boolean;
      email: string | null;
      displayName: string | null;
      rewards?: UserRewardsSummary | null;
    }
  ) => void;
  setPreferences: (preferences: UserPreferences) => void;
  setRewards: (rewards: UserRewardsSummary | null) => void;
  triggerCoinPulse: (delta: number) => void;
  enqueueUnlocks: (ids: CharacterId[]) => void;
  dismissUnlock: () => void;
  setDiscoverCards: (cards: DiscoverCard[]) => void;
  appendDiscoverCards: (cards: DiscoverCard[]) => void;
  setDiscoverActiveIndex: (index: number) => void;

  setKnowledgeTopicDraft: (topic: string) => void;
  openCarousel: (carousel: KnowledgeCarousel, pageIndex?: number) => void;
  setActiveCarouselPage: (pageIndex: number) => void;
  setKnowledgeViewMode: (mode: "input" | "carousel") => void;

  setFullscreen: (enabled: boolean) => void;
  dismissQuizPrompt: (contentId: string) => void;
  markQuizCompleted: (contentId: string, score: number, total: number, accuracy: number) => void;
  setQuizSoundEnabled: (enabled: boolean) => void;
  resetClientState: () => void;
}

export const useAppStore = create<CuriosityState>((set) => ({
  sessionReady: false,
  userId: null,
  isAuthenticated: false,
  userEmail: null,
  displayName: null,
  preferences: null,

  rewards: null,
  coinPulseTick: 0,
  lastCoinDelta: 0,
  pendingUnlocks: [],

  discoverCards: [],
  discoverActiveIndex: 0,

  knowledgeTopicDraft: "",
  activeCarousel: null,
  activeCarouselPage: 0,
  knowledgeViewMode: "input",

  isFullscreen: false,

  dismissedQuizIds: {},
  completedQuizzes: {},
  quizSoundEnabled: false,

  setSession: (userId, preferences, auth) =>
    set((state) => ({
      sessionReady: true,
      userId,
      preferences,
      isAuthenticated: auth?.isAuthenticated ?? false,
      userEmail: auth?.email ?? null,
      displayName: auth?.displayName ?? null,
      rewards: auth && "rewards" in auth ? auth.rewards ?? state.rewards : state.rewards,
    })),

  switchAccountSession: (userId, preferences, auth) =>
    set({
      sessionReady: true,
      userId,
      preferences,
      isAuthenticated: auth.isAuthenticated,
      userEmail: auth.email,
      displayName: auth.displayName,
      rewards: auth.rewards ?? null,
      coinPulseTick: 0,
      lastCoinDelta: 0,
      pendingUnlocks: [],
      discoverCards: [],
      discoverActiveIndex: 0,
      knowledgeTopicDraft: "",
      activeCarousel: null,
      activeCarouselPage: 0,
      knowledgeViewMode: "input",
      dismissedQuizIds: {},
      completedQuizzes: {},
    }),

  setPreferences: (preferences) => set({ preferences }),

  setRewards: (rewards) => set({ rewards }),

  triggerCoinPulse: (delta) =>
    set((state) => ({
      coinPulseTick: state.coinPulseTick + 1,
      lastCoinDelta: delta,
    })),

  enqueueUnlocks: (ids) =>
    set((state) => {
      if (ids.length === 0) return state;
      const existing = new Set(state.pendingUnlocks);
      const next = [...state.pendingUnlocks];
      for (const id of ids) {
        if (!existing.has(id)) {
          existing.add(id);
          next.push(id);
        }
      }
      return { pendingUnlocks: next };
    }),

  dismissUnlock: () =>
    set((state) => ({
      pendingUnlocks: state.pendingUnlocks.slice(1),
    })),

  setDiscoverCards: (cards) => set({ discoverCards: cards }),

  appendDiscoverCards: (newCards) =>
    set((state) => {
      const seen = new Set(state.discoverCards.map((c) => c.content_id));
      const unique = newCards.filter((c) => !seen.has(c.content_id));
      return { discoverCards: [...state.discoverCards, ...unique] };
    }),

  setDiscoverActiveIndex: (index) => set({ discoverActiveIndex: index }),

  setKnowledgeTopicDraft: (topic) => set({ knowledgeTopicDraft: topic }),

  openCarousel: (carousel, pageIndex = 0) =>
    set({
      activeCarousel: carousel,
      activeCarouselPage: pageIndex,
      knowledgeViewMode: "carousel",
    }),

  setActiveCarouselPage: (pageIndex) => set({ activeCarouselPage: pageIndex }),
  setKnowledgeViewMode: (mode) => set({ knowledgeViewMode: mode }),

  setFullscreen: (enabled) => set({ isFullscreen: enabled }),

  dismissQuizPrompt: (contentId) =>
    set((state) => ({
      dismissedQuizIds: { ...state.dismissedQuizIds, [contentId]: true },
    })),

  markQuizCompleted: (contentId, score, total, accuracy) =>
    set((state) => ({
      dismissedQuizIds: { ...state.dismissedQuizIds, [contentId]: true },
      completedQuizzes: {
        ...state.completedQuizzes,
        [contentId]: { score, total, accuracy },
      },
    })),

  setQuizSoundEnabled: (enabled) => set({ quizSoundEnabled: enabled }),

  resetClientState: () =>
    set({
      sessionReady: false,
      userId: null,
      isAuthenticated: false,
      userEmail: null,
      displayName: null,
      preferences: null,
      rewards: null,
      coinPulseTick: 0,
      lastCoinDelta: 0,
      pendingUnlocks: [],
      discoverCards: [],
      discoverActiveIndex: 0,
      knowledgeTopicDraft: "",
      activeCarousel: null,
      activeCarouselPage: 0,
      knowledgeViewMode: "input",
      isFullscreen: false,
      dismissedQuizIds: {},
      completedQuizzes: {},
      quizSoundEnabled: false,
    }),
}));
