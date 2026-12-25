import crypto from "crypto";
import type { CharacterId } from "@/lib/characters";
import {
  QuizAttemptRecordSchema,
  QuizPayloadSchema,
  QuizQuestionSchema,
  type ContentBlock,
  type DiscoverCard,
  type QuizAttemptRecord,
  type QuizAttemptSubmission,
  type QuizPayload,
  type QuizQuestion,
  type UserRewardsSummary,
} from "@/schemas/content";
import { callGroqJson } from "@/lib/server/content-generator";
import { applyQuizSignalToProfile } from "@/lib/server/ml";
import { buildRewardsSummary, processRemainingQuizRewards } from "@/lib/server/rewards";
import { getOrCreatePreferences, getOrCreateProfile, getStore } from "@/lib/server/store";

export function extractTextFromBlocks(blocks: ContentBlock[]): string {
  const parts: string[] = [];
  for (const b of blocks) {
    switch (b.type) {
      case "heading":
      case "subheading":
        break;
      case "paragraph":
      case "highlight":
        parts.push(b.text);
        break;
      case "rich_text":
        parts.push(b.segments.map((s) => s.text).join(""));
        break;
      case "metric_callout":
        parts.push(`${b.value} — ${b.label}${b.context ? `: ${b.context}` : ""}`);
        break;
      case "ordered_list":
      case "unordered_list":
        parts.push(...b.items);
        break;
      case "comparison":
        parts.push(...b.columns.map((c) => c.body));
        break;
      case "example":
        parts.push(b.body);
        if (b.takeaway) parts.push(b.takeaway);
        break;
      case "timeline":
        parts.push(...b.events.map((e) => e.detail));
        break;
      case "summary":
        parts.push(b.text);
        break;
      case "grid":
        parts.push(...b.items.map((item) => item.body));
        break;
      default:
        break;
    }
  }
  return parts
    .map((p) => p.replace(/\s+/g, " ").trim())
    .filter(Boolean)
    .join("\n")
    .trim()
    .slice(0, 6400);
}

function shuffleOptionsWithAnswer(
  options: [string, string, string, string],
  correctAnswer: number,
  seedInput: string
): { options: [string, string, string, string]; correctAnswer: number } {
  const indices = [0, 1, 2, 3];
  const digest = crypto.createHash("sha256").update(seedInput).digest();
  for (let i = indices.length - 1; i > 0; i--) {
    const j = digest[i] % (i + 1);
    const tmp = indices[i];
    indices[i] = indices[j];
    indices[j] = tmp;
  }
  const newOptions = indices.map((idx) => options[idx]) as [string, string, string, string];
  const newCorrect = indices.indexOf(correctAnswer);
  return {
    options: newOptions,
    correctAnswer: newCorrect >= 0 ? newCorrect : 0,
  };
}

const BANNED_META_OPTION_RE =
  /flash cards?\s+(?:state|report|say|indicate|describe)|none of the evidence|no historical or factual record|no meaningful role|contradicts the main explanation|separate concept unrelated|outdated theory that|works strictly in reverse|no effect on anything|only applies outside|reverses the outcome described|opuesto respecto a|afirma[n]? lo contrario|ninguna evidencia|no existe registro|no tuvo ningún papel|contradice la explicación|les fiches affirment|aucun élément présenté|aucune trace documentée|contredit l'explication|die karten sagen|kein beleg in den karten|keinen dokumentierten beleg|widerspricht der zentralen|फ़्लैश कार्ड में.*विपरीत|कोई प्रमाण नहीं|कोई प्रमाणित रिकॉर्ड नहीं|कोई महत्वपूर्ण योगदान नहीं|カードには.*逆|裏付ける記述がありません|記録された事実は存在しません/i;

export function validateAndNormalizeQuizQuestions(
  rawQuestions: unknown,
  fallbackConcept: string,
  seedSalt: string
): QuizQuestion[] {
  if (!Array.isArray(rawQuestions)) return [];

  const valid: QuizQuestion[] = [];
  const seenPrompts = new Set<string>();

  for (let idx = 0; idx < rawQuestions.length && valid.length < 4; idx++) {
    const item = rawQuestions[idx];
    if (!item || typeof item !== "object") continue;
    const record = item as Record<string, unknown>;

    const questionText = String(record.question || "").trim().replace(/\s+/g, " ");
    const promptKey = questionText.toLowerCase();
    if (
      questionText.length < 10 ||
      seenPrompts.has(promptKey) ||
      /_{2,}|fill in the (?:blank|missing)/i.test(questionText)
    ) {
      continue;
    }

    if (!Array.isArray(record.options) || record.options.length !== 4) continue;
    const cleanedOptions = record.options.map((opt) =>
      String(opt ?? "").trim().replace(/\s+/g, " ").slice(0, 220)
    );
    const uniqueNormalized = new Set(cleanedOptions.map((o) => o.toLowerCase()));
    if (
      cleanedOptions.some((o) => o.length === 0 || BANNED_META_OPTION_RE.test(o)) ||
      uniqueNormalized.size < 4
    ) {
      continue;
    }

    const rawIdx = Number(record.correctAnswer);
    if (!Number.isInteger(rawIdx) || rawIdx < 0 || rawIdx > 3) continue;

    const explanation = String(record.explanation || "").trim().replace(/\s+/g, " ").slice(0, 420);
    if (explanation.length < 10) continue;

    const conceptRef =
      String(record.concept_reference || fallbackConcept)
        .trim()
        .replace(/\s+/g, " ")
        .slice(0, 90) || fallbackConcept;

    const shuffled = shuffleOptionsWithAnswer(
      cleanedOptions as [string, string, string, string],
      rawIdx,
      `${seedSalt}|${idx}|${questionText}`
    );

    const parsed = QuizQuestionSchema.safeParse({
      question_id: `q_${crypto
        .createHash("sha256")
        .update(`${seedSalt}|${idx}|${questionText}`)
        .digest("hex")
        .slice(0, 12)}`,
      question: questionText.slice(0, 280),
      options: shuffled.options,
      correctAnswer: shuffled.correctAnswer,
      explanation,
      concept_reference: conceptRef,
    });

    if (parsed.success) {
      seenPrompts.add(promptKey);
      valid.push(parsed.data);
    }
  }

  return valid;
}

// ---------- Domain-aware plausible distractor banks ----------

const INDIAN_STATES = [
  "Gujarat",
  "Maharashtra",
  "Rajasthan",
  "Uttar Pradesh",
  "Karnataka",
  "Tamil Nadu",
  "Madhya Pradesh",
  "West Bengal",
  "Bihar",
  "Kerala",
  "Telangana",
  "Punjab",
  "Haryana",
  "Odisha",
  "Assam",
];

const INDIAN_CITIES = [
  "Varanasi",
  "Vadnagar",
  "Ahmedabad",
  "Gandhinagar",
  "Lucknow",
  "Surat",
  "Jaipur",
  "Pune",
  "Nagpur",
  "Bhopal",
  "Indore",
  "Patna",
  "Amritsar",
  "Ayodhya",
  "Kanpur",
  "Mumbai",
  "Kolkata",
  "Chennai",
  "Hyderabad",
  "Bengaluru",
];

const WORLD_CITIES = [
  "London",
  "Paris",
  "Berlin",
  "Rome",
  "Vienna",
  "Tokyo",
  "Kyoto",
  "New York",
  "Boston",
  "Chicago",
  "Athens",
  "Cairo",
  "Istanbul",
  "Geneva",
  "Florence",
  "Zurich",
  "Milan",
  "Madrid",
];

const COUNTRIES = [
  "India",
  "United States",
  "United Kingdom",
  "France",
  "Germany",
  "Japan",
  "China",
  "Italy",
  "Russia",
  "Brazil",
  "Canada",
  "Australia",
  "Spain",
  "Egypt",
  "Greece",
  "Mexico",
];

const INDIAN_PARTIES_AND_ORGS = [
  "Bharatiya Janata Party (BJP)",
  "Indian National Congress (INC)",
  "Aam Aadmi Party (AAP)",
  "Samajwadi Party (SP)",
  "Bahujan Samaj Party (BSP)",
  "Trinamool Congress (TMC)",
  "Nationalist Congress Party (NCP)",
  "Communist Party of India (CPI)",
  "Rashtriya Swayamsevak Sangh (RSS)",
  "Janata Dal (United)",
];

const GLOBAL_ORGS = [
  "United Nations",
  "European Union",
  "World Health Organization",
  "NATO",
  "International Monetary Fund",
  "World Trade Organization",
  "UNESCO",
  "World Bank",
  "Red Cross",
  "ASEAN",
];

