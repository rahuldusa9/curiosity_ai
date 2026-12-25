import crypto from "crypto";
import {
  DiscoverCardSchema,
  KnowledgeCarouselSchema,
  type ContentBlock,
  type DiscoverCard,
  type KnowledgeCarousel,
  type KnowledgePage,
  type PaletteId,
  type UserPreferences,
} from "@/schemas/content";
import { selectDiverseConcepts } from "@/lib/server/ml";
import { CONCEPT_TAXONOMY, type UserProfile } from "@/lib/server/store";
import {
  buildVerifiedFactCarousel,
  fetchDiscoverCardsFromWikipedia,
  fetchVerifiedKnowledgeArticle,
  inferSubjectFromArticle,
  KnowledgeNotFoundError,
  KnowledgeSourceError,
  normalizeSupportedLanguage,
  type VerifiedKnowledgeArticle,
} from "@/lib/server/knowledge-facts";

const PALETTE_ROTATION: PaletteId[] = [
  "indigo_lavender",
  "sage_forest",
  "amber_umber",
  "deep_teal_mint",
  "burgundy_cream",
  "midnight_navy",
  "ivory_forest",
  "graphite_cyan",
  "ivory_charcoal",
];

const TOPIC_PALETTE_KEYWORDS: Array<[string[], PaletteId]> = [
  [["physics", "space", "astronomy", "cosmos", "quantum", "gravity"], "midnight_navy"],
  [["computer", "software", "engineering", "system", "code", "hardware"], "graphite_cyan"],
  [["artificial intelligence", "ai", "machine learning", "robot", "tech", "algorithm"], "indigo_lavender"],
  [["biology", "nature", "health", "medicine", "body", "earth", "ecology"], "sage_forest"],
  [["history", "ancient", "war", "civilization", "culture", "empire"], "amber_umber"],
  [["psychology", "mind", "brain", "habit", "philosophy", "behavior", "ethics"], "burgundy_cream"],
  [["economics", "money", "finance", "business", "market", "trade"], "deep_teal_mint"],
  [["math", "mathematics", "statistics", "probability", "geometry", "logic"], "ivory_forest"],
];

export function resolvePaletteForTopic(category: string, fallbackIndex = 0): PaletteId {
  const lowered = category.trim().toLowerCase();
  for (const [keywords, palette] of TOPIC_PALETTE_KEYWORDS) {
    if (keywords.some((kw) => lowered.includes(kw))) {
      return palette;
    }
  }
  const digest =
    Array.from(lowered).reduce((acc, ch) => acc + ch.charCodeAt(0), 0) + fallbackIndex;
  return PALETTE_ROTATION[digest % PALETTE_ROTATION.length];
}

function slugifyConcept(name: string): string {
  const cleaned = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
  return cleaned.slice(0, 96) || `concept_${crypto.randomBytes(4).toString("hex")}`;
}

function estimateReadSeconds(wordCount: number, blocks: ContentBlock[]): number {
  const base = Math.round((wordCount / 185) * 60);
  const visualBonus = blocks.reduce((sum, b) => {
    if (b.type === "equation" || b.type === "comparison" || b.type === "timeline") return sum + 12;
    if (b.type === "example" || b.type === "ordered_list") return sum + 8;
    return sum;
  }, 0);
  return Math.max(25, base + visualBonus);
}

function shortenDiscoverCopy(text: string, maxChars = 340): string {
  const clean = text.replace(/\s+/g, " ").trim();
  if (clean.length <= maxChars) return clean;
  const sentences = clean.match(/[^.!?]+[.!?]+(?:\s+|$)/g) || [clean];
  let out = "";
  for (const s of sentences) {
    const piece = s.trim();
    if (!piece) continue;
    const candidate = out ? `${out} ${piece}` : piece;
    if (out && candidate.length > maxChars) break;
    out = candidate;
    if (out.length >= 220) break;
  }
  if (out.length <= maxChars) return out.trim();
  const sliced = clean.slice(0, maxChars - 1);
  const spaceIdx = sliced.lastIndexOf(" ");
  return `${(spaceIdx > maxChars * 0.65 ? sliced.slice(0, spaceIdx) : sliced).replace(/[,:;—–-]+$/, "").trim()}…`;
}

interface CuratedCardSeed {
  category: string;
  text: string;
  subtext: string;
  related: string[];
}

