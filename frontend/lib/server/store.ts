import fs from "fs";
import path from "path";
import type { CharacterId } from "@/lib/characters";
import type {
  CoinTransaction,
  KnowledgeCarousel,
  QuizAttemptRecord,
  QuizPayload,
  UserPreferences,
} from "@/schemas/content";

export interface UserRewardsRecord {
  coin_balance: number;
  lifetime_coins_earned: number;
  unlocked_character_ids: CharacterId[];
  selected_character_id: CharacterId;
  processed_question_keys: string[];
  transactions: CoinTransaction[];
  updated_at: string;
}

const REWARDS_SNAPSHOT_PATH = path.join(process.cwd(), ".data", "rewards.json");

function isDiskPersistenceEnabled(): boolean {
  return process.env.NODE_ENV !== "test" && !process.env.VITEST;
}

function defaultRewardsRecord(): UserRewardsRecord {
  return {
    coin_balance: 0,
    lifetime_coins_earned: 0,
    unlocked_character_ids: ["curio"],
    selected_character_id: "curio",
    processed_question_keys: [],
    transactions: [],
    updated_at: new Date().toISOString(),
  };
}

function loadRewardsFromDisk(): Map<string, UserRewardsRecord> {
  const map = new Map<string, UserRewardsRecord>();
  if (!isDiskPersistenceEnabled()) return map;
  try {
    if (!fs.existsSync(REWARDS_SNAPSHOT_PATH)) return map;
    const raw = fs.readFileSync(REWARDS_SNAPSHOT_PATH, "utf8");
    const parsed = JSON.parse(raw) as Record<string, Partial<UserRewardsRecord>>;
    if (!parsed || typeof parsed !== "object") return map;
    for (const [userId, rec] of Object.entries(parsed)) {
      if (!rec || typeof rec !== "object") continue;
      const unlocked = Array.isArray(rec.unlocked_character_ids)
        ? Array.from(new Set(["curio", ...rec.unlocked_character_ids])) as CharacterId[]
        : (["curio"] as CharacterId[]);
      const selected =
        typeof rec.selected_character_id === "string" && unlocked.includes(rec.selected_character_id as CharacterId)
          ? (rec.selected_character_id as CharacterId)
          : "curio";
      map.set(userId, {
        coin_balance: Math.max(0, Math.floor(Number(rec.coin_balance) || 0)),
        lifetime_coins_earned: Math.max(0, Math.floor(Number(rec.lifetime_coins_earned) || 0)),
        unlocked_character_ids: unlocked,
        selected_character_id: selected,
        processed_question_keys: Array.isArray(rec.processed_question_keys)
          ? rec.processed_question_keys.filter((k): k is string => typeof k === "string")
          : [],
        transactions: Array.isArray(rec.transactions) ? rec.transactions.slice(0, 200) : [],
        updated_at: typeof rec.updated_at === "string" ? rec.updated_at : new Date().toISOString(),
      });
    }
  } catch {
    // Gracefully start fresh if snapshot is absent or malformed
  }
  return map;
}