const SUBJECT_CONCEPT_BANKS: Record<string, string[]> = {
  physics: [
    "Thermodynamic Equilibrium",
    "Quantum Tunneling",
    "Electromagnetic Induction",
    "Conservation of Momentum",
    "Doppler Effect",
    "Wave-Particle Duality",
    "Gravitational Lensing",
    "Superposition",
    "Entropy Increase",
    "Special Relativity",
  ],
  astronomy: [
    "Redshift",
    "Neutron Degeneracy",
    "Solar Wind",
    "Main Sequence",
    "Event Horizon",
    "Roche Limit",
    "Orbital Resonance",
    "Chandrasekhar Limit",
    "Cosmic Microwave Background",
  ],
  biology: [
    "Cellular Respiration",
    "Natural Selection",
    "Protein Synthesis",
    "Homeostasis",
    "Mitosis",
    "Enzyme Catalysis",
    "Symbiosis",
    "Osmosis",
    "Gene Expression",
    "Photosynthesis",
  ],
  "computer science": [
    "Binary Search",
    "Hash Collisions",
    "Garbage Collection",
    "Deadlock Prevention",
    "Dynamic Programming",
    "Public-Key Encryption",
    "Cache Locality",
    "Consistent Hashing",
    "Virtual Memory",
  ],
  "artificial intelligence": [
    "Gradient Descent",
    "Overfitting",
    "Tokenization",
    "Reinforcement Learning",
    "Attention Mechanism",
    "Backpropagation",
    "Regularization",
    "Transfer Learning",
  ],
  mathematics: [
    "Prime Factorization",
    "Bayes' Theorem",
    "Normal Distribution",
    "Eigenvalues",
    "Game Theory",
    "Modular Arithmetic",
    "Fourier Transform",
    "Induction Proof",
  ],
  economics: [
    "Opportunity Cost",
    "Supply and Demand",
    "Comparative Advantage",
    "Monetary Policy",
    "Fiscal Stimulus",
    "Market Equilibrium",
    "Inflation Targeting",
    "Network Effects",
  ],
  psychology: [
    "Cognitive Dissonance",
    "Confirmation Bias",
    "Classical Conditioning",
    "Working Memory",
    "Loss Aversion",
    "Anchoring Effect",
    "Operant Conditioning",
    "Neuroplasticity",
  ],
  history: [
    "Industrial Revolution",
    "Maritime Trade Routes",
    "Feudal Governance",
    "Diplomatic Treaties",
    "Renaissance Patronage",
    "Agrarian Reform",
    "Mercantilism",
    "Printing Revolution",
  ],
  philosophy: [
    "Utilitarianism",
    "Empiricism",
    "Rationalism",
    "Stoicism",
    "Epistemology",
    "Deontology",
    "Social Contract",
    "Falsifiability",
  ],
  business: [
    "Brand Positioning",
    "Unit Economics",
    "Supply Chain Integration",
    "Economies of Scale",
    "Market Segmentation",
    "Recurring Revenue",
    "Competitive Moat",
  ],
  "politics & society": [
    "Parliamentary Majority",
    "Coalition Governance",
    "Federal Representation",
    "Constitutional Amendment",
    "Public Infrastructure Policy",
    "Regional Autonomy",
    "Legislative Reform",
    "Electoral Constituency",
  ],
  "arts & culture": [
    "Haute Couture",
    "Minimalist Silhouette",
    "Streetwear Revival",
    "Textiles & Draping",
    "Art Deco",
    "Impressionism",
    "Baroque Ornamentation",
    "Avant-Garde Design",
  ],
};

const PHYSICS_OUTCOME_DISTRACTORS = [
  "Radiation pressure permanently balances gravity and stabilizes the surface",
  "The core cools steadily into a solid metallic planet with weak gravity",
  "Light wavelengths stretch into visible blue rays that escape freely",
  "Magnetic fields reverse direction and push all nearby matter outward",
  "Subatomic particles freeze in place and stop interacting with mass",
  "Time accelerates rapidly near the boundary compared with distant space",
];

const BIOLOGY_OUTCOME_DISTRACTORS = [
  "It permanently shuts down cellular metabolism to conserve oxygen",
  "It converts surrounding sunlight directly into stored mineral salts",
  "It replaces DNA transcription with purely mechanical cell division",
  "It blocks nerve signaling to prevent any response to the environment",
  "It dissolves the cell membrane to release nutrients into open air",
];

const GENERAL_SCIENCE_DISTRACTORS = [
  "Only high-energy X-rays and gamma rays can travel outward",
  "Visible light escapes freely while radio waves remain trapped",
  "Low-frequency sound waves carry energy outward through vacuum",
  "Energy doubles each time it reflects inside the boundary",
  "Its mass decreases continuously until it vanishes in minutes",
];

const NUMBER_WORDS: Record<string, number> = {
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
  eleven: 11,
  twelve: 12,
  thirteen: 13,
  fourteen: 14,
  fifteen: 15,
  sixteen: 16,
  seventeen: 17,
  eighteen: 18,
  nineteen: 19,
  twenty: 20,
  thirty: 30,
  forty: 40,
  fifty: 50,
};

function capitalizeFirst(text: string): string {
  const t = text.trim();
  if (!t) return "";
  return t.charAt(0).toUpperCase() + t.slice(1);
}

function normalizeSentenceKey(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9\p{L}\p{N}]+/gu, " ").trim();
}

function pickDistinctFromPool(
  correct: string,
  pools: string[][],
  count = 3,
  seed = ""
): string[] {
  const target = correct.trim().toLowerCase();
  const seen = new Set<string>([target]);
  const out: string[] = [];
  const hash = crypto.createHash("sha256").update(seed || correct).digest();
  let cursor = 0;

  for (const pool of pools) {
    if (out.length >= count) break;
    const filtered = pool
      .map((x) => x.trim())
      .filter((x) => x.length >= 2 && !seen.has(x.toLowerCase()) && !target.includes(x.toLowerCase()) && !x.toLowerCase().includes(target));
    if (filtered.length === 0) continue;

    // Deterministic pseudo-shuffle using hash so tests stay stable & varieties shift by seed
    const rotated = [...filtered];
    for (let i = rotated.length - 1; i > 0; i--) {
      const j = hash[(cursor + i) % hash.length] % (i + 1);
      [rotated[i], rotated[j]] = [rotated[j], rotated[i]];
    }
    cursor += 3;

    for (const item of rotated) {
      if (out.length >= count) break;
      const low = item.toLowerCase();
      if (!seen.has(low)) {
        seen.add(low);
        out.push(item);
      }
    }
  }
  return out;
}

function isIndianContext(text: string): boolean {
  return /\b(india|indian|gujarat|varanasi|bjp|congress|rss|lok sabha|parliament|delhi|mumbai|modi|vadnagar|hindustan|hindu|nehru|gandhi|bengal|maharashtra|kerala|tamil)\b/i.test(
    text
  );
}

// ---------- Lightweight Wikipedia sibling entity cache ----------

interface WikiSiblingData {
  titles: string[];
  descriptions: string[];
}

const siblingCache = new Map<string, { expiresAt: number; data: WikiSiblingData }>();

async function fetchWikipediaSiblings(
  topic: string,
  language: string
): Promise<WikiSiblingData> {
  const cleanTopic = topic.trim();
  const lang = (language || "en").trim().toLowerCase().slice(0, 2) || "en";
  if (cleanTopic.length < 2) return { titles: [], descriptions: [] };

  const cacheKey = `${lang}:${cleanTopic.toLowerCase()}`;
  const cached = siblingCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.data;
  }

  const supportedLangs = new Set(["en", "es", "fr", "de", "hi", "ja"]);
  const wikiLang = supportedLangs.has(lang) ? lang : "en";
  const url = `https://${wikiLang}.wikipedia.org/w/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent(
    cleanTopic
  )}&gsrlimit=12&prop=description&format=json&origin=*`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 2200);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: { "User-Agent": "CuriosityApp/1.0 (quiz-grounding)" },
    });
    if (!res.ok) return { titles: [], descriptions: [] };
    const json = (await res.json()) as {
      query?: { pages?: Record<string, { title?: string; description?: string }> };
    };
    const pages = Object.values(json.query?.pages || {});
    const topicLow = cleanTopic.toLowerCase();
    const titles: string[] = [];
    const descriptions: string[] = [];
    for (const p of pages) {
      const t = String(p.title || "").trim();
      const d = String(p.description || "").trim();
      if (
        t &&
        t.length >= 3 &&
        t.length <= 55 &&
        !t.toLowerCase().includes("(disambiguation)") &&
        !/^list of /i.test(t) &&
        t.toLowerCase() !== topicLow
      ) {
        titles.push(t);
      }
      if (
        d &&
        d.length >= 12 &&
        d.length <= 95 &&
        !/disambiguation|wikimedia|^list of\b|\b(?:single|song|album|film|movie|video game|novel|episode|band|tv series|dungeon)\b/i.test(
          d
        )
      ) {
        descriptions.push(capitalizeFirst(d));
      }
    }
    const data = { titles, descriptions };
    siblingCache.set(cacheKey, { expiresAt: Date.now() + 1000 * 60 * 30, data });
    return data;
  } catch {
    return { titles: [], descriptions: [] };
  } finally {
    clearTimeout(timer);
  }
}

// ---------- Sentence cleaning & entity extraction ----------

function splitCleanFactSentences(text: string): string[] {
  const withoutSources = text
    .replace(/(?:Source|Fuente|Quelle|स्रोत|出典)\s*:?\s*[^\n.।。]+[.।。]?/gi, "\n")
    .replace(/https?:\/\/\S+/gi, " ");

  const lines = withoutSources
    .split(/\r?\n+/)
    .map((line) =>
      line
        // Strip any stray "Heading (Role):" prefix that might arrive from old clients
        .replace(/^[A-Z][A-Za-z0-9\s,'&/-]{2,55}\s*\((?:Concept|Overview|Context|Process|Example|Mechanism|Timeline|Uses|Nature|Summary|Origin|Evolution|Takeaway|Metrics|History|Applications|Impact|Comparison)\)\s*:\s*/i, "")
        .replace(/^(?:Summary|Overview|Key context|Verified details|Essential synthesis|Structure and key forms|Real-world applications|Why it matters|How it works|Core principles|Resumen|Aperçu|Überblick|परिचय|概要|सारांश|まとめ)\s*[:—-]\s*/i, "")
        .replace(/^[•*\-–—\d.)\s]+(?=[A-Z\p{L}])/u, "")
        .replace(/\([^)]*\)/g, (m) => (m.length > 55 ? " " : m))
        .replace(/\s+/g, " ")
        .trim()
    )
    .filter((line) => line.length >= 20);

  const seen = new Set<string>();
  const out: string[] = [];
  for (const line of lines) {
    // Discard standalone slide headings that have no verb/punctuation
    if (!/[.!?।。！？]/.test(line) && line.split(/\s+/).length <= 6) continue;
    // Protect single-letter initials and common abbreviations before splitting sentences
    const protectedLine = line
      .replace(/\b([A-Z])\.\s+/g, "$1\u0000 ")
      .replace(/\b(Dr|Mr|Mrs|Ms|St|Jr|Sr|Prof|vs|etc|e\.g|i\.e|ca)\.\s+/gi, "$1\u0000 ");
    for (const rawPart of protectedLine.split(/(?<=[.!?।。！？])\s+/)) {
      const part = rawPart.replace(/\u0000/g, ".");
      const clean = part
        .replace(
          /^(?:Structure and key forms|Real-world applications|Where it appears in nature|Why it evolved|Key context|Essential synthesis|Core principles|How it works|Definitions|Etymology|History|Characteristics|Background|Overview|Terminology|Usage|Origins)\s+/i,
          ""
        )
        .replace(/\s+/g, " ")
        .trim();
      const isCjk = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u.test(clean);
      const minLen = isCjk ? 18 : 34;
      if (clean.length < minLen || clean.length > 280) continue;
      if (
        /^(?:summary|overview|key context|verified details|essential synthesis|resumen|aperçu|überblick|परिचय|概要|सारांश|まとめ)\b/i.test(
          clean
        )
      ) {
        continue;
      }
      const key = normalizeSentenceKey(clean).slice(0, 90);
      if (key.length < 10 || seen.has(key)) continue;
      seen.add(key);
      out.push(clean);
    }
  }
  return out;
}