const CURATED_DISCOVER_DECK: CuratedCardSeed[] = [
  {
    category: "Computer Science",
    text: "How does your laptop pretend to have more memory than it physically owns?",
    subtext:
      "When you open thirty browser tabs alongside a video editor, your computer rarely has enough physical RAM chips to hold everything at once. Instead, the operating system and a hardware translator called the Memory Management Unit team up to give every running app its own private, tidy address book called virtual memory. Each app thinks it owns gigabytes of continuous space. Behind the scenes, the hardware slices memory into small four-kilobyte pages, keeping active pages in fast RAM while quietly parking idle ones on your solid-state drive. If a tab stays untouched for an hour, its pages slip out to disk without crashing anything. The moment you click back, a tiny page fault pauses for microseconds and swaps it right back in, letting modest hardware juggle massive workloads seamlessly.",
    related: ["Page Tables", "SSD Swap", "Process Isolation"],
  },
  {
    category: "Computer Science",
    text: "Why can a tiny bit-array tell you if a password is leaked in microseconds?",
    subtext:
      "Checking whether a newly chosen password appears inside a database of ten billion breached passwords would normally require massive storage or slow network lookups. A Bloom filter solves this with astonishing space efficiency. Imagine a long row of switches all initially set to zero. When a leaked password enters the system, three independent hash functions scramble it into three positions on that row and flip those switches to one. Later, when you type a password, the same three functions check those exact positions. If even one switch is still zero, your password is guaranteed never to have been added. If all three are one, it might be a match—or just an unlucky overlap with other entries. By tolerating rare false alarms while forbidding false negatives, databases stay tiny and blazing fast.",
    related: ["Hash Functions", "Probabilistic Sets", "Caching"],
  },
  {
    category: "Artificial Intelligence",
    text: "How does a neural network learn without anyone programming the rules?",
    subtext:
      "Imagine standing blindfolded on a foggy hillside, trying to reach the lowest valley by feeling the slope beneath your shoes. Gradient descent works the exact same way for machine learning models. At first, a network's millions of internal weights are random, so its predictions are wildly wrong. A loss function measures just how wrong each guess is, acting like elevation on that hill. Next, calculus calculates the slope—the gradient—pointing uphill for every single weight. By nudging every weight a tiny step in the opposite downhill direction, the model becomes slightly less wrong. Repeat that humble downhill nudge across millions of examples, and complex capabilities like recognizing handwriting or translating speech emerge automatically, sculpted purely by error correction rather than hand-written logic.",
    related: ["Backpropagation", "Loss Surfaces", "Learning Rate"],
  },
  {
    category: "Artificial Intelligence",
    text: "Why did attention mechanisms transform how AI reads long sentences?",
    subtext:
      "Older language models read sentences word by word like a person peering through a narrow cardboard tube, struggling to remember who did what by the end of a paragraph. Scaled dot-product attention broke that bottleneck by letting every word look directly at every other word simultaneously. Think of a busy newsroom where each word broadcasts a query asking what context it needs, while other words hold up keys advertising what they offer. In the sentence 'The trophy didn't fit in the suitcase because it was too big,' attention lets 'it' match strongly with 'trophy' rather than 'suitcase.' By computing these relevance weights across an entire page in parallel, modern transformers capture subtle grammar, tone, and long-distance reasoning in a single sweeping glance.",
    related: ["Transformers", "Query-Key-Value", "Context Windows"],
  },
  {
    category: "Mathematics",
    text: "Why do rare medical tests often produce more false alarms than real positives?",
    subtext:
      "Suppose a screening test for a rare condition affecting one in a thousand people is ninety-nine percent accurate. If you test positive, it feels natural to assume you are ninety-nine percent likely to have the condition—yet Bayes' theorem reveals the true odds are closer to nine percent. Why? Out of one thousand people, one person truly has the condition and tests positive. Meanwhile, among the nine hundred ninety-nine healthy people, that one-percent error rate still flags roughly ten healthy individuals by mistake. Eleven total positive results appear, and ten of them are false alarms. Bayes' theorem forces our intuition to weigh the background rarity—the prior probability—alongside new test evidence, preventing costly overreactions in medicine, spam filtering, and everyday decision-making.",
    related: ["Base Rate Fallacy", "Prior Probability", "Likelihood Ratios"],
  },
  {
    category: "Mathematics",
    text: "How did Claude Shannon measure information like engineers measure energy?",
    subtext:
      "Before 1948, nobody had a universal yardstick for how much 'stuff' is inside a message. Claude Shannon realized that information is really the resolution of surprise. If your friend texts that the sun rose this morning, you learn almost nothing because it was virtually guaranteed. If they text that snow fell in July in Cairo, that shock carries huge information. Shannon defined information entropy as the average surprise across possible outcomes, measured in bits. A fair coin flip has one bit of entropy because it takes one yes-or-no question to learn the result. A rigged coin that always lands heads has zero bits. This single mathematical insight revealed the hard physical limit for compressing zip files without losing a pixel and showed how cell towers send clean data through noisy air.",
    related: ["Data Compression", "Surprise & Bits", "Channel Capacity"],
  },
  {
    category: "Economics",
    text: "Why does choosing a 'free' afternoon actually carry a hidden price tag?",
    subtext:
      "Every time you spend two hours watching a movie or scrolling a feed, the ticket might cost ten dollars, yet the true economic cost is much larger. Opportunity cost is the value of the next best alternative you silently gave up to make that choice. If you could have spent those two hours tutoring for eighty dollars, practicing an instrument, or resting before a major exam, that foregone benefit is the real price of the movie. Companies face this constantly: building a factory with cash sitting in the bank isn't free if that same cash could have earned safe treasury interest or funded software research. Thinking in opportunity costs trains you to ignore sunk costs and compare every hour or dollar against what else it could build.",
    related: ["Trade-offs", "Sunk Cost Fallacy", "Comparative Advantage"],
  },
  {
    category: "Economics",
    text: "Why do rival coffee shops so often cluster right across the street from each other?",
    subtext:
      "You might expect rival businesses to spread as far apart as possible to avoid stealing each other's customers. Yet gas stations, pharmacies, and coffee shops routinely huddle on the exact same corner. Game theory explains this through Nash equilibrium and Hotelling's beach problem. Imagine a mile-long beach with sunbathers evenly spread out and two ice cream carts. If Cart A sits at the quarter-mile mark and Cart B sits at three-quarters, each wins half the beach. But Cart A soon realizes sliding toward the center captures customers from the middle without losing the left edge. Cart B slides inward too, until both carts park back-to-back at the exact center. Neither can move away without losing sales—a stable stalemate where competition forces clustering.",
    related: ["Nash Equilibrium", "Hotelling's Law", "Strategic Stability"],
  },
  {
    category: "Psychology",
    text: "Why does losing twenty dollars sting twice as hard as finding twenty dollars feels good?",
    subtext:
      "Classical economics assumed people judge wealth purely by the final balance in their bank account. Psychologists Daniel Kahneman and Amos Tversky discovered that human brains care far more about changes relative to where we started. In prospect theory, losing twenty dollars hurts roughly twice as intensely as gaining twenty dollars pleases us. That asymmetry explains strange everyday habits. Homeowners refuse to sell a house below what they paid even when the market shifts, and commuters risk rushing through yellow lights simply to avoid 'losing' three minutes. Marketers exploit loss aversion with expiring free trials—once a subscription feels like yours, cancelling feels like a painful loss rather than returning to baseline.",
    related: ["Loss Aversion", "Reference Points", "Behavioral Economics"],
  },
  {
    category: "Psychology",
    text: "What happens inside your brain to turn today's experience into a lasting memory?",
    subtext:
      "Every new fact you learn starts out surprisingly fragile, scribbled on temporary neural sticky notes rather than carved in stone. When you study something new, a seahorse-shaped structure deep in your brain called the hippocampus rapidly links sights, sounds, and ideas together. Yet the hippocampus has limited space. During deep slow-wave sleep, your brain quietly replays the day's neural patterns in fast-forward, transferring those fragile traces out into vast networks across the outer neocortex. Each replay strengthens specific synapses while pruning away irrelevant clutter. That is why cramming at two in the morning feels productive yet evaporates by Friday, whereas spaced review paired with solid sleep physically wires knowledge into permanent architecture.",
    related: ["Hippocampus", "Sleep Replay", "Spaced Repetition"],
  },
  {
    category: "History",
    text: "How did a single printing workshop collapse the cost of spreading ideas across Europe?",
    subtext:
      "In 1450, owning a book was like owning a luxury car: scribes copied every word by hand onto calfskin parchment, taking months for a single volume. Johannes Gutenberg combined oil-based ink, an adapted wine press, and durable metal-alloy movable type that could be rearranged in hours rather than carved from woodblocks. Within fifty years, printing shops had opened in over two hundred European cities, churning out millions of pamphlets and books at a fraction of previous prices. Ideas no longer stayed bottled inside monasteries or royal courts. Scientists could compare astronomical tables across borders without copying errors, while reformers could flood town squares with affordable leaflets in weeks—creating history's first viral information cascade.",
    related: ["Movable Type", "Information Cascades", "Scientific Revolution"],
  },
  {
    category: "History",
    text: "Why did the world's post-war gold-backed dollar system contain the seeds of its own end?",
    subtext:
      "In 1944, delegates met in Bretton Woods, New Hampshire, to prevent the currency chaos that worsened the Great Depression. They pegged global currencies to the US dollar and promised foreign central banks could always swap thirty-five dollars for one ounce of gold. At first, global trade flourished under predictable exchange rates. Yet economist Robert Triffin spotted a fatal contradiction. As world trade grew, countries needed ever more dollars in their vaults to keep commerce moving. Supplying those dollars forced America to print far more paper claims than the physical gold sitting inside Fort Knox. Once foreign nations noticed the math no longer balanced and rushed to trade dollars for bullion, President Nixon closed the gold window in 1971, ushering in today's floating fiat currencies.",
    related: ["Triffin Dilemma", "Gold Standard", "Fiat Currency"],
  },
  {
    category: "Physics",
    text: "Why does time literally tick slower for GPS satellites than for your wristwatch?",
    subtext:
      "Albert Einstein showed that time is not a rigid cosmic metronome beating identically everywhere—it bends with both motion and gravity. According to special relativity, moving clocks tick slower relative to stationary observers, because the speed of light stays fixed for everyone. Meanwhile, general relativity adds that gravity also stretches time, making clocks tick slightly faster high above Earth where gravity is weaker. Orbiting twenty thousand kilometers overhead at fourteen thousand kilometers per hour, GPS satellites experience both effects at once: their speed slows their atomic clocks by seven microseconds daily, while weaker gravity speeds them up by forty-five microseconds. Without engineers programming both relativistic corrections directly into satellite firmware, your phone's map pin would drift off the road by ten kilometers every single day.",
    related: ["Time Dilation", "Relativity", "Atomic Clocks"],
  },
  {
    category: "Physics",
    text: "Why can an egg scramble in two seconds yet never unscramble itself?",
    subtext:
      "Every fundamental law governing individual atoms works equally well forward or backward in time. Yet in everyday life, coffee cools down, smoke spreads out, and broken glass never leaps back into a neat windowpane. The Second Law of Thermodynamics explains this one-way arrow of time through sheer probability rather than hidden forces. There is only one precise arrangement where every molecule of egg white sits neatly separate from the yolk, whereas there are trillions upon trillions of messy, mixed-up arrangements. When heat and motion jostle those molecules, the system wanders naturally into the overwhelmingly more probable disordered states—measured as rising entropy. Things don't fall apart out of malice; there are simply vastly more ways to be messy than tidy.",
    related: ["Entropy", "Arrow of Time", "Statistical Mechanics"],
  },
  {
    category: "Biology",
    text: "How did bacteria's ancient viral defense become a molecular word processor for DNA?",
    subtext:
      "Long before human laboratories existed, single-celled bacteria were locked in a billion-year arms race against viruses. Whenever a bacterium survived a viral attack, it snipped a short mugshot of the invader's genetic code and filed it inside a genomic library called CRISPR. If that virus returned, the cell armed a scissor-like enzyme named Cas9 with an RNA copy of that mugshot, hunting down and slicing the matching viral DNA on sight. Biologists realized they could swap out that viral guide RNA for any twenty-letter genetic address they wanted. Overnight, gene editing shifted from years of painstaking trial and error to typing a search-and-replace query directly into living cells, revolutionizing medicine and agriculture.",
    related: ["CRISPR-Cas9", "Guide RNA", "Genetic Engineering"],
  },
  {
    category: "Biology",
    text: "Did you know your cells are packed with microscopic spinning turbines generating electricity?",
    subtext:
      "Every thought you think and muscle you flex runs on tiny rechargeable molecular batteries called ATP, and your body recycles roughly your entire body weight in ATP every single day. Inside each cell's mitochondria, energy from the food you eat isn't handed directly to ATP—instead, enzymes use it to pump protons across a thin inner membrane, building up an electrical dam just like water held behind a hydroelectric wall. Those crowded protons rush back through tiny protein channels called ATP synthase. As protons surge through, the protein barrel physically spins at thousands of revolutions per minute, mechanically snapping phosphate groups onto spent molecules to recharge them. Life literally runs on nanoscale rotary turbines.",
    related: ["ATP Synthase", "Mitochondria", "Chemiosmosis"],
  },
  {
    category: "Philosophy",
    text: "How can you tell genuine science apart from clever storytelling that explains everything?",
    subtext:
      "In early twentieth-century Vienna, philosopher Karl Popper noticed a strange puzzle: some theories seemed able to explain every possible outcome—whether a person jumped into a river or stayed on the bank, the theory claimed victory. Popper argued that a theory capable of explaining anything actually tests nothing. True scientific claims must stick their neck out by making risky predictions that could clearly prove them wrong—a standard called falsifiability. When Einstein predicted starlight would bend visibly during a 1919 solar eclipse, one clean photograph could have shattered his theory. Confirming a risky prediction builds real confidence; shielding a claim behind endless excuses turns inquiry into dogma.",
    related: ["Falsifiability", "Scientific Method", "Karl Popper"],
  },
  {
    category: "Philosophy",
    text: "How would you design society's rules if you didn't know who you'd be born as?",
    subtext:
      "When people debate tax rates, healthcare, or free speech, their opinions often quietly mirror their own advantages. Philosopher John Rawls proposed a brilliant thought experiment to strip away that bias: the Veil of Ignorance. Imagine stepping behind a curtain before birth to design every law and safety net for a new society—knowing you won't remember whether you'll emerge rich or poor, healthy or disabled, gifted or struggling, majority or minority. Suddenly, gambling on a cruel society with zero safety net feels terrifying, because you might easily land at the bottom. Rawls argued that truly fair institutions are the ones rational people would choose when forced to protect whoever draws the hardest hand.",
    related: ["John Rawls", "Social Contract", "Distributive Justice"],
  },
  {
    category: "Business",
    text: "Why can a mediocre product with millions of users defeat a far better newcomer?",
    subtext:
      "A lone telephone is a useless paperweight; two telephones connect a conversation; a billion telephones connect the world. Network effects happen when each new participant makes a platform more valuable for everyone already there, turning user scale into a formidable competitive moat. Think of messaging apps, payment rails, or ride-sharing marketplaces where more drivers attract more riders, which in turn lures even more drivers. Yet network effects aren't invincible. When switching costs stay low and users easily 'multi-home' across competing apps—like keeping three ride-share icons on one phone screen—or when spam clogs a crowded feed, congestion flips a positive flywheel into friction, opening the door for leaner challengers.",
    related: ["Switching Costs", "Two-Sided Markets", "Multi-Homing"],
  },
  {
    category: "Computer Science",
    text: "How do giant websites add or remove servers without scrambling everyone's cached data?",
    subtext:
      "Normally, if a website spreads cached files across ten servers using simple remainder math—dividing a file's ID by ten—adding an eleventh server changes almost every remainder at once. Suddenly nearly every server looks in the wrong place, triggering a stampede to the main database. Consistent hashing solves this by bending the number line into a giant clock face called a hash ring. Both servers and data keys get hashed onto spots along the circle, and each file lives on the next server clockwise. When a new server joins the ring, it only takes over keys from its immediate neighbor, leaving ninety percent of cached data untouched and keeping massive cloud clusters calm under pressure.",
    related: ["Distributed Caching", "Hash Rings", "Load Balancing"],
  },
];