export function persistRewardsSnapshot(): void {
  if (!isDiskPersistenceEnabled()) return;
  try {
    const store = getStore();
    const dir = path.dirname(REWARDS_SNAPSHOT_PATH);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    const obj: Record<string, UserRewardsRecord> = {};
    for (const [userId, rec] of store.rewards.entries()) {
      obj[userId] = rec;
    }
    const tmpPath = `${REWARDS_SNAPSHOT_PATH}.${process.pid}.${Date.now()}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(obj, null, 2), "utf8");
    fs.renameSync(tmpPath, REWARDS_SNAPSHOT_PATH);
  } catch {
    // Keep runtime state intact even if disk write fails in read-only environments
  }
}

export interface ConceptNode {
  concept_id: string;
  name: string;
  subject: string;
  description: string;
  related_concepts: string[];
  difficulty: "beginner" | "intermediate" | "advanced";
}

export interface UserRecord {
  user_id: string;
  is_authenticated: boolean;
  email: string | null;
  display_name: string | null;
  password_hash: string | null;
  created_at: string;
  updated_at: string;
}

export interface TopicStat {
  score: number;
  interaction_count: number;
  total_active_seconds: number;
}

export interface UserProfile {
  topic_stats: Record<string, TopicStat>;
  exposed_concept_ids: string[];
  recent_concepts: string[];
  recent_headings: string[];
  interaction_count: number;
  short_term_active: boolean;
  long_term_active: boolean;
  last_interaction_at: string | null;
}

export const CONCEPT_TAXONOMY: ConceptNode[] = [
  {
    concept_id: "virtual_memory",
    name: "Virtual Memory",
    subject: "Computer Science",
    description:
      "How the MMU and page tables isolate processes using virtual address spaces mapped to physical RAM.",
    related_concepts: ["operating_system_scheduling", "cpu_caching", "page_replacement"],
    difficulty: "intermediate",
  },
  {
    concept_id: "operating_system_scheduling",
    name: "Operating System Scheduling",
    subject: "Computer Science",
    description:
      "Algorithms like preemptive round-robin and multilevel feedback queues that allocate CPU time across runnable threads.",
    related_concepts: ["virtual_memory", "concurrency_deadlocks", "context_switching"],
    difficulty: "intermediate",
  },
  {
    concept_id: "consistent_hashing",
    name: "Consistent Hashing",
    subject: "Computer Science",
    description:
      "Mapping keys and nodes onto a hash ring to minimize data movement when cluster nodes join or leave.",
    related_concepts: ["bloom_filters", "consensus_raft", "distributed_locks"],
    difficulty: "intermediate",
  },
  {
    concept_id: "bloom_filters",
    name: "Bloom Filters",
    subject: "Computer Science",
    description:
      "Space-efficient probabilistic bit-array structures that test set membership with zero false negatives.",
    related_concepts: ["consistent_hashing", "probabilistic_data_structures"],
    difficulty: "intermediate",
  },
  {
    concept_id: "gradient_descent",
    name: "Gradient Descent",
    subject: "Artificial Intelligence",
    description:
      "Iterative first-order optimization that updates parameters opposite the gradient of a differentiable loss surface.",
    related_concepts: ["backpropagation", "loss_functions", "learning_rate_scheduling"],
    difficulty: "beginner",
  },
  {
    concept_id: "backpropagation",
    name: "Backpropagation",
    subject: "Artificial Intelligence",
    description:
      "Applying the chain rule in reverse mode across computation graphs to compute parameter gradients efficiently.",
    related_concepts: ["gradient_descent", "automatic_differentiation", "attention_mechanism"],
    difficulty: "intermediate",
  },
  {
    concept_id: "attention_mechanism",
    name: "Scaled Dot-Product Attention",
    subject: "Artificial Intelligence",
    description:
      "Query-key-value similarity weighting allowing neural networks to dynamically route context across tokens.",
    related_concepts: ["backpropagation", "information_entropy", "reinforcement_learning"],
    difficulty: "advanced",
  },
  {
    concept_id: "reinforcement_learning",
    name: "Reinforcement Learning",
    subject: "Artificial Intelligence",
    description:
      "Sequential decision making where agents balance exploration and exploitation to maximize discounted return.",
    related_concepts: ["markov_decision_processes", "game_theory", "gradient_descent"],
    difficulty: "intermediate",
  },
  {
    concept_id: "bayes_theorem",
    name: "Bayes' Theorem",
    subject: "Mathematics",
    description:
      "Updating prior beliefs into posterior probabilities using likelihood ratios as new evidence arrives.",
    related_concepts: ["information_entropy", "conditional_independence", "expected_value"],
    difficulty: "beginner",
  },
  {
    concept_id: "information_entropy",
    name: "Shannon Information Entropy",
    subject: "Mathematics",
    description:
      "Quantifying expected surprise and minimum lossless compression length of a probability distribution.",
    related_concepts: ["bayes_theorem", "attention_mechanism", "kl_divergence"],
    difficulty: "intermediate",
  },
  {
    concept_id: "eigenvalues_eigenvectors",
    name: "Eigenvalues and Eigenvectors",
    subject: "Mathematics",
    description:
      "Invariant directions of a linear transformation that reveal dominant axes of variance, stability, and resonance.",
    related_concepts: ["singular_value_decomposition", "markov_chains"],
    difficulty: "intermediate",
  },
  {
    concept_id: "fourier_transform",
    name: "The Fourier Transform",
    subject: "Mathematics",
    description:
      "Decomposing signals and functions into constituent sinusoidal frequencies for analysis and filtering.",
    related_concepts: ["eigenvalues_eigenvectors", "wave_particle_duality"],
    difficulty: "advanced",
  },
  {
    concept_id: "opportunity_cost",
    name: "Opportunity Cost",
    subject: "Economics",
    description:
      "The value of the next best foregone alternative whenever scarce resources or time are committed.",
    related_concepts: ["comparative_advantage", "market_equilibrium", "game_theory"],
    difficulty: "beginner",
  },
  {
    concept_id: "market_equilibrium",
    name: "Market Equilibrium",
    subject: "Economics",
    description:
      "The price-quantity intersection where buyers' willingness to pay balances sellers' marginal cost of supply.",
    related_concepts: ["opportunity_cost", "monetary_policy", "price_elasticity"],
    difficulty: "beginner",
  },
  {
    concept_id: "monetary_policy",
    name: "Monetary Policy Transmission",
    subject: "Economics",
    description:
      "How central bank interest-rate and reserve adjustments ripple through credit, asset prices, and inflation.",
    related_concepts: ["market_equilibrium", "inflation_expectations", "fiscal_multiplier"],
    difficulty: "intermediate",
  },
  {
    concept_id: "game_theory",
    name: "Nash Equilibrium in Game Theory",
    subject: "Economics",
    description:
      "Strategic stability where no rational player can improve their payoff by unilaterally changing strategy.",
    related_concepts: ["opportunity_cost", "prisoners_dilemma", "mechanism_design"],
    difficulty: "intermediate",
  },
  {
    concept_id: "cognitive_dissonance",
    name: "Cognitive Dissonance",
    subject: "Psychology",
    description:
      "Mental discomfort from holding contradictory beliefs and behaviors, motivating rationalization or belief change.",
    related_concepts: ["confirmation_bias", "human_memory_formation"],
    difficulty: "beginner",
  },
  {
    concept_id: "human_memory_formation",
    name: "Human Memory Consolidation",
    subject: "Psychology",
    description:
      "How hippocampal encoding transfers fragile short-term traces into distributed neocortical long-term networks.",
    related_concepts: ["spaced_repetition", "cognitive_dissonance", "neuroplasticity"],
    difficulty: "intermediate",
  },
  {
    concept_id: "prospect_theory",
    name: "Prospect Theory & Loss Aversion",
    subject: "Psychology",
    description:
      "Why humans evaluate outcomes relative to a reference point and weigh losses roughly twice as heavily as gains.",
    related_concepts: ["opportunity_cost", "game_theory", "cognitive_dissonance"],
    difficulty: "intermediate",
  },
  {
    concept_id: "roman_political_institutions",
    name: "Roman Republican Institutions",
    subject: "History",
    description:
      "Checks and balances across consuls, Senate, tribunes, and assemblies—and how institutional strain led to autocracy.",
    related_concepts: ["silk_road_trade", "constitutional_checks"],
    difficulty: "intermediate",
  },
  {
    concept_id: "printing_press_reformation",
    name: "Movable Type & Information Cascades",
    subject: "History",
    description:
      "How Gutenberg's press collapsed replication costs and accelerated scientific and religious transformation in Europe.",
    related_concepts: ["roman_political_institutions", "industrial_revolution_energy"],
    difficulty: "beginner",
  },
  {
    concept_id: "bretton_woods_system",
    name: "The Bretton Woods Monetary Order",
    subject: "History",
    description:
      "Post-1944 fixed exchange rates anchored to gold-convertible dollars, and why the Triffin dilemma ended it in 1971.",
    related_concepts: ["monetary_policy", "comparative_advantage"],
    difficulty: "advanced",
  },
  {
    concept_id: "quantum_entanglement",
    name: "Quantum Entanglement",
    subject: "Physics",
    description:
      "Non-factorizable composite quantum states exhibiting correlations stronger than any local hidden-variable theory.",
    related_concepts: ["special_relativity", "second_law_thermodynamics"],
    difficulty: "intermediate",
  },
  {
    concept_id: "special_relativity",
    name: "Special Relativity & Time Dilation",
    subject: "Physics",
    description:
      "Why the invariance of light speed forces space and time intervals to mix across inertial reference frames.",
    related_concepts: ["quantum_entanglement", "noethers_theorem"],
    difficulty: "intermediate",
  },
  {
    concept_id: "second_law_thermodynamics",
    name: "Entropy & the Second Law",
    subject: "Physics",
    description:
      "Statistical emergence of irreversible macroscopic directionality from time-reversible microscopic dynamics.",
    related_concepts: ["information_entropy", "quantum_entanglement"],
    difficulty: "beginner",
  },
  {
    concept_id: "crispr_gene_editing",
    name: "CRISPR-Cas9 Adaptive Immunity",
    subject: "Biology",
    description:
      "How bacterial RNA-guided nucleases recognize viral sequences and became programmable genome-editing tools.",
    related_concepts: ["protein_folding", "natural_selection_drift"],
    difficulty: "intermediate",
  },
  {
    concept_id: "atp_chemiosmosis",
    name: "Cellular Respiration & Chemiosmosis",
    subject: "Biology",
    description:
      "Using proton electrochemical gradients across mitochondrial membranes to drive ATP synthase molecular turbines.",
    related_concepts: ["second_law_thermodynamics", "crispr_gene_editing"],
    difficulty: "intermediate",
  },
  {
    concept_id: "falsificationism",
    name: "Popperian Falsificationism",
    subject: "Philosophy",
    description:
      "Distinguishing empirical science from unfalsifiable claims through risky, testable predictions.",
    related_concepts: ["bayes_theorem", "cognitive_dissonance"],
    difficulty: "beginner",
  },
  {
    concept_id: "veil_of_ignorance",
    name: "Rawls' Veil of Ignorance",
    subject: "Philosophy",
    description:
      "A thought experiment for designing fair social institutions without knowing one's eventual place in society.",
    related_concepts: ["game_theory", "roman_political_institutions"],
    difficulty: "beginner",
  },
  {
    concept_id: "network_effects_moats",
    name: "Network Effects & Switching Costs",
    subject: "Business",
    description:
      "When each marginal participant increases platform utility—and where congestion or multi-homing erodes the moat.",
    related_concepts: ["market_equilibrium", "game_theory"],
    difficulty: "beginner",
  },
];

export const AVAILABLE_SUBJECTS: string[] = Array.from(
  new Set(CONCEPT_TAXONOMY.map((c) => c.subject))
).sort();

export function defaultPreferences(): UserPreferences {
  return {
    explicit_interests: [],
    excluded_subjects: [],
    subject_weights: {},
    complexity: "intermediate",
    preferred_length: "balanced",
    language: "en",
    personalization_enabled: true,
    onboarding_completed: false,
  };
}

export function defaultProfile(): UserProfile {
  return {
    topic_stats: {},
    exposed_concept_ids: [],
    recent_concepts: [],
    recent_headings: [],
    interaction_count: 0,
    short_term_active: false,
    long_term_active: false,
    last_interaction_at: null,
  };
}

interface CuriosityMemoryStore {
  users: Map<string, UserRecord>;
  emailToUserId: Map<string, string>;
  preferences: Map<string, UserPreferences>;
  profiles: Map<string, UserProfile>;
  seenEventIds: Map<string, Set<string>>;
  carousels: Map<string, Array<KnowledgeCarousel & { user_id: string }>>;
  carouselCache: Map<string, KnowledgeCarousel>;
  quizHistory: Map<string, QuizAttemptRecord[]>;
  seenQuizSubmissionIds: Map<string, Set<string>>;
  quizCatalog: Map<string, QuizPayload>;
  rewards: Map<string, UserRewardsRecord>;
  sessionSecret: string;
}

const globalForStore = globalThis as unknown as {
  __curiosityMemoryStore?: CuriosityMemoryStore;
};

export function getStore(): CuriosityMemoryStore {
  if (!globalForStore.__curiosityMemoryStore) {
    globalForStore.__curiosityMemoryStore = {
      users: new Map(),
      emailToUserId: new Map(),
      preferences: new Map(),
      profiles: new Map(),
      seenEventIds: new Map(),
      carousels: new Map(),
      carouselCache: new Map(),
      quizHistory: new Map(),
      seenQuizSubmissionIds: new Map(),
      quizCatalog: new Map(),
      rewards: loadRewardsFromDisk(),
      sessionSecret:
        process.env.SESSION_SECRET?.trim() ||
        "curiosity-ephemeral-dev-session-secret-change-in-prod",
    };
  }
  return globalForStore.__curiosityMemoryStore;
}

export function upsertUser(userId: string): UserRecord {
  const store = getStore();
  const now = new Date().toISOString();
  const existing = store.users.get(userId);
  if (existing) {
    existing.updated_at = now;
    return existing;
  }
  const created: UserRecord = {
    user_id: userId,
    is_authenticated: false,
    email: null,
    display_name: null,
    password_hash: null,
    created_at: now,
    updated_at: now,
  };
  store.users.set(userId, created);
  return created;
}

export function getOrCreatePreferences(userId: string): UserPreferences {
  const store = getStore();
  const existing = store.preferences.get(userId);
  if (existing) return existing;
  const prefs = defaultPreferences();
  store.preferences.set(userId, prefs);
  return prefs;
}

export function getOrCreateProfile(userId: string): UserProfile {
  const store = getStore();
  const existing = store.profiles.get(userId);
  if (existing) return existing;
  const prof = defaultProfile();
  store.profiles.set(userId, prof);
  return prof;
}

export function getOrCreateRewards(userId: string): UserRewardsRecord {
  const store = getStore();
  const existing = store.rewards.get(userId);
  if (existing) return existing;
  const fresh = defaultRewardsRecord();
  store.rewards.set(userId, fresh);
  return fresh;
}

export function getUserQuizHistory(userId: string): QuizAttemptRecord[] {
  const store = getStore();
  return store.quizHistory.get(userId) || [];
}

export function deleteAllUserData(userId: string): void {
  const store = getStore();
  const user = store.users.get(userId);
  if (user?.email) {
    store.emailToUserId.delete(user.email);
  }
  store.users.delete(userId);
  store.preferences.delete(userId);
  store.profiles.delete(userId);
  store.seenEventIds.delete(userId);
  store.carousels.delete(userId);
  store.quizHistory.delete(userId);
  store.seenQuizSubmissionIds.delete(userId);
  store.rewards.delete(userId);
  persistRewardsSnapshot();
}