function detectCanonicalDisplayName(sentences: string[], topic: string): string {
  const cleanTopic = topic.trim();
  const topicWords = cleanTopic.toLowerCase().split(/\s+/).filter((w) => w.length >= 3);

  for (const s of sentences.slice(0, 3)) {
    // Pattern: "Narendra Damodardas Modi (born ...) is ..."
    const m = s.match(/^([A-Z][A-Za-z.'-]+(?:\s+[A-Z][A-Za-z.'-]+){1,3})\s*(?:\([^)]{2,45}\))?\s+(?:is|was|are|were|has|had|became|served)\b/);
    if (m) {
      const fullName = m[1].trim();
      const fullLow = fullName.toLowerCase();
      if (topicWords.length > 0 && topicWords.every((w) => fullLow.includes(w))) {
        return fullName;
      }
    }
  }
  // Title-case plain single-word lowercase topics like "modi" -> "Modi"
  if (cleanTopic === cleanTopic.toLowerCase() && /^[a-z][a-z\s-]{2,40}$/.test(cleanTopic)) {
    return cleanTopic
      .split(/\s+/)
      .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
      .join(" ");
  }
  return cleanTopic;
}

function resolveLeadingPronoun(phrase: string, displayName: string): string {
  const t = phrase.trim();
  if (/^(?:he|she)\b/i.test(t)) {
    return t.replace(/^(?:he|she)\b/i, displayName);
  }
  if (/^his\b/i.test(t)) {
    return t.replace(/^his\b/i, `${displayName}'s`);
  }
  if (/^her\b/i.test(t)) {
    return t.replace(/^her\b/i, `${displayName}'s`);
  }
  if (/^(?:it|they)\b/i.test(t)) {
    return t.replace(/^(?:it|they)\b/i, displayName);
  }
  return t;
}

function cleanClause(text: string, maxLen = 130): string {
  const cleaned = text
    .replace(/\s+/g, " ")
    .replace(/^[,;:\s—-]+|[,;:\s.;]+$/g, "")
    .trim();
  if (cleaned.length <= maxLen) return cleaned;
  const sliced = cleaned.slice(0, maxLen);
  const lastSpace = sliced.lastIndexOf(" ");
  return (lastSpace > maxLen * 0.6 ? sliced.slice(0, lastSpace) : sliced)
    .replace(/\s+(?:of|in|for|to|by|at|on|with|from|as|the|a|an|and|or)$/i, "")
    .trim();
}

function buildNearbyYears(correctYear: number, count = 3): string[] {
  const currentYear = new Date().getFullYear();
  const candidates = [-5, 4, -3, 7, -9, 11, -12, 6, -2, 2];
  const out: string[] = [];
  for (const delta of candidates) {
    const y = correctYear + delta;
    if (y >= 1000 && y <= currentYear && y !== correctYear && !out.includes(String(y))) {
      out.push(String(y));
    }
    if (out.length >= count) break;
  }
  return out;
}

function buildNearbyYearRanges(startYear: number, endYear: number, count = 3): string[] {
  const currentYear = new Date().getFullYear();
  const span = Math.max(1, endYear - startYear);
  const shifts = [-4, 3, -7, 5, -10, 8, -2, 2];
  const out: string[] = [];
  for (const delta of shifts) {
    const s = startYear + delta;
    const e = s + span;
    if (s >= 1400 && e <= currentYear && s !== startYear) {
      const label = `${s} to ${e}`;
      if (!out.includes(label)) out.push(label);
    }
    if (out.length >= count) break;
  }
  return out;
}

function buildNearbyNumbers(correctNum: number, unit = "", suffix = "", count = 3): string[] {
  const out: string[] = [];
  const deltas =
    correctNum <= 15
      ? [3, -2, 5, -4, 7, 2]
      : correctNum <= 60
      ? [6, -5, 11, -9, 15, -12]
      : correctNum <= 200
      ? [18, -14, 30, -25, 45]
      : [Math.round(correctNum * 0.2), -Math.round(correctNum * 0.15), Math.round(correctNum * 0.4), -Math.round(correctNum * 0.3)];

  for (const d of deltas) {
    const val = correctNum + d;
    if (val > 0 && val !== correctNum) {
      const formatted = `${val}${suffix}${unit ? ` ${unit}` : ""}`.trim();
      if (!out.includes(formatted)) out.push(formatted);
    }
    if (out.length >= count) break;
  }
  return out;
}

function ordinalSuffix(n: number): string {
  const mod100 = n % 100;
  if (mod100 >= 11 && mod100 <= 13) return "th";
  switch (n % 10) {
    case 1:
      return "st";
    case 2:
      return "nd";
    case 3:
      return "rd";
    default:
      return "th";
  }
}

type RawQuizDraft = {
  question: string;
  options: [string, string, string, string];
  correctAnswer: number;
  explanation: string;
  concept_reference: string;
};

type CandidateItem = {
  draft: RawQuizDraft;
  sourceSentence: string;
  priority: number;
  kind: string;
};

function getSubjectBank(subject: string): string[] {
  const key = subject.trim().toLowerCase();
  return SUBJECT_CONCEPT_BANKS[key] || SUBJECT_CONCEPT_BANKS.history;
}

function getOtherDomainConcepts(subject: string): string[] {
  const key = subject.trim().toLowerCase();
  const others: string[] = [];
  for (const [k, vals] of Object.entries(SUBJECT_CONCEPT_BANKS)) {
    if (k === key) continue;
    others.push(...vals.slice(0, 2));
  }
  return others;
}

// ---------- High-craft structured question builders ----------