function buildGroqHeaders(apiKey: string): Record<string, string> {
  return {
    Authorization: `Bearer ${apiKey}`,
    "Content-Type": "application/json",
  };
}

function extractJsonObject(raw: string): Record<string, unknown> | null {
  let text = raw.trim();
  if (text.startsWith("```")) {
    const lines = text.split("\n");
    if (lines[0]?.startsWith("```")) lines.shift();
    if (lines[lines.length - 1]?.trim() === "```") lines.pop();
    text = lines.join("\n").trim();
  }
  try {
    const parsed = JSON.parse(text);
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
  } catch {
    const start = text.indexOf("{");
    const end = text.lastIndexOf("}");
    if (start !== -1 && end > start) {
      try {
        const parsed = JSON.parse(text.slice(start, end + 1));
        if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
          return parsed as Record<string, unknown>;
        }
      } catch {
        return null;
      }
    }
  }
  return null;
}

export async function callGroqJson(
  systemPrompt: string,
  userPrompt: string,
  maxTokens = 4500
): Promise<{ json: Record<string, unknown>; model: string } | null> {
  const apiKey = process.env.GROQ_API_KEY?.trim();
  if (!apiKey) return null;

  const baseUrl = (process.env.GROQ_BASE_URL?.trim() || "https://api.groq.com/openai/v1").replace(
    /\/$/,
    ""
  );
  const models = (process.env.GROQ_MODELS?.trim() || "llama-3.3-70b-versatile,qwen/qwen3-32b")
    .split(",")
    .map((m) => m.trim())
    .filter(Boolean);

  for (let i = 0; i < Math.min(3, models.length || 1); i++) {
    const model = models[i] || "llama-3.3-70b-versatile";
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 35000);
      const res = await fetch(`${baseUrl}/chat/completions`, {
        method: "POST",
        headers: buildGroqHeaders(apiKey),
        signal: controller.signal,
        body: JSON.stringify({
          model,
          messages: [
            { role: "system", content: systemPrompt },
            { role: "user", content: userPrompt },
          ],
          temperature: 0.6,
          max_tokens: maxTokens,
          response_format: { type: "json_object" },
        }),
      });
      clearTimeout(timer);
      if (!res.ok) continue;
      const data = (await res.json()) as {
        model?: string;
        choices?: Array<{ message?: { content?: string } }>;
      };
      const rawContent = data.choices?.[0]?.message?.content;
      if (!rawContent) continue;
      const parsed = extractJsonObject(rawContent);
      if (parsed) {
        return { json: parsed, model: data.model || model };
      }
    } catch {
      continue;
    }
  }
  return null;
}

export async function generateDiscoverCards(params: {
  preferences: UserPreferences;
  profile: UserProfile;
  limit: number;
  excludeContentIds: string[];
  avoidHeadings: string[];
}): Promise<DiscoverCard[]> {
  const { preferences, profile, limit, excludeContentIds, avoidHeadings } = params;
  const selectedConcepts = selectDiverseConcepts(
    CONCEPT_TAXONOMY,
    preferences,
    profile,
    Math.max(limit, 5)
  );
  const excludedLower = new Set(preferences.excluded_subjects.map((s) => s.toLowerCase()));
  const categories = Array.from(
    new Set([
      ...preferences.explicit_interests.filter((s) => !excludedLower.has(s.toLowerCase())),
      ...selectedConcepts.map((c) => c.subject),
    ])
  );
  const combinedAvoid = Array.from(
    new Set([...profile.recent_headings, ...avoidHeadings])
  ).slice(-80);

  // Try Groq if configured
  const groqResult = await callGroqJson(
    'You are an expert educator and storyteller. Return valid JSON ONLY matching {"cards": [{"id", "category", "text", "subtext"}]}.',
    [
      `Generate exactly ${limit} crisp curiosity cards prioritizing the user's interests: ${categories.join(", ")}.`,
      `Target difficulty: ${preferences.complexity}. Language: ${preferences.language}.`,
      `Each card needs "text" (a detailed, engaging 9-16 word fact-based question or hook — NEVER just a bare topic name like "DNA") and "subtext" (45-65 word vivid, fact-rich explanation — short enough to fit comfortably in one mobile screen without scrolling).`,
      combinedAvoid.length > 0
        ? `Do NOT repeat any of these headings: ${combinedAvoid.join(" | ")}`
        : "",
    ]
      .filter(Boolean)
      .join("\n"),
    3500
  );

  const seenIds = new Set(excludeContentIds);
  const avoidLower = new Set(combinedAvoid.map((h) => h.trim().toLowerCase()));
  const hydrated: DiscoverCard[] = [];

  if (groqResult && Array.isArray(groqResult.json.cards)) {
    for (let idx = 0; idx < groqResult.json.cards.length; idx++) {
      const item = groqResult.json.cards[idx] as Record<string, unknown>;
      const hook = String(item?.text || "").trim().slice(0, 120);
      const subtext = shortenDiscoverCopy(String(item?.subtext || ""), 380);
      const category =
        String(item?.category || "").trim().slice(0, 60) || categories[idx % categories.length];
      if (hook.length < 5 || subtext.split(/\s+/).length < 22) continue;
      if (avoidLower.has(hook.toLowerCase())) continue;

      const fp = crypto
        .createHash("sha256")
        .update(`${hook}|${category}|${preferences.language}|${subtext}`)
        .digest("hex")
        .slice(0, 16);
      const contentId = `cnt_${fp}`;
      if (seenIds.has(contentId)) continue;
      seenIds.add(contentId);
      avoidLower.add(hook.toLowerCase());

      const blocks: ContentBlock[] = [
        { type: "heading", text: hook },
        { type: "paragraph", text: subtext },
      ];
      const words = hook.split(/\s+/).length + subtext.split(/\s+/).length;
      const card = DiscoverCardSchema.parse({
        schema_version: 1,
        content_id: contentId,
        concept_id: slugifyConcept(hook.slice(0, 60)),
        concept: hook,
        subject: category,
        difficulty: preferences.complexity,
        language: preferences.language,
        summary_blurb: subtext.slice(0, 280),
        design: {
          palette: resolvePaletteForTopic(category, excludeContentIds.length + idx),
          composition: "editorial",
          heading_scale: hook.length <= 85 ? "large" : "medium",
          density: "compact",
          accent_emphasis: "editorial",
        },
        blocks,
        related_concepts: [category],
        word_count: words,
        estimated_read_seconds: estimateReadSeconds(words, blocks),
        generation_model: groqResult.model,
        created_at: new Date().toISOString(),
      });
      hydrated.push(card);
      if (hydrated.length >= limit) break;
    }
  }

  if (hydrated.length >= limit) {
    return hydrated;
  }

  // When a non-English language is selected, pull genuine native-language Wikipedia facts first
  const safeLang = normalizeSupportedLanguage(preferences.language);
  const excludedSubjects = new Set(preferences.excluded_subjects.map((s) => s.toLowerCase()));
  const explicitLower = new Set(preferences.explicit_interests.map((s) => s.toLowerCase()));

  const learnedTopicScores: Record<string, number> = {};
  if (preferences.personalization_enabled) {
    for (const [topicKey, stat] of Object.entries(profile.topic_stats)) {
      learnedTopicScores[topicKey] = stat.score;
      learnedTopicScores[topicKey.toLowerCase()] = stat.score;
    }
  }

  if (safeLang !== "en") {
    const wikiCards = await fetchDiscoverCardsFromWikipedia({
      language: safeLang,
      limit: limit - hydrated.length,
      difficulty: preferences.complexity,
      excludedSubjects,
      explicitInterests: preferences.explicit_interests,
      avoidHeadings: avoidLower,
      learnedTopicScores,
      subjectWeights: preferences.subject_weights,
      resolvePalette: resolvePaletteForTopic,
    });
    for (const card of wikiCards) {
      if (hydrated.length >= limit) break;
      hydrated.push(card);
      seenIds.add(card.content_id);
      avoidLower.add(card.concept.toLowerCase());
    }
    if (hydrated.length > 0) {
      return hydrated;
    }
  } else if (hydrated.length < limit) {
    const presetSubjects = new Set([
      "artificial intelligence",
      "computer science",
      "mathematics",
      "economics",
      "psychology",
      "history",
      "physics",
      "biology",
      "philosophy",
      "business",
    ]);
    const hasCustomInterest = preferences.explicit_interests.some(
      (s) => s.trim().length >= 2 && !presetSubjects.has(s.trim().toLowerCase())
    );
    const liveEnTarget = Math.min(hasCustomInterest ? 3 : 2, limit - hydrated.length);
    const liveEnCards = await fetchDiscoverCardsFromWikipedia({
      language: "en",
      limit: liveEnTarget,
      difficulty: preferences.complexity,
      excludedSubjects,
      explicitInterests: preferences.explicit_interests,
      avoidHeadings: avoidLower,
      learnedTopicScores,
      subjectWeights: preferences.subject_weights,
      resolvePalette: resolvePaletteForTopic,
    });
    for (const card of liveEnCards) {
      if (hydrated.length >= limit) break;
      hydrated.push(card);
      seenIds.add(card.content_id);
      avoidLower.add(card.concept.toLowerCase());
    }
  }

  const shuffledPool = [...CURATED_DISCOVER_DECK].filter(
    (seed) => !excludedSubjects.has(seed.category.toLowerCase())
  );
  for (let i = shuffledPool.length - 1; i > 0; i--) {
    const j = crypto.randomInt(0, i + 1);
    [shuffledPool[i], shuffledPool[j]] = [shuffledPool[j], shuffledPool[i]];
  }

  const rankedSeeds = shuffledPool
    .map((seed) => {
      const catLower = seed.category.toLowerCase();
      const explicitBoost = explicitLower.has(catLower) ? 1.5 : 0.0;
      const weight = Math.max(0.3, Math.min(2.0, preferences.subject_weights[seed.category] ?? 1.0));
      const affinity = preferences.personalization_enabled
        ? Math.min(1.0, Math.max(-0.8, profile.topic_stats[seed.category]?.score ?? 0)) * 2.4
        : 0;
      const freshBonus = avoidLower.has(seed.text.toLowerCase()) ? -10.0 : 1.0;
      const varietyJitter = crypto.randomInt(0, 1000) / 2400;
      return {
        seed,
        score: (explicitBoost + affinity + freshBonus + varietyJitter) * weight,
      };
    })
    .sort((a, b) => b.score - a.score);

  for (let idx = 0; idx < rankedSeeds.length && hydrated.length < limit; idx++) {
    const seed = rankedSeeds[idx].seed;
    const fp = crypto
      .createHash("sha256")
      .update(`${seed.text}|${seed.category}|curated`)
      .digest("hex")
      .slice(0, 16);
    const contentId = `cnt_${fp}`;
    if (seenIds.has(contentId) && rankedSeeds.length > limit) continue;

    // Allow cycling cleanly if user scrolled past entire deck
    const finalId = seenIds.has(contentId)
      ? `cnt_${fp}_${crypto.randomBytes(3).toString("hex")}`
      : contentId;
    seenIds.add(finalId);
    avoidLower.add(seed.text.toLowerCase());

    const shortSubtext = shortenDiscoverCopy(seed.subtext, 340);
    const blocks: ContentBlock[] = [
      { type: "heading", text: seed.text },
      { type: "paragraph", text: shortSubtext },
    ];
    const words = seed.text.split(/\s+/).length + shortSubtext.split(/\s+/).length;

    hydrated.push(
      DiscoverCardSchema.parse({
        schema_version: 1,
        content_id: finalId,
        concept_id: slugifyConcept(seed.text.slice(0, 60)),
        concept: seed.text,
        subject: seed.category,
        difficulty: preferences.complexity,
        language: preferences.language,
        summary_blurb: shortSubtext.slice(0, 260),
        design: {
          palette: resolvePaletteForTopic(seed.category, excludeContentIds.length + hydrated.length),
          composition: "editorial",
          heading_scale: seed.text.length <= 85 ? "large" : "medium",
          density: "compact",
          accent_emphasis: "editorial",
        },
        blocks,
        related_concepts: seed.related,
        word_count: words,
        estimated_read_seconds: estimateReadSeconds(words, blocks),
        generation_model: "curiosity-editorial-engine",
        created_at: new Date().toISOString(),
      })
    );
  }

  return hydrated;
}