function collectEnglishQuestionCandidates(params: {
  sentences: string[];
  displayName: string;
  topic: string;
  subject: string;
  relatedConcepts: string[];
  siblings: WikiSiblingData;
  attemptSeed: string;
}): CandidateItem[] {
  const { sentences, displayName, topic, subject, relatedConcepts, siblings, attemptSeed } = params;
  const fullText = sentences.join(" ");
  const indian = isIndianContext(`${topic} ${fullText}`);
  const items: CandidateItem[] = [];
  const usedKinds = new Set<string>();
  const add = (item: CandidateItem | null) => {
    if (!item) return;
    if (items.some((e) => e.draft.question.toLowerCase() === item.draft.question.toLowerCase())) {
      return;
    }
    items.push(item);
    usedKinds.add(item.kind);
  };

  const statePools = [INDIAN_STATES];
  const cityPools = indian ? [INDIAN_CITIES, WORLD_CITIES] : [WORLD_CITIES, INDIAN_CITIES];
  const orgPools = indian
    ? [INDIAN_PARTIES_AND_ORGS, GLOBAL_ORGS]
    : [GLOBAL_ORGS, INDIAN_PARTIES_AND_ORGS];

  for (const s of sentences) {
    // 1. Birth year: "(born 17 September 1950)"
    const bornMatch = s.match(/\(born\s+(?:\d{1,2}\s+)?(?:[A-Za-z]+\s+)?(1[4-9][0-9]{2}|20[0-2][0-9])\)/i);
    if (bornMatch && !usedKinds.has("birth_year")) {
      const yr = parseInt(bornMatch[1], 10);
      const distractors = buildNearbyYears(yr, 3);
      if (distractors.length === 3) {
        add({
          kind: "birth_year",
          priority: 90,
          sourceSentence: s,
          draft: {
            question: `In which year was ${displayName} born?`,
            options: [String(yr), distractors[0], distractors[1], distractors[2]],
            correctAnswer: 0,
            explanation: s,
            concept_reference: `Birth year · ${yr}`,
          },
        });
      }
    }

    // 2. Office + place + tenure range: "chief minister of Gujarat from 2001 to 2014"
    const tenureMatch = s.match(
      /(?:was|served as|acted as)\s+(?:the\s+)?([A-Za-z\s]{4,35}?)\s+of\s+([A-Z][A-Za-z\s]{2,26}?)\s+from\s+(1[4-9][0-9]{2}|20[0-2][0-9])\s+to\s+(1[4-9][0-9]{2}|20[0-2][0-9])/i
    );
    if (tenureMatch) {
      const role = tenureMatch[1].trim().toLowerCase();
      const place = tenureMatch[2].trim();
      const startY = parseInt(tenureMatch[3], 10);
      const endY = parseInt(tenureMatch[4], 10);

      if (!usedKinds.has("office_place")) {
        const placeIsIndianState = INDIAN_STATES.some((st) => st.toLowerCase() === place.toLowerCase());
        const placeDistractors = pickDistinctFromPool(
          place,
          placeIsIndianState ? statePools : [COUNTRIES, cityPools[0]],
          3,
          `${attemptSeed}|place|${place}`
        );
        if (placeDistractors.length === 3) {
          add({
            kind: "office_place",
            priority: 96,
            sourceSentence: s,
            draft: {
              question: `Which ${placeIsIndianState ? "state" : "place"} did ${displayName} serve as ${role} of?`,
              options: [place, placeDistractors[0], placeDistractors[1], placeDistractors[2]],
              correctAnswer: 0,
              explanation: s,
              concept_reference: `${capitalizeFirst(role)} · ${place}`,
            },
          });
        }
      }

      if (!usedKinds.has("tenure_range") && endY > startY) {
        const ranges = buildNearbyYearRanges(startY, endY, 3);
        if (ranges.length === 3) {
          add({
            kind: "tenure_range",
            priority: 94,
            sourceSentence: s,
            draft: {
              question: `During which years did ${displayName} serve as ${role} of ${place}?`,
              options: [`${startY} to ${endY}`, ranges[0], ranges[1], ranges[2]],
              correctAnswer: 0,
              explanation: s,
              concept_reference: `${startY}–${endY}`,
            },
          });
        }
      }
    }

    // 3. Served as <role> since <YEAR>
    const sinceMatch = s.match(
      /(?:has\s+)?served\s+as\s+(?:the\s+)?([A-Za-z\s]{4,45}?)\s+since\s+(1[4-9][0-9]{2}|20[0-2][0-9])/i
    );
    if (sinceMatch && !usedKinds.has("since_year")) {
      const role = sinceMatch[1].trim();
      const yr = parseInt(sinceMatch[2], 10);
      const distractors = buildNearbyYears(yr, 3);
      if (distractors.length === 3) {
        add({
          kind: "since_year",
          priority: 98,
          sourceSentence: s,
          draft: {
            question: `In which year did ${displayName} become ${role}?`,
            options: [String(yr), distractors[0], distractors[1], distractors[2]],
            correctAnswer: 0,
            explanation: s,
            concept_reference: `${capitalizeFirst(role)} · ${yr}`,
          },
        });
      }
    }

    // 4. Member of Parliament / constituency: "Member of Parliament (MP) for Varanasi"
    const mpMatch = s.match(
      /Member of Parliament(?:\s*\(MP\))?\s+for\s+([A-Z][A-Za-z\s-]{2,30}?)(?=[.,;\s]|$)/i
    );
    if (mpMatch && !usedKinds.has("constituency")) {
      const city = mpMatch[1].trim();
      const distractors = pickDistinctFromPool(city, cityPools, 3, `${attemptSeed}|mp|${city}`);
      if (distractors.length === 3) {
        add({
          kind: "constituency",
          priority: 97,
          sourceSentence: s,
          draft: {
            question: `Which constituency has ${displayName} represented as a Member of Parliament?`,
            options: [city, distractors[0], distractors[1], distractors[2]],
            correctAnswer: 0,
            explanation: s,
            concept_reference: `Constituency · ${city}`,
          },
        });
      }
    }

    // 5. Born and raised in <City/Place>
    const bornPlaceMatch = s.match(
      /born(?:\s+and\s+raised)?\s+in\s+([A-Z][A-Za-z'-]+(?:\s+[A-Z][A-Za-z'-]+)?)(?=[.,;\s]|$)/
    );
    if (bornPlaceMatch && !usedKinds.has("birthplace")) {
      const place = bornPlaceMatch[1].trim();
      const isCountry = COUNTRIES.some((c) => c.toLowerCase() === place.toLowerCase());
      const isState = INDIAN_STATES.some((st) => st.toLowerCase() === place.toLowerCase());
      const pools = isCountry ? [COUNTRIES] : isState ? statePools : cityPools;
      const distractors = pickDistinctFromPool(place, pools, 3, `${attemptSeed}|bp|${place}`);
      if (distractors.length === 3) {
        add({
          kind: "birthplace",
          priority: 88,
          sourceSentence: s,
          draft: {
            question: `Where was ${displayName} born${/and raised/i.test(s) ? " and raised" : ""}?`,
            options: [place, distractors[0], distractors[1], distractors[2]],
            correctAnswer: 0,
            explanation: s,
            concept_reference: `Origin · ${place}`,
          },
        });
      }
    }

    // 6. Political party / organisation membership
    const memberMatch = s.match(
      /\bmember of the\s+([A-Z][A-Za-z&\s'-]{3,42}?(?:\s*\([A-Z]{2,6}\))?)(?:\s+and|\.|,|;)/
    );
    if (memberMatch && !usedKinds.has("org_member")) {
      const org = memberMatch[1].trim();
      const isPolitical = /party|congress|republican|democrat|labour|conservative|bjp/i.test(org);
      const sLow = s.toLowerCase();
      const filteredOrgPools = (isPolitical ? orgPools : [siblings.titles, GLOBAL_ORGS, orgPools[0]]).map(
        (pool) =>
          pool.filter((candidate) => {
            const cLow = candidate.toLowerCase();
            const acronym = candidate.match(/\(([A-Za-z]{2,6})\)/)?.[1]?.toLowerCase();
            const baseName = cLow.replace(/\s*\([^)]*\)/, "").trim();
            if (baseName.length >= 4 && sLow.includes(baseName)) return false;
            if (acronym && new RegExp(`\\b${acronym}\\b`, "i").test(s)) return false;
            return true;
          })
      );
      const distractors = pickDistinctFromPool(
        org,
        filteredOrgPools,
        3,
        `${attemptSeed}|org|${org}`
      );
      if (distractors.length === 3) {
        add({
          kind: "org_member",
          priority: 95,
          sourceSentence: s,
          draft: {
            question: `Which ${isPolitical ? "political party" : "organization"} is ${displayName} a member of?`,
            options: [org, distractors[0], distractors[1], distractors[2]],
            correctAnswer: 0,
            explanation: s,
            concept_reference: org.slice(0, 50),
          },
        });
      }
    }

    // 7. Age milestone: "at the age of eight" / "at age 24"
    const ageMatch = s.match(
      /(?:introduced to|joined|became|started|began|won|died)[^.]{0,45}?\bat\s+(?:the\s+)?age\s+(?:of\s+)?([a-z]+|\d{1,3})\b/i
    );
    if (ageMatch && !usedKinds.has("age_milestone")) {
      const rawAge = ageMatch[1].toLowerCase();
      const ageNum = /^\d+$/.test(rawAge) ? parseInt(rawAge, 10) : NUMBER_WORDS[rawAge];
      if (ageNum && ageNum >= 3 && ageNum <= 105) {
        const distractors = buildNearbyNumbers(ageNum, "years old", "", 3);
        const clauseLead = resolveLeadingPronoun(
          s.replace(/,.*$/, "").replace(/\s+at\s+(?:the\s+)?age\s+(?:of\s+)?(?:[a-z]+|\d{1,3})\b.*$/i, ""),
          displayName
        );
        if (distractors.length === 3 && clauseLead.length >= 12) {
          add({
            kind: "age_milestone",
            priority: 89,
            sourceSentence: s,
            draft: {
              question: `At what age was the milestone reached: ${cleanClause(clauseLead, 110)}?`,
              options: [`${ageNum} years old`, distractors[0], distractors[1], distractors[2]],
              correctAnswer: 0,
              explanation: s,
              concept_reference: `Age ${ageNum}`,
            },
          });
        }
      }
    }

    // 8. Passive milestone year: "X was founded/established/discovered/built/invented/published in YYYY"
    const passiveYearMatch = s.match(
      /^([A-Z][A-Za-z0-9\s,'-]{2,60}?)\s+(?:was|were)\s+(founded|established|discovered|built|invented|published|created|formed|completed|launched|signed|adopted|enacted|opened|developed)\b[^.]{0,55}?\bin\s+(1[4-9][0-9]{2}|20[0-2][0-9])\b/i
    );
    if (passiveYearMatch && !usedKinds.has("milestone_year")) {
      const subj = resolveLeadingPronoun(passiveYearMatch[1].trim(), displayName);
      const verb = passiveYearMatch[2].toLowerCase();
      const yr = parseInt(passiveYearMatch[3], 10);
      const distractors = buildNearbyYears(yr, 3);
      if (distractors.length === 3) {
        add({
          kind: "milestone_year",
          priority: 92,
          sourceSentence: s,
          draft: {
            question: `In which year was ${subj} ${verb}?`,
            options: [String(yr), distractors[0], distractors[1], distractors[2]],
            correctAnswer: 0,
            explanation: s,
            concept_reference: `${capitalizeFirst(verb)} · ${yr}`,
          },
        });
      }
    }

    // 9. Creator / discoverer / founder: "X was discovered/invented/created/founded/written by <Person>"
    const byMatch = s.match(
      /^([A-Z][A-Za-z0-9\s,'-]{2,55}?)\s+(?:was|were)\s+(discovered|invented|created|founded|written|composed|developed|designed|proposed|coined|directed)\s+by\s+([A-Z][A-Za-z.'-]+(?:\s+[A-Z][A-Za-z.'-]+){1,3})(?=[.,;\s]|$)/
    );
    if (byMatch && !usedKinds.has("creator")) {
      const obj = resolveLeadingPronoun(byMatch[1].trim(), displayName);
      const verb = byMatch[2].toLowerCase();
      const person = byMatch[3].trim();
      const personDistractors = pickDistinctFromPool(
        person,
        [siblings.titles.filter((t) => /^[A-Z][a-z]+\s+[A-Z][a-z]+$/.test(t)), [
          "Isaac Newton",
          "Charles Darwin",
          "Marie Curie",
          "Albert Einstein",
          "Alan Turing",
          "Ada Lovelace",
          "Galileo Galilei",
          "Johannes Gutenberg",
          "Nikola Tesla",
          "Louis Pasteur",
        ]],
        3,
        `${attemptSeed}|by|${person}`
      );
      if (personDistractors.length === 3) {
        add({
          kind: "creator",
          priority: 93,
          sourceSentence: s,
          draft: {
            question: `Who ${verb} ${obj}?`,
            options: [person, personDistractors[0], personDistractors[1], personDistractors[2]],
            correctAnswer: 0,
            explanation: s,
            concept_reference: person,
          },
        });
      }
    }

    // 10. Event year fallback (clean "In YYYY, <subject> <verb>...")
    const leadYearMatch = s.match(
      /\bin\s+(1[4-9][0-9]{2}|20[0-2][0-9])\b/i
    );
    if (
      leadYearMatch &&
      !usedKinds.has("event_year") &&
      !/\bfrom\s+\d{4}\s+to\s+\d{4}\b/i.test(s) &&
      !/\(born\b/i.test(s)
    ) {
      const yr = parseInt(leadYearMatch[1], 10);
      const distractors = buildNearbyYears(yr, 3);
      // Extract clean short event around the verb
      const becomingMatch = s.match(/becoming\s+(?:a\s+)?([^,.]{10,65}?)\s+(?:for|in)\b/i);
      const verbAction = becomingMatch
        ? `${displayName} became a ${becomingMatch[1].trim()}`
        : cleanClause(
            resolveLeadingPronoun(
              s
                .replace(new RegExp(`^In\\s+${yr}\\s*,?\\s*`, "i"), "")
                .replace(new RegExp(`\\s*,?\\s*in\\s+${yr}\\b`, "i"), "")
                .replace(/[.!?]+$/, ""),
              displayName
            ),
            105
          );
      if (distractors.length === 3 && verbAction.length >= 22) {
        const startsWithWasPassive =
          /\b(?:was|were)\s+(?:\w+(?:ed|en)|found|made|built|born|created|written|set|held)\b/i.test(
            verbAction
          );
        const endsWithInitialOrCut =
          /\s[A-Z]\.?$/.test(verbAction) ||
          verbAction.length >= 96 ||
          /\b(?:and|or|to|of|that|which|the|a|an|in|by|for|with)$/i.test(verbAction);
        if (!endsWithInitialOrCut) {
          const formattedQ = startsWithWasPassive
            ? `In which year did this happen: ${verbAction}?`
            : `In which year did ${verbAction.startsWith(displayName) ? verbAction : verbAction.replace(/^The\s+/i, "the ")}?`;
          add({
            kind: "event_year",
            priority: 80,
            sourceSentence: s,
            draft: {
              question: cleanClause(formattedQ, 220) + (formattedQ.endsWith("?") ? "" : "?"),
              options: [String(yr), distractors[0], distractors[1], distractors[2]],
              correctAnswer: 0,
              explanation: s,
              concept_reference: `Year · ${yr}`,
            },
          });
        }
      }
    }

    // 11. Quantitative percent / metric: "X is/accounts for 42% of ..."
    const pctMatch = s.match(/\b(\d{1,2}(?:\.\d+)?)\s*(%|percent)\b/i);
    if (pctMatch && !usedKinds.has("percent")) {
      const val = parseFloat(pctMatch[1]);
      if (val >= 2 && val <= 98) {
        const isInt = Number.isInteger(val);
        const distractors = buildNearbyNumbers(isInt ? val : Math.round(val), "", "%", 3);
        const stem = resolveLeadingPronoun(
          s
            .replace(pctMatch[0], "what percentage")
            .replace(/[.!?]+$/, ""),
          displayName
        );
        if (distractors.length === 3 && stem.length >= 18 && stem.length <= 155) {
          add({
            kind: "percent",
            priority: 86,
            sourceSentence: s,
            draft: {
              question: `${capitalizeFirst(stem)}?`,
              options: [`${val}%`, distractors[0], distractors[1], distractors[2]],
              correctAnswer: 0,
              explanation: s,
              concept_reference: `${val}%`,
            },
          });
        }
      }
    }

    // 12. Ordinal rank: "14th prime minister", "2nd largest"
    const ordMatch = s.match(/\b(\d{1,2})(st|nd|rd|th)\s+([A-Za-z\s]{4,35}?)(?=[.,;\s]|of\b|in\b|$)/i);
    if (ordMatch && !usedKinds.has("ordinal")) {
      const n = parseInt(ordMatch[1], 10);
      const role = ordMatch[3].trim();
      if (n >= 1 && n <= 60 && !/century|decade|year|day|month/i.test(role)) {
        const opts: string[] = [];
        for (const delta of [1, -1, 2, -2, 3]) {
          const v = n + delta;
          if (v >= 1 && v !== n) opts.push(`${v}${ordinalSuffix(v)}`);
          if (opts.length >= 3) break;
        }
        if (opts.length === 3) {
          add({
            kind: "ordinal",
            priority: 85,
            sourceSentence: s,
            draft: {
              question: `Which number ${role} is referenced regarding ${displayName}?`,
              options: [`${n}${ordMatch[2].toLowerCase()}`, opts[0], opts[1], opts[2]],
              correctAnswer: 0,
              explanation: s,
              concept_reference: `${n}${ordMatch[2]} ${role}`,
            },
          });
        }
      }
    }

    // 13. Causal "When <condition>, <result>"
    const whenMatch = s.match(/^When\s+([^,]{12,85}),\s+([^.!?]{16,120})[.!?]?$/i);
    if (whenMatch && !usedKinds.has("when_cause")) {
      const trigger = whenMatch[1].trim();
      const result = capitalizeFirst(cleanClause(whenMatch[2], 105));
      const subjectLow = subject.toLowerCase();
      const pool =
        subjectLow.includes("physics") || subjectLow.includes("astronomy")
          ? PHYSICS_OUTCOME_DISTRACTORS
          : subjectLow.includes("biology")
          ? BIOLOGY_OUTCOME_DISTRACTORS
          : GENERAL_SCIENCE_DISTRACTORS;
      const distractors = pickDistinctFromPool(result, [pool, siblings.descriptions], 3, `${attemptSeed}|when|${trigger}`);
      if (distractors.length === 3) {
        add({
          kind: "when_cause",
          priority: 91,
          sourceSentence: s,
          draft: {
            question: `What happens when ${trigger}?`,
            options: [result, distractors[0], distractors[1], distractors[2]],
            correctAnswer: 0,
            explanation: s,
            concept_reference: topic.slice(0, 50),
          },
        });
      }
    }

    // 14. Escape / prevent / exceed science mechanism: "Inside X, <subj> exceeds <val>, preventing <effect>"
    const insidePreventMatch = s.match(
      /^Inside\s+(?:the\s+)?([^,]{4,40}),\s+([^,]{10,75}),\s+preventing\s+([^.!?]{8,70})[.!?]?$/i
    );
    if (insidePreventMatch && !usedKinds.has("mechanism")) {
      const boundary = insidePreventMatch[1].trim();
      const condition = capitalizeFirst(cleanClause(insidePreventMatch[2], 95));
      const distractors = pickDistinctFromPool(
        condition,
        [PHYSICS_OUTCOME_DISTRACTORS, GENERAL_SCIENCE_DISTRACTORS],
        3,
        `${attemptSeed}|mech|${boundary}`
      );
      if (distractors.length === 3) {
        add({
          kind: "mechanism",
          priority: 92,
          sourceSentence: s,
          draft: {
            question: `What happens inside the ${boundary}?`,
            options: [condition, distractors[0], distractors[1], distractors[2]],
            correctAnswer: 0,
            explanation: s,
            concept_reference: capitalizeFirst(boundary),
          },
        });
      }
    }

    // 15. Never / nothing receives: "preventing any X from returning" / "never receive X"
    if (/preventing any .* from returning|never receive signals/i.test(s) && !usedKinds.has("implication")) {
      const correctOpt = "No photon or signal can return to outside observers";
      const distractors = pickDistinctFromPool(
        correctOpt,
        [GENERAL_SCIENCE_DISTRACTORS, PHYSICS_OUTCOME_DISTRACTORS],
        3,
        `${attemptSeed}|imp|${topic}`
      );
      if (distractors.length === 3) {
        add({
          kind: "implication",
          priority: 87,
          sourceSentence: s,
          draft: {
            question: `What can escape back out to distant observers from inside ${topic}?`,
            options: [correctOpt, distractors[0], distractors[1], distractors[2]],
            correctAnswer: 0,
            explanation: s,
            concept_reference: topic.slice(0, 50),
          },
        });
      }
    }

    // 16. Clean definition: "<X> is a/an/the <short crisp phrase (3-12 words)>"
    const defMatch = s.match(
      /^([A-Z][A-Za-z0-9\s'-]{2,42}?)\s+(?:is|refers to)\s+(?:an?\s+|the\s+)?([^.,;!?]{14,75})[.,;!?]/
    );
    if (defMatch && !usedKinds.has("definition")) {
      const term = defMatch[1].trim();
      const desc = capitalizeFirst(cleanClause(defMatch[2], 80));
      const wordCount = desc.split(/\s+/).length;
      if (
        wordCount >= 3 &&
        wordCount <= 13 &&
        !/^(he|she|it|they|this|that|there|here)$/i.test(term) &&
        !/\b(he|she|it|they)$/i.test(term) &&
        !/\b(born|served|member of)\b/i.test(desc)
      ) {
        const keyStop = new Set([
          "the", "and", "for", "with", "that", "from", "into", "used", "term",
          "such", "this", "more", "most", "very", "its", "are", "was", "were",
        ]);
        const answerTokens = new Set(
          `${term} ${desc}`
            .toLowerCase()
            .split(/[^a-z]+/)
            .filter((w) => w.length >= 4 && !keyStop.has(w))
        );
        const distinctSiblingDescs = siblings.descriptions.filter((d) => {
          const dTokens = d
            .toLowerCase()
            .split(/[^a-z]+/)
            .filter((w) => w.length >= 4 && !keyStop.has(w));
          const overlap = dTokens.filter((w) => answerTokens.has(w)).length;
          return overlap <= 1 && d.split(/\s+/).length >= 3;
        });
        const distractors = pickDistinctFromPool(
          desc,
          [distinctSiblingDescs, getSubjectBank(subject), getOtherDomainConcepts(subject)],
          3,
          `${attemptSeed}|def|${term}`
        );
        if (distractors.length === 3) {
          add({
            kind: "definition",
            priority: 84,
            sourceSentence: s,
            draft: {
              question: `What best describes ${term}?`,
              options: [desc, distractors[0], distractors[1], distractors[2]],
              correctAnswer: 0,
              explanation: s,
              concept_reference: term.slice(0, 50),
            },
          });
        }
      }
    }
  }

  // 17. Related concept connection (great for Discover & Knowledge when relatedConcepts provided)
  if (relatedConcepts.length > 0 && !usedKinds.has("related_concept")) {
    const correctConcept = relatedConcepts[0].trim();
    const otherConcepts = pickDistinctFromPool(
      correctConcept,
      [getOtherDomainConcepts(subject)],
      3,
      `${attemptSeed}|rel|${topic}`
    );
    if (correctConcept.length >= 3 && otherConcepts.length === 3) {
      add({
        kind: "related_concept",
        priority: 72,
        sourceSentence: sentences[0] || `${correctConcept} connects closely to ${topic}.`,
        draft: {
          question: `Which concept connects most closely to ${displayName}?`,
          options: [correctConcept, otherConcepts[0], otherConcepts[1], otherConcepts[2]],
          correctAnswer: 0,
          explanation: `${correctConcept} is directly connected to ${displayName} within ${subject}.`,
          concept_reference: correctConcept.slice(0, 50),
        },
      });
    }
  }

  // 18. Sibling topic association (for topics like "Fashion", "Bioluminescence", etc. when < 4 specific facts hit)
  if (items.length < 4 && siblings.titles.length >= 3 && !usedKinds.has("sibling_topic")) {
    const relevant = siblings.titles.find((t) => t.toLowerCase() !== topic.toLowerCase());
    if (relevant) {
      const unrelated = pickDistinctFromPool(
        relevant,
        [getOtherDomainConcepts(subject)],
        3,
        `${attemptSeed}|sib|${topic}`
      );
      if (unrelated.length === 3) {
        add({
          kind: "sibling_topic",
          priority: 45,
          sourceSentence: sentences[0] || `${relevant} is closely linked to ${displayName}.`,
          draft: {
            question: `Which of these topics is most closely related to ${displayName}?`,
            options: [relevant, unrelated[0], unrelated[1], unrelated[2]],
            correctAnswer: 0,
            explanation: `${relevant} belongs to the same subject area as ${displayName}.`,
            concept_reference: relevant.slice(0, 50),
          },
        });
      }
    }
  }

  // Deduplicate by priority and ensure distinct source sentences where possible
  const sorted = items.sort((a, b) => b.priority - a.priority);
  const picked: CandidateItem[] = [];
  const usedKindsPicked = new Set<string>();
  const usedSentences = new Set<string>();

  for (const cand of sorted) {
    if (picked.length >= 4) break;
    if (usedKindsPicked.has(cand.kind)) continue;
    // Allow reusing same sentence only for different high-signal entity angles (e.g., Gujarat + 2001-2014)
    if (usedSentences.has(cand.sourceSentence) && cand.priority < 93) continue;
    picked.push(cand);
    usedKindsPicked.add(cand.kind);
    usedSentences.add(cand.sourceSentence);
  }

  return picked;
}

// ---------- Concrete factual mutation (ONLY realistic fact swaps, zero meta-filler!) ----------

function buildConcreteFactualSwap(sentence: string, variantIndex: number, _allSentences: string[]): string {
  // 1. Shift a year concretely
  const yearMatch = sentence.match(/\b(1[4-9][0-9]{2}|20[0-2][0-9])\b/);
  if (yearMatch) {
    const y = parseInt(yearMatch[1], 10);
    const deltas = [-6, 5, -11, 9, -3, 7];
    const shifted = y + deltas[variantIndex % deltas.length];
    if (shifted >= 1000 && shifted <= new Date().getFullYear()) {
      return sentence.replace(yearMatch[1], String(shifted));
    }
  }

  // 2. Swap a real number concretely
  const numMatch = sentence.match(/\b([2-9]|[1-9][0-9])\b/);
  if (numMatch) {
    const n = parseInt(numMatch[1], 10);
    const deltas = [5, -2, 12, 8, -4, 15];
    const next = Math.max(1, n + deltas[variantIndex % deltas.length]);
    if (next !== n) {
      return sentence.replace(numMatch[1], String(next));
    }
  }

  // 3. Swap an Indian state / city / country concretely (avoiding any name already in the sentence)
  const sentLow = sentence.toLowerCase();
  for (const pool of [INDIAN_STATES, INDIAN_CITIES, COUNTRIES, WORLD_CITIES]) {
    for (const term of pool) {
      const re = new RegExp(`\\b${term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`);
      if (re.test(sentence)) {
        const replacements = pool.filter(
          (x) => x !== term && !sentLow.includes(x.toLowerCase())
        );
        const pick = replacements[(variantIndex * 3 + term.length) % replacements.length];
        if (pick) return sentence.replace(re, pick);
      }
    }
  }

  // 4. Natural factual swaps (same sentence, grammatical, zero awkward filler)
  const swapGroups: Array<Array<[RegExp, string]>> = [
    [
      [/\bmore than\b/i, "less than"],
      [/\bgreater than\b/i, "smaller than"],
      [/\bincreases?\b/i, "decreases"],
      [/\bdecreases?\b/i, "increases"],
      [/\bexceeds?\b/i, "falls below"],
      [/\bprevents?\b/i, "allows"],
      [/\bcauses?\b/i, "prevents"],
      [/\bfirst\b/i, "second"],
      [/\blargest\b/i, "smallest"],
      [/\bhighest\b/i, "lowest"],
      [/\bstrong(?:er|est)?\b/i, "weaker"],
      [/\bbefore\b/i, "after"],
      [/\bafter\b/i, "before"],
      [/\bnorth(?:ern|eastern|western)?\b/i, "southern"],
      [/\bsouth(?:ern|eastern|western)?\b/i, "northern"],
      [/\beast(?:ern)?\b/i, "western"],
      [/\bwest(?:ern)?\b/i, "eastern"],
      [/\binfinite\b/i, "finite and flat"],
      [/\bnever\b/i, "always"],
      [/\balways\b/i, "rarely"],
      [/\bcan\b/i, "cannot"],
      [/\bcalled\b/i, "replaced by"],
    ],
    [
      [/\bfirst\b/i, "third"],
      [/\bmore\b/i, "fewer"],
      [/\bprimary\b/i, "secondary"],
      [/\bmajor\b/i, "minor"],
      [/\bmost\b/i, "very few"],
      [/\blong(?:er|est)?\b/i, "shorter"],
      [/\bfast(?:er|est)?\b/i, "slower"],
      [/\binside\b/i, "outside"],
      [/\bwithin\b/i, "beyond"],
      [/\babove\b/i, "below"],
      [/\bbelow\b/i, "above"],
      [/\binfinite\b/i, "zero"],
      [/\bmassive\b/i, "low-mass"],
      [/\bsmall\b/i, "massive"],
      [/\bany\b/i, "no"],
      [/\bevery\b/i, "only the smallest"],
    ],
    [
      [/\ball\b/i, "almost none of the"],
      [/\bmany\b/i, "almost no"],
      [/\boften\b/i, "seldom"],
      [/\busually\b/i, "rarely"],
      [/\bdirectly\b/i, "only indirectly"],
      [/\bwidely\b/i, "barely"],
      [/\bsince\b/i, "until"],
      [/\buntil\b/i, "since"],
      [/\bhigh\b/i, "low"],
      [/\blow\b/i, "high"],
      [/\bdeep\b/i, "shallow"],
      [/\bearly\b/i, "late"],
      [/\blate\b/i, "early"],
      [/\bfour\b/i, "two"],
      [/\bthree\b/i, "five"],
      [/\btwo\b/i, "four"],
      [/\bseveral\b/i, "a single"],
    ],
  ];

  // Try starting from variantIndex group, falling through others only if needed to get distinct swaps
  for (let offset = 0; offset < swapGroups.length; offset++) {
    const group = swapGroups[(variantIndex + offset) % swapGroups.length];
    let matchCount = 0;
    for (const [re, replacement] of group) {
      if (re.test(sentence)) {
        if (offset === 0 || matchCount >= variantIndex % 2) {
          const altered = sentence.replace(re, replacement);
          if (altered.toLowerCase() !== sentence.toLowerCase()) {
            return altered;
          }
        }
        matchCount += 1;
      }
    }
  }

  // Keep options strictly tied to the same statement (avoid mixing unrelated sentences)
  void _allSentences;
  return "";
}

function buildMultilingualYearOrNumericQuestion(
  sentences: string[],
  topic: string,
  language: string
): CandidateItem | null {
  const yearRe = /\b(1[4-9][0-9]{2}|20[0-2][0-9])\b/;
  const candidate = sentences.find((s) => yearRe.test(s) && s.length >= 24 && s.length <= 210);
  if (!candidate) return null;
  const m = candidate.match(yearRe);
  if (!m) return null;
  const yr = parseInt(m[1], 10);
  const distractors = buildNearbyYears(yr, 3);
  if (distractors.length < 3) return null;

  const event = candidate
    .replace(m[0], "")
    .replace(/\(\s*\)/g, "")
    .replace(/\s+/g, " ")
    .replace(/[.,;।。！？]+$/, "")
    .trim();
  const safeEvent = cleanClause(event, 120);
  const code = language.trim().toLowerCase().slice(0, 2);
  let q = `In which year did this occur regarding ${topic}: ${safeEvent}?`;
  if (code === "es") q = `En relación con "${topic}", ¿en qué año ocurrió esto: ${safeEvent}?`;
  else if (code === "fr") q = `À propos de « ${topic} », en quelle année cela a-t-il eu lieu : ${safeEvent} ?`;
  else if (code === "de") q = `In welchem Jahr geschah Folgendes zu „${topic}“: ${safeEvent}?`;
  else if (code === "hi") q = `"${topic}" के संदर्भ में यह घटना किस वर्ष हुई थी: ${safeEvent}?`;
  else if (code === "ja") q = `「${topic}」に関して、次の出来事が起きたのは何年ですか？ ${safeEvent}`;

  return {
    kind: "ml_year",
    priority: 90,
    sourceSentence: candidate,
    draft: {
      question: cleanClause(q, 260),
      options: [String(yr), distractors[0], distractors[1], distractors[2]],
      correctAnswer: 0,
      explanation: candidate,
      concept_reference: String(yr),
    },
  };
}

function buildFactSwapQuestion(
  sentence: string,
  allSentences: string[],
  displayName: string,
  language: string,
  idx: number
): RawQuizDraft | null {
  const cleanCorrect = cleanClause(sentence, 165);
  if (cleanCorrect.length < 22) return null;

  const distractors: string[] = [];
  for (let v = 0; v < 6 && distractors.length < 3; v++) {
    const mutated = cleanClause(buildConcreteFactualSwap(cleanCorrect, v, allSentences), 165);
    if (
      mutated.length >= 18 &&
      mutated.toLowerCase() !== cleanCorrect.toLowerCase() &&
      !distractors.some((d) => d.toLowerCase() === mutated.toLowerCase())
    ) {
      distractors.push(mutated);
    }
  }
  if (distractors.length < 3) return null;

  const code = language.trim().toLowerCase().slice(0, 2);
  const promptsByLang: Record<string, string[]> = {
    en: [
      `Which of these facts about ${displayName} is accurate?`,
      `Which detail about ${displayName} is true?`,
      `Which statement accurately describes ${displayName}?`,
      `Which fact regarding ${displayName} is correct?`,
    ],
    es: [
      `¿Cuál de estos datos sobre ${displayName} es correcto?`,
      `¿Qué afirmación describe con precisión a ${displayName}?`,
      `¿Cuál de estos detalles sobre ${displayName} es verdadero?`,
      `¿Qué hecho sobre ${displayName} es exacto?`,
    ],
    fr: [
      `Lequel de ces faits sur ${displayName} est exact ?`,
      `Quelle affirmation décrit fidèlement ${displayName} ?`,
      `Quel détail concernant ${displayName} est vrai ?`,
      `Quelle information sur ${displayName} est correcte ?`,
    ],
    de: [
      `Welcher dieser Fakten über ${displayName} ist richtig?`,
      `Welche Aussage beschreibt ${displayName} zutreffend?`,
      `Welches Detail zu ${displayName} stimmt?`,
      `Welche Angabe über ${displayName} ist korrekt?`,
    ],
    hi: [
      `${displayName} के बारे में इनमें से कौन सा तथ्य सही है?`,
      `${displayName} से जुड़ा कौन सा विवरण सटीक है?`,
      `${displayName} के संबंध में कौन सा कथन सत्य है?`,
      `${displayName} के बारे में सही जानकारी चुनें:`,
    ],
    ja: [
      `「${displayName}」について正しい事実はどれですか？`,
      `「${displayName}」を正確に表している記述はどれですか？`,
      `「${displayName}」に関する正確な内容はどれですか？`,
      `「${displayName}」について当てはまるのはどれですか？`,
    ],
  };
  const prompts = promptsByLang[code] || promptsByLang.en;

  return {
    question: prompts[idx % prompts.length],
    options: [cleanCorrect, distractors[0], distractors[1], distractors[2]],
    correctAnswer: 0,
    explanation: sentence,
    concept_reference: displayName.slice(0, 60),
  };
}

function buildContentDerivedFallbackQuiz(params: {
  quizId: string;
  contentId: string;
  topic: string;
  subject: string;
  contentText: string;
  relatedConcepts?: string[];
  difficulty: "beginner" | "intermediate" | "advanced";
  language?: string;
  attemptSeed?: string;
  siblings: WikiSiblingData;
}): QuizPayload {
  const {
    quizId,
    contentId,
    topic,
    subject,
    contentText,
    relatedConcepts = [],
    difficulty,
    language = "en",
    attemptSeed = "1",
    siblings,
  } = params;

  const isEnglish = (language || "en").trim().toLowerCase().startsWith("en");
  const cleanSentences = splitCleanFactSentences(contentText);
  const displayName = isEnglish
    ? detectCanonicalDisplayName(cleanSentences, topic)
    : topic.trim();

  const rawQuestions: RawQuizDraft[] = [];
  const usedSentences = new Set<string>();

  if (isEnglish) {
    const picked = collectEnglishQuestionCandidates({
      sentences: cleanSentences,
      displayName,
      topic,
      subject,
      relatedConcepts,
      siblings,
      attemptSeed,
    });
    for (const item of picked) {
      rawQuestions.push(item.draft);
      usedSentences.add(item.sourceSentence);
    }
  } else {
    const yearQ = buildMultilingualYearOrNumericQuestion(cleanSentences, displayName, language);
    if (yearQ) {
      rawQuestions.push(yearQ.draft);
      usedSentences.add(yearQ.sourceSentence);
    }
  }

  // Fill any remaining slots (up to 4) with clean concrete-fact-swap questions — zero meta-filler
  let swapIdx = 0;
  for (const s of cleanSentences) {
    if (rawQuestions.length >= 4) break;
    if (usedSentences.has(s)) continue;
    const swapped = buildFactSwapQuestion(s, cleanSentences, displayName, language, swapIdx);
    if (swapped) {
      rawQuestions.push(swapped);
      usedSentences.add(s);
      swapIdx += 1;
    }
  }

  // Final guarantee: 4 real domain-specific questions with DISTINCT prompts
  const usedPrompts = new Set(rawQuestions.map((q) => q.question.toLowerCase()));
  const usedCorrect = new Set(rawQuestions.map((q) => q.options[q.correctAnswer].toLowerCase()));

  if (rawQuestions.length < 4 && relatedConcepts.length > 0) {
    const pool = getOtherDomainConcepts(subject);
    const rcPrompts = [
      `Which topic connects closely to ${displayName}?`,
      `Which idea is directly linked to understanding ${displayName}?`,
      `Which concept pairs naturally with ${displayName}?`,
    ];
    let rIdx = 0;
    for (const rc of relatedConcepts) {
      if (rawQuestions.length >= 4) break;
      if (usedCorrect.has(rc.toLowerCase())) continue;
      const dist = pickDistinctFromPool(rc, [pool], 3, `${attemptSeed}|rcfill|${rc}`);
      const qText = rcPrompts[rIdx % rcPrompts.length];
      rIdx += 1;
      if (dist.length === 3 && !usedPrompts.has(qText.toLowerCase())) {
        usedPrompts.add(qText.toLowerCase());
        usedCorrect.add(rc.toLowerCase());
        rawQuestions.push({
          question: qText,
          options: [rc, dist[0], dist[1], dist[2]],
          correctAnswer: 0,
          explanation: `${rc} is closely related to ${displayName}.`,
          concept_reference: rc.slice(0, 50),
        });
      }
    }
  }

  if (rawQuestions.length < 4) {
    const domainPool = getSubjectBank(subject);
    const otherPool = getOtherDomainConcepts(subject);
    const siblingOptions = siblings.titles.filter(
      (t) => t.toLowerCase() !== topic.toLowerCase()
    );
    const candidateFacts = [...siblingOptions, ...domainPool];
    const domPrompts = [
      `Which concept belongs to the same field as ${displayName}?`,
      `Which of these topics is most closely related to ${displayName}'s subject area (${subject})?`,
      `Which term would you most likely study alongside ${displayName}?`,
      `In ${subject}, which concept sits alongside ${displayName}?`,
    ];
    let dIdx = 0;
    for (const item of candidateFacts) {
      if (rawQuestions.length >= 4) break;
      if (usedCorrect.has(item.toLowerCase())) continue;
      const qText = domPrompts[dIdx % domPrompts.length];
      dIdx += 1;
      if (usedPrompts.has(qText.toLowerCase())) continue;
      const dist = pickDistinctFromPool(item, [otherPool], 3, `${attemptSeed}|dom|${item}`);
      if (dist.length === 3) {
        usedPrompts.add(qText.toLowerCase());
        usedCorrect.add(item.toLowerCase());
        rawQuestions.push({
          question: qText,
          options: [item, dist[0], dist[1], dist[2]],
          correctAnswer: 0,
          explanation: `${item} is connected to ${displayName} within ${subject}.`,
          concept_reference: item.slice(0, 50),
        });
      }
    }
  }

  const validated = validateAndNormalizeQuizQuestions(
    rawQuestions,
    displayName.slice(0, 75),
    `${quizId}|${attemptSeed}`
  );

  return QuizPayloadSchema.parse({
    quiz_id: quizId,
    content_id: contentId,
    topic,
    subject,
    difficulty,
    questions: validated.slice(0, 4),
    takeaway: (cleanSentences[0] || `${displayName} covers key concepts within ${subject}.`).slice(
      0,
      240
    ),
    generation_model: "curiosity-fact-grounded-quiz",
    created_at: new Date().toISOString(),
  });
}

export async function generateQuizForDiscoverTopic(params: {
  contentId: string;
  topic: string;
  subject: string;
  contentText: string;
  relatedConcepts?: string[];
  difficulty: "beginner" | "intermediate" | "advanced";
  language: string;
  questionCount?: number;
  previousQuestions?: string[];
  attemptSeed?: string;
}): Promise<QuizPayload> {
  const {
    contentId,
    topic,
    subject,
    contentText,
    relatedConcepts = [],
    difficulty,
    language,
    previousQuestions = [],
    attemptSeed = crypto.randomBytes(4).toString("hex"),
  } = params;

  const targetCount = 4;
  const quizId = `quiz_${crypto.randomBytes(7).toString("hex")}`;
  const cleanContent = contentText.trim().slice(0, 6000);

  const systemPrompt = [
    "You are an expert quiz writer for Curiosity, a crisp adult knowledge app.",
    'Return valid JSON ONLY matching: {"topic": string, "takeaway": string, "questions": [{"question": string, "options": [string, string, string, string], "correctAnswer": 0|1|2|3, "explanation": string, "concept_reference": string}]}.',
    "Rules:",
    `- Generate EXACTLY ${targetCount} engaging, specific, trivia-quality multiple-choice questions strictly grounded in the topic content.`,
    "- NEVER write fill-in-the-blank questions (no underscores like ____).",
    "- NEVER write lazy meta-questions like 'Which statement matches what was explained in the flash cards?' or meta-options like 'None of the evidence supports this'.",
    "- Ask direct, natural questions starting with What, Why, How, Which, When, Where, or Who.",
    "- Keep ALL 4 options short, parallel in grammar/length, genuinely plausible, and specific to the topic.",
    "- Write ALL questions, options, explanations, and takeaway strictly in the requested language.",
    "- Write a crisp 1-sentence explanation for why the correct answer is right.",
  ].join("\n");

  const userPrompt = [
    `Topic: "${topic}"`,
    `Subject: ${subject}`,
    `Complexity level: ${difficulty}`,
    `Language: ${language}`,
    relatedConcepts.length > 0 ? `Connected ideas: ${relatedConcepts.join(", ")}` : "",
    `Reading content the user just finished:\n"""\n${cleanContent}\n"""`,
    previousQuestions.length > 0
      ? `Avoid repeating:\n- ${previousQuestions.slice(0, 8).join("\n- ")}`
      : "",
    `Variety seed: ${attemptSeed}`,
  ]
    .filter(Boolean)
    .join("\n\n");

  const groqResult = await callGroqJson(systemPrompt, userPrompt, 2800);

  if (groqResult) {
    const validatedQuestions = validateAndNormalizeQuizQuestions(
      groqResult.json.questions,
      topic.slice(0, 75),
      `${quizId}|${attemptSeed}`
    );
    if (validatedQuestions.length === 4) {
      const takeaway =
        typeof groqResult.json.takeaway === "string" && groqResult.json.takeaway.trim().length >= 10
          ? groqResult.json.takeaway.trim().slice(0, 260)
          : validatedQuestions[0].explanation.slice(0, 240);

      const payload = QuizPayloadSchema.parse({
        quiz_id: quizId,
        content_id: contentId,
        topic: String(groqResult.json.topic || topic).trim().slice(0, 180) || topic,
        subject,
        difficulty,
        questions: validatedQuestions,
        takeaway,
        generation_model: groqResult.model,
        created_at: new Date().toISOString(),
      });
      getStore().quizCatalog.set(payload.quiz_id, payload);
      return payload;
    }
  }

  const siblings = await fetchWikipediaSiblings(topic, language);
  const fallback = buildContentDerivedFallbackQuiz({
    quizId,
    contentId,
    topic,
    subject,
    contentText: cleanContent,
    relatedConcepts,
    difficulty,
    language,
    attemptSeed,
    siblings,
  });
  getStore().quizCatalog.set(fallback.quiz_id, fallback);
  return fallback;
}

export function buildCardQuizInput(card: DiscoverCard) {
  return {
    content_id: card.content_id,
    topic: card.concept,
    subject: card.subject,
    content_text: extractTextFromBlocks(card.blocks) || card.summary_blurb,
    related_concepts: card.related_concepts,
    difficulty: card.difficulty,
  };
}

export function evaluateAnswerChoice(
  question: Pick<QuizQuestion, "correctAnswer" | "explanation" | "concept_reference">,
  selectedIndex: number
): {
  is_correct: boolean;
  correct_index: number;
  explanation: string;
  concept_reference: string;
} {
  if (!Number.isInteger(selectedIndex) || selectedIndex < 0 || selectedIndex > 3) {
    throw new Error("Selected answer index must be an integer between 0 and 3.");
  }
  return {
    is_correct: selectedIndex === question.correctAnswer,
    correct_index: question.correctAnswer,
    explanation: question.explanation,
    concept_reference: question.concept_reference,
  };
}

export function findExistingQuizAttempt(
  userId: string,
  contentId: string,
  topic: string
): QuizAttemptRecord | null {
  const history = getStore().quizHistory.get(userId) || [];
  const topicLower = topic.trim().toLowerCase();
  return (
    history.find(
      (rec) => rec.content_id === contentId || rec.topic.trim().toLowerCase() === topicLower
    ) || null
  );
}

export function submitQuizAttemptForUser(params: {
  userId: string;
  submission: QuizAttemptSubmission;
}): {
  attempt: QuizAttemptRecord;
  already_submitted: boolean;
  net_coin_delta: number;
  newly_unlocked_characters: CharacterId[];
  rewards: UserRewardsSummary;
} {
  const { userId, submission } = params;
  const store = getStore();

  let seenSubs = store.seenQuizSubmissionIds.get(userId);
  if (!seenSubs) {
    seenSubs = new Set<string>();
    store.seenQuizSubmissionIds.set(userId, seenSubs);
  }

  const existingHistory = store.quizHistory.get(userId) || [];
  if (seenSubs.has(submission.submission_id)) {
    const existing = existingHistory.find(
      (rec) => rec.submission_id === submission.submission_id
    );
    if (existing) {
      return {
        attempt: existing,
        already_submitted: true,
        net_coin_delta: 0,
        newly_unlocked_characters: [],
        rewards: buildRewardsSummary(userId),
      };
    }
  }

  // Enforce strict NO reattempt per topic/content for each user
  const existingTopicAttempt = findExistingQuizAttempt(
    userId,
    submission.content_id,
    submission.topic
  );
  if (existingTopicAttempt) {
    seenSubs.add(submission.submission_id);
    return {
      attempt: existingTopicAttempt,
      already_submitted: true,
      net_coin_delta: 0,
      newly_unlocked_characters: [],
      rewards: buildRewardsSummary(userId),
    };
  }

  // Authoritatively grade against stored quizCatalog when available, falling back cleanly
  const storedQuiz = store.quizCatalog.get(submission.quiz_id);
  let correctCount = 0;
  let totalQuestions = submission.answers.length;

  if (storedQuiz) {
    const questionMap = new Map(storedQuiz.questions.map((q) => [q.question_id, q]));
    totalQuestions = storedQuiz.questions.length;
    const seenQ = new Set<string>();
    for (const ans of submission.answers) {
      if (seenQ.has(ans.question_id)) continue;
      seenQ.add(ans.question_id);
      const q = questionMap.get(ans.question_id);
      if (q && ans.selected_index === q.correctAnswer) {
        correctCount += 1;
      }
    }
  } else {
    for (const ans of submission.answers) {
      if (typeof ans.correct_index === "number" && ans.selected_index === ans.correct_index) {
        correctCount += 1;
      }
    }
  }

  // Award coins ONLY for questions not yet processed by POST /api/quiz/answer (strictly server-catalog validated)
  const rewardOutcome = processRemainingQuizRewards({
    userId,
    quizId: submission.quiz_id,
    answers: submission.answers.map((a) => ({
      question_id: a.question_id,
      selected_index: a.selected_index,
    })),
  });

  const accuracyPercent =
    totalQuestions > 0 ? Math.round((correctCount / totalQuestions) * 100) : 0;

  const attemptRecord = QuizAttemptRecordSchema.parse({
    attempt_id: `qat_${crypto.randomBytes(6).toString("hex")}`,
    submission_id: submission.submission_id,
    user_id: userId,
    quiz_id: submission.quiz_id,
    content_id: submission.content_id,
    topic: storedQuiz?.topic || submission.topic,
    subject: storedQuiz?.subject || submission.subject,
    difficulty: storedQuiz?.difficulty || submission.difficulty,
    score: correctCount,
    total_questions: totalQuestions,
    correct_answers: correctCount,
    accuracy_percent: accuracyPercent,
    attempt_number: 1,
    completed_at: new Date().toISOString(),
    reward_metadata: {
      xp_eligible: true,
      base_xp_potential: correctCount * 10 + (accuracyPercent === 100 ? 15 : 5),
      streak_eligible: true,
    },
  });

  seenSubs.add(submission.submission_id);
  const updated = [attemptRecord, ...existingHistory].slice(0, 100);
  store.quizHistory.set(userId, updated);

  const prefs = getOrCreatePreferences(userId);
  if (prefs.personalization_enabled) {
    const currentProfile = getOrCreateProfile(userId);
    const updatedProfile = applyQuizSignalToProfile(
      currentProfile,
      attemptRecord.subject,
      attemptRecord.accuracy_percent
    );
    store.profiles.set(userId, updatedProfile);
  }

  return {
    attempt: attemptRecord,
    already_submitted: false,
    net_coin_delta: rewardOutcome.net_coin_delta,
    newly_unlocked_characters: rewardOutcome.newly_unlocked_characters,
    rewards: rewardOutcome.rewards,
  };
}