function inferSubjectFromTopic(topic: string, explicitInterests: string[] = []): string {
  const lower = topic.toLowerCase();
  for (const interest of explicitInterests) {
    const clean = interest.trim();
    if (clean.length >= 2 && new RegExp(`\\b${clean.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i").test(lower)) {
      return clean.charAt(0).toUpperCase() + clean.slice(1);
    }
  }
  if (/\b(modi|prime minister|president|parliament|election|politics|government|minister|democracy|senate)\b/.test(lower))
    return "Politics & Society";
  if (/\b(backpropagation|neural|ai|artificial intelligence|transformer|llm|gradient|machine learning)\b/.test(lower))
    return "Artificial Intelligence";
  if (/\b(memory|hash|cpu|algorithm|database|network|code|software|linux|operating system)\b/.test(lower))
    return "Computer Science";
  if (/\b(bayes|math|calculus|fourier|matrix|eigen|entropy|prime|probability|statistics)\b/.test(lower))
    return "Mathematics";
  if (/\b(inflation|market|money|trade|bank|economics|price|gdp|nash|game theory|opportunity cost)\b/.test(lower))
    return "Economics";
  if (/\b(quantum|relativity|gravity|thermodynamics|atom|light|physics|energy|orbit|cosmos|time dilation)\b/.test(lower))
    return "Physics";
  if (/\b(crispr|dna|cell|evolution|biology|protein|enzyme|sleep|ecology)\b/.test(lower))
    return "Biology";
  if (/\b(rome|roman|history|war|empire|printing|bretton|industrial|ancient|reformation)\b/.test(lower))
    return "History";
  if (/\b(cognitive|bias|habit|dissonance|psychology|emotion|prospect|human mind)\b/.test(lower))
    return "Psychology";
  if (/\b(philosophy|ethics|rawls|popper|logic|justice|stoic|falsification)\b/.test(lower))
    return "Philosophy";
  if (/\b(fashion|music|art|cinema|literature|design|architecture|poetry|dance)\b/.test(lower))
    return "Arts & Culture";
  if (/\b(business|startup|strategy|moat|marketing|product|company)\b/.test(lower))
    return "Business";
  return "General Knowledge";
}

export async function generateCarouselForTopic(params: {
  topic: string;
  difficulty: "beginner" | "intermediate" | "advanced";
  preferredLength: "concise" | "balanced" | "deep";
  language: string;
  explicitInterests?: string[];
}): Promise<KnowledgeCarousel> {
  const { topic, difficulty, preferredLength, language, explicitInterests = [] } = params;
  const carouselId = `car_${crypto.randomBytes(7).toString("hex")}`;
  const inferredSubjectFallback = inferSubjectFromTopic(topic, explicitInterests);

  const safeLanguage = normalizeSupportedLanguage(language);
  let verifiedArticle: VerifiedKnowledgeArticle | null = null;
  let articleError: unknown = null;
  try {
    verifiedArticle = await fetchVerifiedKnowledgeArticle(topic, safeLanguage);
  } catch (err) {
    articleError = err;
  }

  const subjectFromSource = verifiedArticle
    ? inferSubjectFromArticle(topic, verifiedArticle, explicitInterests)
    : inferredSubjectFallback;

  // If Groq API key is configured, compose an editorial 10-page deck strictly grounded in verified facts
  const groqResult = await callGroqJson(
    [
      `You are a rigorous factual educator and information designer for Curiosity.`,
      `Return valid JSON ONLY with keys: schema_version (1), type ("carousel"), topic, subject, difficulty, pages (EXACTLY 10 pages).`,
      `Each page has: page_title, pedagogical_role, design ({palette, composition, heading_scale, density, accent_emphasis}), and blocks (2-3 concise blocks using types heading, paragraph, highlight, example, ordered_list, unordered_list, comparison, timeline, summary).`,
      `Write a unique, descriptive page_title for every page directly matching the content below it — never append numbers like (2) or (6) or repeat generic titles.`,
      `Keep every card concise (about 45-75 words total, short bullets/steps where helpful) so ALL content fits comfortably in one single screen without scrolling.`,
      `CRITICAL: Every factual claim, date, number, mechanism, and name MUST be strictly accurate. Do NOT invent analogies or numbers.`,
    ].join(" "),
    [
      `Create a factually accurate 10-page educational carousel answering: "${topic}".`,
      `Language: ${language}. Difficulty: ${difficulty}. Length: ${preferredLength}.`,
      verifiedArticle
        ? `Grounding reference (Wikipedia — "${verifiedArticle.title}", ${verifiedArticle.url}):\n"""\n${verifiedArticle.rawExcerpt}\n"""\nUse ONLY facts verified by this reference and standard scientific consensus.`
        : "",
    ]
      .filter(Boolean)
      .join("\n\n"),
    6000
  );

  if (groqResult && Array.isArray(groqResult.json.pages) && groqResult.json.pages.length === 10) {
    try {
      const raw = groqResult.json;
      const subject = String(raw.subject || subjectFromSource).slice(0, 80);
      const pages: KnowledgePage[] = (raw.pages as Array<Record<string, unknown>>).map(
        (p, idx) => {
          const title = String(p.page_title || `Part ${idx + 1}`).slice(0, 140);
          const role = String(p.pedagogical_role || `Section ${idx + 1}`).slice(0, 80);
          const rawBlocks = Array.isArray(p.blocks) ? p.blocks : [];
          const blocks: ContentBlock[] = [];
          for (const rb of rawBlocks) {
            if (!rb || typeof rb !== "object") continue;
            const b = rb as Record<string, unknown>;
            if (b.type === "heading" && typeof b.text === "string" && b.text.trim()) {
              blocks.push({ type: "heading", text: b.text.trim().slice(0, 200) });
            } else if (b.type === "paragraph" && typeof b.text === "string" && b.text.trim()) {
              blocks.push({ type: "paragraph", text: b.text.trim().slice(0, 1600) });
            } else if (b.type === "highlight" && typeof b.text === "string" && b.text.trim()) {
              blocks.push({
                type: "highlight",
                text: b.text.trim().slice(0, 500),
                label: typeof b.label === "string" ? b.label.slice(0, 60) : undefined,
              });
            } else if (
              (b.type === "unordered_list" || b.type === "ordered_list") &&
              Array.isArray(b.items)
            ) {
              const items = b.items
                .map((x) => String(x || "").trim().slice(0, 420))
                .filter(Boolean)
                .slice(0, 6);
              if (items.length > 0) {
                blocks.push({
                  type: b.type,
                  title: typeof b.title === "string" ? b.title.trim().slice(0, 90) : undefined,
                  items,
                });
              }
            } else if (b.type === "summary" && typeof b.text === "string" && b.text.trim()) {
              blocks.push({
                type: "summary",
                title: typeof b.title === "string" && b.title.trim() ? b.title.trim() : "Takeaway",
                text: b.text.trim().slice(0, 600),
              });
            }
          }
          if (!blocks.some((b) => b.type === "heading")) {
            blocks.unshift({ type: "heading", text: title });
          }
          if (blocks.length < 2) {
            blocks.push({ type: "paragraph", text: `${title}: ${role}.` });
          }
          const wc = blocks.reduce((acc, b) => acc + JSON.stringify(b).split(/\s+/).length, 0);
          return {
            page_index: idx,
            page_title: title,
            pedagogical_role: role,
            design: {
              palette: resolvePaletteForTopic(subject, idx),
              composition: "editorial",
              heading_scale: idx === 0 ? "large" : "medium",
              density: "balanced",
              accent_emphasis: "editorial",
            },
            blocks,
            word_count: Math.max(30, Math.round(wc * 0.7)),
            estimated_read_seconds: estimateReadSeconds(Math.max(30, Math.round(wc * 0.7)), blocks),
          };
        }
      );

      return KnowledgeCarouselSchema.parse({
        schema_version: 1,
        type: "carousel",
        carousel_id: carouselId,
        topic,
        subject,
        difficulty,
        language,
        pages,
        generation_model: groqResult.model,
        created_at: new Date().toISOString(),
      });
    } catch {
      // Fall through to verified Wikipedia carousel below
    }
  }

  if (verifiedArticle) {
    return buildVerifiedFactCarousel({
      carouselId,
      topic,
      subject: subjectFromSource,
      difficulty,
      preferredLength,
      language,
      article: verifiedArticle,
      resolvePalette: resolvePaletteForTopic,
    });
  }

  if (articleError instanceof KnowledgeNotFoundError || articleError instanceof KnowledgeSourceError) {
    throw articleError;
  }

  throw new KnowledgeNotFoundError(
    `No verified factual information could be found for "${topic}". Please try rephrasing your question.`
  );
}
