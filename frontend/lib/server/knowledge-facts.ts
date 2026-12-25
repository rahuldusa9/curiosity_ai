import crypto from "crypto";
import {
  DiscoverCardSchema,
  KnowledgeCarouselSchema,
  type CompositionMode,
  type ContentBlock,
  type DiscoverCard,
  type KnowledgeCarousel,
  type KnowledgePage,
  type PaletteId,
} from "@/schemas/content";

export type SupportedLanguage = "en" | "es" | "fr" | "de" | "hi" | "ja";

export const SUPPORTED_LANGUAGES: ReadonlySet<SupportedLanguage> = new Set([
  "en",
  "es",
  "fr",
  "de",
  "hi",
  "ja",
]);

export function normalizeSupportedLanguage(raw?: string | null): SupportedLanguage {
  const clean = String(raw || "en").trim().toLowerCase().slice(0, 2);
  if (SUPPORTED_LANGUAGES.has(clean as SupportedLanguage)) {
    return clean as SupportedLanguage;
  }
  return "en";
}

function getWikipediaEndpoint(lang: SupportedLanguage): string {
  // Strictly allowlisted ISO codes prevent SSRF / arbitrary host construction
  const safe = normalizeSupportedLanguage(lang);
  return `https://${safe}.wikipedia.org/w/api.php`;
}

function getWikipediaOrigin(lang: SupportedLanguage): string {
  const safe = normalizeSupportedLanguage(lang);
  return `https://${safe}.wikipedia.org/`;
}

const USER_AGENT = "CuriosityKnowledgeApp/1.0 (https://en.wikipedia.org/wiki/Help:API)";

export class KnowledgeNotFoundError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "KnowledgeNotFoundError";
  }
}

export class KnowledgeSourceError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "KnowledgeSourceError";
  }
}

export interface VerifiedArticleSection {
  heading: string;
  sentences: string[];
}

export interface VerifiedKnowledgeArticle {
  pageId: number;
  title: string;
  url: string;
  language: SupportedLanguage;
  introSentences: string[];
  sections: VerifiedArticleSection[];
  allSentences: string[];
  rawExcerpt: string;
}

const QUESTION_PREFIX_RE =
  /^(?:please\s+)?(?:can you\s+|could you\s+)?(?:tell me(?: about)?|explain|describe|define|summarize|what(?:'s|\s+is|\s+are|\s+was|\s+were|\s+causes|\s+makes|\s+does|\s+do|\s+did)|how(?:\s+does|\s+do|\s+did|\s+is|\s+are|\s+was|\s+were|\s+can|\s+to)|why(?:\s+does|\s+do|\s+did|\s+is|\s+are|\s+was|\s+were)|who(?:\s+is|\s+are|\s+was|\s+were)|when(?:\s+did|\s+was|\s+were|\s+is)|where(?:\s+is|\s+are|\s+was|\s+were|\s+do|\s+does)|meaning\s+of|history\s+of|difference\s+between|qué\s+es|que\s+es|cómo\s+funciona|como\s+funciona|por\s+qué|por\s+que|quién\s+es|qu'est-ce\s+que|comment\s+fonctionne|pourquoi|was\s+ist|wie\s+funktioniert|warum)\s+/i;

const TRAILING_VERB_RE =
  /\s+(?:work|works|working|happen|happens|formed|form|mean|means|exist|exists|function|functions|matter|matters)\s*$/i;

const STOPWORDS = new Set([
  // English
  "the", "and", "for", "with", "that", "this", "from", "into", "about", "what", "how", "why",
  "who", "when", "where", "which", "does", "did", "done", "are", "was", "were", "have", "has",
  "had", "can", "could", "will", "would", "should", "may", "might", "work", "works", "happen",
  "happens", "make", "makes", "cause", "causes", "tell", "explain", "describe", "define",
  "between", "their", "there", "they", "them", "its", "it's", "also", "very", "just", "some",
  "more", "most", "much", "many", "such", "than", "then", "not", "but", "all", "any", "our",
  "your", "you", "one", "two", "three", "like", "use", "used", "using", "way", "ways", "things",
  // Spanish
  "que", "qué", "los", "las", "una", "uno", "unos", "unas", "del", "por", "para", "con", "sin",
  "sobre", "como", "cómo", "donde", "dónde", "cuando", "cuándo", "son", "fue", "era", "muy",
  // French
  "les", "des", "une", "est", "sont", "pour", "dans", "sur", "avec", "sans", "plus", "par",
  "qui", "quoi", "comment", "pourquoi", "quand", "aux", "cet", "cette", "ces",
  // German
  "der", "die", "das", "ein", "eine", "einer", "eines", "und", "oder", "ist", "sind", "war",
  "wie", "was", "warum", "wann", "mit", "von", "für", "auf", "bei", "aus", "über",
]);

const NOISE_SECTIONS = new Set([
  // English
  "see also", "references", "further reading", "external links", "notes", "notes and references",
  "citations", "sources", "bibliography", "gallery", "selected works", "works cited",
  "explanatory notes", "footnotes", "media", "other websites",
  // Spanish
  "véase también", "referencias", "bibliografía", "enlaces externos", "notas", "galería",
  // French
  "voir aussi", "références", "notes et références", "bibliographie", "liens externes", "annexes", "galerie",
  // German
  "siehe auch", "einzelnachweise", "literatur", "weblinks", "anmerkungen", "quellen", "galerie",
  // Hindi
  "इन्हें भी देखें", "सन्दर्भ", "बाहरी कड़ियाँ", "टीका-टिप्पणी", "स्रोत",
  // Japanese
  "関連項目", "脚注", "参考文献", "外部リンク", "出典", "ギャラリー",
]);

const ABBREVIATIONS_RE =
  /\b(e\.g|i\.e|Dr|Mr|Mrs|Ms|Prof|St|Jr|Sr|vs|cf|ca|No|Fig|Vol|pp|U\.S|U\.K|E\.U|et al|Srta|Sra|z\.B|bzw|d\.h)\./gi;

interface CarouselLabels {
  overview: string;
  keyContext: string;
  keyFact: string;
  closerLook: (title: string, idx: number) => string;
  detailRole: (idx: number) => string;
  essentialFacts: (title: string) => string;
  reviewRole: string;
  timelineTitle: string;
  timelineRole: string;
  timelineHeading: (title: string) => string;
  timelineSubtitle: string;
  verifiedFigures: string;
  measurementsFor: (title: string) => string;
  additionalPoints: string;
  keyDetailsFor: (title: string) => string;
  verifiedDetails: string;
  factsRole: string;
  summaryTitle: (title: string) => string;
  summaryRole: string;
  essentialSynthesis: string;
  sourceLabel: string;
}

const CAROUSEL_LABELS: Record<SupportedLanguage, CarouselLabels> = {
  en: {
    overview: "Overview",
    keyContext: "Core Context",
    keyFact: "Key fact",
    closerLook: (t) => `Key aspects of ${t}`,
    detailRole: () => "Insight",
    essentialFacts: (t) => `Quick recap of ${t}`,
    reviewRole: "Recap",
    timelineTitle: "Timeline & milestones",
    timelineRole: "Chronicle",
    timelineHeading: (t) => `Key milestones in ${t}`,
    timelineSubtitle: "Documented historical points",
    verifiedFigures: "Figures & measurements",
    measurementsFor: (t) => `Cited numbers for ${t}`,
    additionalPoints: "Notable takeaways",
    keyDetailsFor: (t) => `Key details about ${t}`,
    verifiedDetails: "Key points",
    factsRole: "Facts",
    summaryTitle: (t) => `Summary of ${t}`,
    summaryRole: "Summary",
    essentialSynthesis: "Key takeaway",
    sourceLabel: "Source: Wikipedia",
  },
  es: {
    overview: "Resumen",
    keyContext: "Contexto clave",
    keyFact: "Dato clave",
    closerLook: (t) => `Aspectos clave de ${t}`,
    detailRole: () => "Detalle",
    essentialFacts: (t) => `Repaso rápido de ${t}`,
    reviewRole: "Repaso",
    timelineTitle: "Cronología e hitos",
    timelineRole: "Crónica",
    timelineHeading: (t) => `Hitos clave de ${t}`,
    timelineSubtitle: "Fechas documentadas",
    verifiedFigures: "Cifras y datos verificados",
    measurementsFor: (t) => `Medidas citadas para ${t}`,
    additionalPoints: "Puntos clave adicionales",
    keyDetailsFor: (t) => `Detalles clave sobre ${t}`,
    verifiedDetails: "Puntos clave",
    factsRole: "Datos",
    summaryTitle: (t) => `Síntesis de ${t}`,
    summaryRole: "Síntesis",
    essentialSynthesis: "Idea esencial",
    sourceLabel: "Fuente: Wikipedia",
  },
  fr: {
    overview: "Aperçu",
    keyContext: "Contexte clé",
    keyFact: "Fait clé",
    closerLook: (t) => `Aspects clés : ${t}`,
    detailRole: () => "Éclairage",
    essentialFacts: (t) => `Points essentiels : ${t}`,
    reviewRole: "Révision",
    timelineTitle: "Chronologie et repères",
    timelineRole: "Chronique",
    timelineHeading: (t) => `Repères clés de ${t}`,
    timelineSubtitle: "Événements documentés",
    verifiedFigures: "Chiffres et faits vérifiés",
    measurementsFor: (t) => `Données citées pour ${t}`,
    additionalPoints: "Points complémentaires",
    keyDetailsFor: (t) => `Points clés sur ${t}`,
    verifiedDetails: "Points clés",
    factsRole: "Faits",
    summaryTitle: (t) => `Synthèse : ${t}`,
    summaryRole: "Synthèse",
    essentialSynthesis: "L'essentiel",
    sourceLabel: "Source : Wikipédia",
  },
  de: {
    overview: "Überblick",
    keyContext: "Kontext",
    keyFact: "Kernfakt",
    closerLook: (t) => `Wichtige Aspekte: ${t}`,
    detailRole: () => "Einblick",
    essentialFacts: (t) => `Kurzüberblick: ${t}`,
    reviewRole: "Überblick",
    timelineTitle: "Zeitstrahl & Meilensteine",
    timelineRole: "Chronik",
    timelineHeading: (t) => `Wichtige Stationen: ${t}`,
    timelineSubtitle: "Belegte Ereignisse",
    verifiedFigures: "Belegte Zahlen & Fakten",
    measurementsFor: (t) => `Angaben zu ${t}`,
    additionalPoints: "Weitere Fakten",
    keyDetailsFor: (t) => `Wichtige Details zu ${t}`,
    verifiedDetails: "Kernpunkte",
    factsRole: "Fakten",
    summaryTitle: (t) => `Zusammenfassung: ${t}`,
    summaryRole: "Fazit",
    essentialSynthesis: "Das Wichtigste",
    sourceLabel: "Quelle: Wikipedia",
  },
  hi: {
    overview: "परिचय",
    keyContext: "मुख्य संदर्भ",
    keyFact: "मुख्य तथ्य",
    closerLook: (t) => `${t} के प्रमुख पहलू`,
    detailRole: () => "दृष्टिकोण",
    essentialFacts: (t) => `${t} का संक्षिप्त सार`,
    reviewRole: "समीक्षा",
    timelineTitle: "समयरेखा और पड़ाव",
    timelineRole: "इतिहास",
    timelineHeading: (t) => `${t} के प्रमुख पड़ाव`,
    timelineSubtitle: "दर्ज ऐतिहासिक घटनाएँ",
    verifiedFigures: "सत्यापित आँकड़े और तथ्य",
    measurementsFor: (t) => `${t} से जुड़े तथ्य`,
    additionalPoints: "अतिरिक्त मुख्य बिंदु",
    keyDetailsFor: (t) => `${t} के बारे में मुख्य विवरण`,
    verifiedDetails: "मुख्य बिंदु",
    factsRole: "तथ्य",
    summaryTitle: (t) => `सारांश: ${t}`,
    summaryRole: "सारांश",
    essentialSynthesis: "मुख्य सार",
    sourceLabel: "स्रोत: विकिपीडिया",
  },
  ja: {
    overview: "概要",
    keyContext: "基本背景",
    keyFact: "重要な事実",
    closerLook: (t) => `${t}の主な特徴`,
    detailRole: () => "ポイント",
    essentialFacts: (t) => `${t}のおさらい`,
    reviewRole: "おさらい",
    timelineTitle: "年表と出来事",
    timelineRole: "年表",
    timelineHeading: (t) => `${t}の主な出来事`,
    timelineSubtitle: "記録された歴史",
    verifiedFigures: "確認された数値と事実",
    measurementsFor: (t) => `${t}に関するデータ`,
    additionalPoints: "追加のポイント",
    keyDetailsFor: (t) => `${t}の主な特徴`,
    verifiedDetails: "要点",
    factsRole: "事実",
    summaryTitle: (t) => `まとめ: ${t}`,
    summaryRole: "まとめ",
    essentialSynthesis: "要点",
    sourceLabel: "出典: Wikipedia",
  },
};

export function extractQueryKeywords(topic: string): string[] {
  const cleaned = topic
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}\s-]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();

  // Japanese/Chinese scripts without spaces should return the whole clean query as a keyword
  if (/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u.test(cleaned) && !cleaned.includes(" ")) {
    return cleaned.length >= 2 ? [cleaned] : [];
  }

  return cleaned
    .split(/\s+/)
    .map((t) => t.trim())
    .filter((t) => t.length >= 2 && !STOPWORDS.has(t));
}

export function buildSearchQueries(topic: string): string[] {
  const cleaned = topic
    .replace(/[?!.;:,()\[\]{}"'¿¡।。！？「」『』]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  const queries: string[] = [];

  const stripped = cleaned.replace(QUESTION_PREFIX_RE, "").replace(TRAILING_VERB_RE, "").trim();
  if (stripped.length >= 2) {
    queries.push(stripped);
  }
  if (cleaned.length >= 2 && cleaned.toLowerCase() !== stripped.toLowerCase()) {
    queries.push(cleaned);
  }

  const keywords = extractQueryKeywords(topic);
  if (keywords.length >= 2) {
    const compact = keywords.slice(0, 5).join(" ");
    if (!queries.some((q) => q.toLowerCase() === compact.toLowerCase())) {
      queries.push(compact);
    }
  }
  return queries;
}

function stripHtmlTags(input: string): string {
  return input
    .replace(/<[^>]+>/g, " ")
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;/g, "'")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&nbsp;/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function cleanWikiText(raw: string): string {
  return raw
    .replace(/\[\d+\]/g, "")
    .replace(/\[(?:citation needed|clarification needed|verify|note \d+|better source needed|要出典)\]/gi, "")
    // Strip empty or pronunciation-only parentheticals like "(; )", "( /.../; )", "(listen)"
    .replace(/\(\s*(?:listen\s*[,;:]?\s*)?(?:\/[^/]+\/\s*[,;:]?\s*)*[;,:\s—–-]*\)/gi, "")
    // Clean stray leading/trailing semicolons or commas inside parentheses like "(; DNA)" -> "(DNA)"
    .replace(/\(\s*[;,:—–-]+\s*([^)]+?)\s*\)/g, "($1)")
    .replace(/\(\s*([^)]+?)\s*[;,:\s—–-]+\)/g, "($1)")
    // Normalize bare spacing around punctuation
    .replace(/\s+([,.;:!?।。！？])/g, "$1")
    // Ensure a space after sentence-ending punctuation followed directly by a capital letter (e.g., "viruses.Whenever")
    .replace(/([a-z0-9)"’”])([.!?])([A-Z])/g, "$1$2 $3")
    .replace(/\s{2,}/g, " ")
    .trim();
}

export function splitFactualSentences(rawText: string, language: string = "en"): string[] {
  const lang = normalizeSupportedLanguage(language);
  const cleaned = cleanWikiText(rawText);
  if (!cleaned) return [];

  const sentinel = "\u0000";
  const protectedText = cleaned.replace(ABBREVIATIONS_RE, (match) => match.replace(/\./g, sentinel));

  let rough: string[];
  if (lang === "ja") {
    rough = protectedText.split(/(?<=[。！？])\s*/);
  } else if (lang === "hi") {
    rough = protectedText.split(/(?<=[।.!?])\s+/);
  } else {
    rough = protectedText.split(/(?<=[.!?])\s+(?=[\p{Lu}\p{N}"“‘«(¿¡])/u);
  }

  const minLen = lang === "ja" ? 16 : 30;
  const maxLen = lang === "ja" ? 260 : 420;
  const sentences: string[] = [];
  for (const part of rough) {
    const restored = part.replaceAll(sentinel, ".").trim();
    if (restored.length < minLen || restored.length > maxLen) continue;
    if (/^(?:see also|main article|further information|listen\b|véase también|voir aussi|siehe auch)/i.test(restored)) {
      continue;
    }
    sentences.push(restored);
  }
  return sentences;
}

export function parseWikipediaSections(
  extract: string,
  language: string = "en"
): {
  introSentences: string[];
  sections: VerifiedArticleSection[];
} {
  const lines = extract.split(/\r?\n/);
  const introBuffer: string[] = [];
  const rawSections: Array<{ heading: string; lines: string[] }> = [];
  let current: { heading: string; lines: string[] } | null = null;

  for (const line of lines) {
    const headingMatch = line.match(/^(={2,4})\s*(.+?)\s*\1\s*$/);
    if (headingMatch) {
      const heading = cleanWikiText(headingMatch[2] || "").replace(/=+$/g, "").trim();
      if (!heading || NOISE_SECTIONS.has(heading.toLowerCase())) {
        current = null;
        continue;
      }
      current = { heading, lines: [] };
      rawSections.push(current);
      continue;
    }

    const trimmed = line.trim();
    if (!trimmed) continue;
    if (current) {
      current.lines.push(trimmed);
    } else if (rawSections.length === 0) {
      introBuffer.push(trimmed);
    }
  }

  const introSentences = splitFactualSentences(introBuffer.join(" "), language);
  const sections: VerifiedArticleSection[] = [];
  for (const sec of rawSections) {
    const sentences = splitFactualSentences(sec.lines.join(" "), language);
    if (sentences.length > 0) {
      sections.push({
        heading: sec.heading.slice(0, 90),
        sentences,
      });
    }
  }

  return { introSentences, sections };
}

function tokenMatchesText(keyword: string, textLower: string): boolean {
  if (textLower.includes(keyword)) return true;
  if (keyword.length >= 4 && keyword.endsWith("es") && textLower.includes(keyword.slice(0, -2))) {
    return true;
  }
  if (keyword.length >= 4 && keyword.endsWith("s") && textLower.includes(keyword.slice(0, -1))) {
    return true;
  }
  if (keyword.length >= 6 && keyword.endsWith("ing") && textLower.includes(keyword.slice(0, -3))) {
    return true;
  }
  return false;
}

interface SearchHit {
  pageid: number;
  title: string;
  snippet: string;
  score: number;
  matchedKeywords: number;
}

async function wikipediaGetJson(
  params: Record<string, string>,
  language: SupportedLanguage = "en"
): Promise<Record<string, unknown>> {
  const url = new URL(getWikipediaEndpoint(language));
  for (const [k, v] of Object.entries(params)) {
    url.searchParams.set(k, v);
  }
  url.searchParams.set("format", "json");
  url.searchParams.set("utf8", "1");

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 9000);
  try {
    const res = await fetch(url.toString(), {
      method: "GET",
      headers: {
        "User-Agent": USER_AGENT,
        Accept: "application/json",
      },
      signal: controller.signal,
      cache: "no-store",
    });
    if (!res.ok) {
      throw new KnowledgeSourceError(`Reference source returned status ${res.status}.`);
    }
    return (await res.json()) as Record<string, unknown>;
  } catch (err) {
    if (err instanceof KnowledgeSourceError) throw err;
    throw new KnowledgeSourceError("Could not reach the factual reference source right now.");
  } finally {
    clearTimeout(timer);
  }
}

export async function fetchVerifiedKnowledgeArticle(
  topic: string,
  language: string = "en"
): Promise<VerifiedKnowledgeArticle> {
  const lang = normalizeSupportedLanguage(language);
  const keywords = extractQueryKeywords(topic);
  const queries = buildSearchQueries(topic);
  if (queries.length === 0) {
    throw new KnowledgeNotFoundError(
      `No verified factual article was found for "${topic}". Please enter a clearer topic or question.`
    );
  }

  const candidateMap = new Map<number, SearchHit>();

  for (let qi = 0; qi < queries.length; qi++) {
    const q = queries[qi];
    const searchData = await wikipediaGetJson(
      {
        action: "query",
        list: "search",
        srsearch: q,
        srlimit: "6",
      },
      lang
    );
    const queryObj = searchData.query as { search?: Array<Record<string, unknown>> } | undefined;
    const rawHits = Array.isArray(queryObj?.search) ? queryObj!.search : [];

    for (let idx = 0; idx < rawHits.length; idx++) {
      const hit = rawHits[idx];
      const pageid = Number(hit.pageid);
      const title = String(hit.title || "").trim();
      const snippet = stripHtmlTags(String(hit.snippet || ""));
      if (!Number.isInteger(pageid) || pageid <= 0 || !title) continue;

      const titleLower = title.toLowerCase();
      const combinedLower = `${titleLower} ${snippet.toLowerCase()}`;
      let score = 20 - idx * 2 - qi * 1.5;
      let matchedKeywords = 0;

      for (const kw of keywords) {
        if (tokenMatchesText(kw, titleLower)) {
          score += 10;
          matchedKeywords += 1;
        } else if (tokenMatchesText(kw, combinedLower)) {
          score += 4;
          matchedKeywords += 1;
        }
      }

      if (titleLower === q.toLowerCase() || titleLower === topic.trim().toLowerCase()) {
        score += 30;
      }

      if (
        titleLower.includes("(disambiguation)") ||
        titleLower.includes("(desambiguación)") ||
        titleLower.includes("(homonymie)") ||
        titleLower.includes("(begriffsklärung)") ||
        titleLower.includes("(बहुविकल्पी)") ||
        titleLower.includes("(曖昧さ回避)") ||
        titleLower.startsWith("list of ")
      ) {
        score -= 40;
      }
      if (/\(film\)|\(song\)|\(album\)|\(tv series\)|\(video game\)/i.test(titleLower)) {
        const wantsMedia = /(movie|film|song|album|show|series|game|band|novel|book)/i.test(topic);
        if (!wantsMedia) score -= 18;
      }

      const prev = candidateMap.get(pageid);
      if (!prev || score > prev.score) {
        candidateMap.set(pageid, { pageid, title, snippet, score, matchedKeywords });
      }
    }

    const bestSoFar = Array.from(candidateMap.values()).sort((a, b) => b.score - a.score)[0];
    if (qi === 0 && bestSoFar && bestSoFar.score >= 30) {
      break;
    }
  }

  let ranked = Array.from(candidateMap.values()).sort((a, b) => b.score - a.score);
  const queryNorm = queries[0].toLowerCase();
  const hasExactLocalTitle =
    ranked.length > 0 &&
    (ranked[0].title.toLowerCase() === queryNorm ||
      ranked[0].title.toLowerCase() === topic.trim().toLowerCase());

  // When searching in a non-English edition with a non-exact local hit (e.g. typing "black hole" in Spanish/French/German),
  // resolve the canonical article through English Wikipedia langlinks so we get "Agujero negro" / "Trou noir" / "Schwarzes Loch"
  // instead of a foreign song title like "Black Hole Sun".
  if (lang !== "en" && !hasExactLocalTitle) {
    try {
      const enSearch = await wikipediaGetJson(
        {
          action: "query",
          list: "search",
          srsearch: queries[0],
          srlimit: "3",
        },
        "en"
      );
      const enHits = ((enSearch.query as { search?: Array<{ pageid: number; title: string }> })?.search) || [];
      const strongEnHit = enHits.find(
        (h) =>
          h.title.toLowerCase() === queryNorm ||
          h.title.toLowerCase() === topic.trim().toLowerCase()
      );
      if (strongEnHit || ranked.length === 0 || (keywords.length > 0 && ranked[0].matchedKeywords === 0)) {
        const targetEn = strongEnHit || enHits[0];
        if (targetEn) {
          const llData = await wikipediaGetJson(
            {
              action: "query",
              prop: "langlinks",
              lllang: lang,
              lllimit: "1",
              redirects: "1",
              pageids: String(targetEn.pageid),
            },
            "en"
          );
          const enPages = (llData.query as { pages?: Record<string, Record<string, unknown>> })?.pages;
          const enPage = enPages ? enPages[String(targetEn.pageid)] : undefined;
          const langlinks = enPage?.langlinks as Array<{ "*": string }> | undefined;
          const localizedTitle = langlinks?.[0]?.["*"];
          if (localizedTitle && localizedTitle.toLowerCase() !== topic.trim().toLowerCase()) {
            return fetchVerifiedKnowledgeArticle(localizedTitle, lang);
          }
        }
      }
    } catch {
      // Fall through to local hits
    }
  }

  if (ranked.length === 0) {
    throw new KnowledgeNotFoundError(
      `No verified factual article was found for "${topic}". Try using simpler or more specific terms.`
    );
  }

  // Only require strict keyword overlap if query shares script with the edition or has ASCII keywords
  const isCrossScript = lang === "hi" || lang === "ja";
  if (keywords.length > 0 && ranked[0].matchedKeywords === 0 && !isCrossScript) {
    throw new KnowledgeNotFoundError(
      `No verified factual article matched "${topic}". Try rephrasing with a specific concept or subject.`
    );
  }
  if (ranked[0].matchedKeywords === 0 && isCrossScript) {
    // Require exact search relevance from Wikipedia itself only if there are hits
    ranked = ranked.slice(0, 2);
  }

  const origin = getWikipediaOrigin(lang);
  for (const candidate of ranked.slice(0, 4)) {
    const pageData = await wikipediaGetJson(
      {
        action: "query",
        prop: "extracts|info",
        inprop: "url",
        explaintext: "1",
        exsectionformat: "plain",
        redirects: "1",
        pageids: String(candidate.pageid),
      },
      lang
    );

    const pagesObj = (pageData.query as { pages?: Record<string, Record<string, unknown>> } | undefined)
      ?.pages;
    const page = pagesObj ? pagesObj[String(candidate.pageid)] : undefined;
    if (!page || "missing" in page) continue;

    const title = String(page.title || candidate.title).trim();
    const extract = String(page.extract || "").trim();
    const url =
      typeof page.fullurl === "string" && page.fullurl.startsWith(origin)
        ? page.fullurl
        : `${origin}wiki/${encodeURIComponent(title.replace(/\s+/g, "_"))}`;

    const minExtractLen = lang === "ja" ? 180 : 280;
    if (extract.length < minExtractLen) continue;
    if (/^\s*[^\n]{0,120}\bmay refer to:\s*$/im.test(extract.slice(0, 400))) continue;

    const { introSentences, sections } = parseWikipediaSections(extract, lang);
    const allSentences = [
      ...introSentences,
      ...sections.flatMap((s) => s.sentences),
    ];
    if (allSentences.length < 3) continue;

    if (keywords.length > 0 && !isCrossScript) {
      const checkLower = `${title.toLowerCase()} ${introSentences.slice(0, 4).join(" ").toLowerCase()}`;
      const hits = keywords.filter((kw) => tokenMatchesText(kw, checkLower)).length;
      if (hits === 0) continue;
    }

    const rawExcerpt = allSentences.slice(0, 40).join(" ").slice(0, 5200);
    return {
      pageId: candidate.pageid,
      title,
      url,
      language: lang,
      introSentences,
      sections,
      allSentences,
      rawExcerpt,
    };
  }

  throw new KnowledgeNotFoundError(
    `No detailed factual article was found for "${topic}". Try a slightly more specific topic name.`
  );
}

function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function countWholeTermMatches(text: string, terms: string[]): number {
  let hits = 0;
  for (const term of terms) {
    const clean = term.trim().toLowerCase();
    if (!clean) continue;
    const isAscii = /^[a-z0-9\s-]+$/i.test(clean);
    if (isAscii) {
      const re = new RegExp(`\\b${escapeRegex(clean)}\\b`, "i");
      if (re.test(text)) hits += 1;
    } else if (text.includes(clean)) {
      hits += 1;
    }
  }
  return hits;
}

export function inferSubjectFromArticle(
  topic: string,
  article: VerifiedKnowledgeArticle,
  explicitInterests: string[] = []
): string {
  const titleText = `${topic} ${article.title}`.toLowerCase();
  const bodyText = article.introSentences.slice(0, 6).join(" ").toLowerCase();

  const categories: Array<{ name: string; terms: string[] }> = [
    {
      name: "Politics & Society",
      terms: [
        "prime minister", "chief minister", "president", "politician", "politics", "parliament",
        "election", "elections", "minister", "government", "governance", "political party",
        "bharatiya janata", "congress party", "senate", "democracy", "democratic", "constitution",
        "diplomacy", "foreign policy", "cabinet", "legislative", "legislature", "governor",
        "mayor", "chancellor", "member of parliament", "política", "gobierno", "politique",
        "politik", "राजनीति", "प्रधानमंत्री", "सरकार", "政治", "首相",
      ],
    },
    {
      name: "Physics",
      terms: [
        "black hole", "agujero negro", "trou noir", "schwarzes loch", "कृष्ण विवर", "ブラックホール",
        "galaxy", "galaxia", "star", "stars", "planet", "planets", "supernova", "cosmos",
        "astronomy", "astrophysics", "nebula", "orbit", "telescope", "quantum", "relativity",
        "gravity", "gravitational", "thermodynamics", "electron", "proton", "photon", "physics",
        "física", "physique", "physik", "magnetic field", "radiation", "electromagnetic",
        "wavelength", "spacetime", "neutron star", "भौतिकी", "गुरुत्वाकर्षण", "物理学", "量子",
      ],
    },
    {
      name: "Artificial Intelligence",
      terms: [
        "artificial intelligence", "inteligencia artificial", "intelligence artificielle",
        "künstliche intelligenz", "人工知能", "कृत्रिम बुद्धि", "neural network", "neural networks",
        "machine learning", "backpropagation", "large language model", "deep learning",
        "gradient descent", "computer vision", "natural language processing", "reinforcement learning",
      ],
    },
    {
      name: "Computer Science",
      terms: [
        "algorithm", "algorithms", "algoritmo", "algorithme", "algorithmus", "computer science",
        "computing", "software", "programming", "database", "operating system", "cryptography",
        "processor", "cpu", "hash table", "encryption", "network protocol", "compiler",
        "binary", "data structure", "distributed system", "cybersecurity", "コンピュータ", "アルゴリズム",
      ],
    },
    {
      name: "Biology",
      terms: [
        "dna", "adn", "rna", "gene", "genes", "genetics", "genetic", "genome", "protein",
        "proteins", "cell", "cells", "cellular", "biology", "biología", "biologie", "species",
        "evolution", "evolución", "évolution", "bacteria", "virus", "enzyme", "mitochondria",
        "photosynthesis", "fotosíntesis", "photosynthèse", "photosynthese", "bioluminescence",
        "ecosystem", "immune system", "organ", "organs", "vaccine", "neuron", "neurons",
        "mammal", "mammals", "organism", "organisms", "chlorophyll", "botany", "zoology",
        "光合成", "細胞", "जीव विज्ञान", "प्रकाश-संश्लेषण",
      ],
    },
    {
      name: "Mathematics",
      terms: [
        "theorem", "teorema", "théorème", "calculus", "matrix", "prime number", "número primo",
        "probability", "probabilidad", "statistics", "geometry", "algebra", "equation",
        "bayes", "topology", "mathematics", "matemática", "mathématique", "mathematik",
        "integer", "fibonacci", "polynomial", "differential equation", "数学", "定理", "गणित",
      ],
    },
    {
      name: "Economics",
      terms: [
        "economy", "economics", "economía", "économie", "wirtschaft", "inflation", "inflación",
        "gdp", "central bank", "monetary policy", "fiscal policy", "supply and demand",
        "macroeconomics", "microeconomics", "capitalism", "interest rate", "game theory",
        "economic growth", "stock market", "tariff", "tariffs", "経済", "अर्थशास्त्र",
      ],
    },
    {
      name: "Psychology",
      terms: [
        "psychology", "psicología", "psychologie", "cognitive", "memory", "perception",
        "emotion", "emotions", "behaviour", "behavior", "personality", "depression",
        "anxiety", "habit", "cognitive bias", "conditioning", "dissonance", "mental health",
        "psychotherapy", "心理学", "मनोविज्ञान",
      ],
    },
    {
      name: "History",
      terms: [
        "empire", "imperio", "dynasty", "revolution", "revolución", "révolution", "treaty",
        "ancient", "medieval", "civilization", "renaissance", "printing press", "imprenta",
        "monarch", "kingdom", "world war", "colonial", "archaeology", "historical",
        "歴史", "帝国", "इतिहास",
      ],
    },
    {
      name: "Philosophy",
      terms: [
        "philosophy", "filosofía", "philosophie", "ethics", "ética", "epistemology",
        "metaphysics", "logic", "morality", "aristotle", "plato", "kant", "descartes",
        "rawls", "popper", "existentialism", "utilitarianism", "stoicism", "哲学", "दर्शनशास्त्र",
      ],
    },
    {
      name: "Business",
      terms: [
        "company", "corporation", "startup", "brand", "marketing", "management",
        "business strategy", "entrepreneur", "venture capital", "enterprise", "empresa",
        "entreprise", "unternehmen", "retail", "revenue",
      ],
    },
    {
      name: "Arts & Culture",
      terms: [
        "fashion", "music", "cinema", "film", "literature", "novel", "painting", "sculpture",
        "architecture", "theater", "theatre", "poetry", "artist", "composer", "designer",
        "couture", "textile", "clothing", "photography", "dance", "opera", "museum",
        "फ़ैशन", "ファッション", "mode", "moda",
      ],
    },
  ];

  let bestCategory = "";
  let bestScore = 0;

  for (const cat of categories) {
    const titleHits = countWholeTermMatches(titleText, cat.terms);
    const bodyHits = countWholeTermMatches(bodyText, cat.terms);
    const score = titleHits * 4 + bodyHits;
    if (score > bestScore) {
      bestScore = score;
      bestCategory = cat.name;
    }
  }

  if (bestScore >= 2 && bestCategory) {
    return bestCategory;
  }

  for (const interest of explicitInterests) {
    const clean = interest.trim();
    if (clean.length >= 2 && countWholeTermMatches(`${titleText} ${bodyText}`, [clean]) > 0) {
      return clean.charAt(0).toUpperCase() + clean.slice(1);
    }
  }

  return "General Knowledge";
}

function estimateReadSeconds(wordCount: number, blocks: ContentBlock[]): number {
  const base = Math.round((wordCount / 185) * 60);
  const visualBonus = blocks.reduce((sum, b) => {
    if (b.type === "timeline" || b.type === "comparison" || b.type === "grid") return sum + 10;
    if (b.type === "unordered_list" || b.type === "ordered_list") return sum + 6;
    return sum;
  }, 0);
  return Math.max(20, base + visualBonus);
}

function extractChronologicalEvents(
  sentences: string[]
): Array<{ marker: string; title: string; detail: string }> {
  const events: Array<{ marker: string; title: string; detail: string }> = [];
  const seenYears = new Set<string>();
  const yearRe = /(1[0-9]{3}|20[0-2][0-9])/;

  for (const sentence of sentences) {
    const match = sentence.match(yearRe);
    if (!match) continue;
    const marker = match[1].trim();
    if (seenYears.has(marker)) continue;
    seenYears.add(marker);
    const shortTitle =
      sentence.includes(" ")
        ? `${sentence.split(/\s+/).slice(0, 6).join(" ").replace(/[,.;:]+$/, "")}...`
        : `${sentence.slice(0, 26)}...`;
    events.push({
      marker,
      title: shortTitle,
      detail: sentence,
    });
    if (events.length >= 4) break;
  }

  return events.sort((a, b) => (parseInt(a.marker, 10) || 0) - (parseInt(b.marker, 10) || 0));
}

function extractQuantitativeSentences(sentences: string[]): string[] {
  const metricRe =
    /\d+(?:[.,]\d+)?\s*(?:%|percent|por ciento|pour cent|prozent|kilometers?|km|meters?|m\b|miles?|light-years?|años|years?|ans|jahre|seconds?|minutes?|hours?|days?|degrees?|°C|°F|K\b|kelvin|watts?|joules?|kg|kilograms?|grams?|million|millón|billion|trillion|倍|年|万|億)/i;

  const picked: string[] = [];
  const seen = new Set<string>();
  for (const s of sentences) {
    if (!metricRe.test(s)) continue;
    const key = s.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    picked.push(s);
    if (picked.length >= 5) break;
  }
  return picked;
}

function dedupeSentences(sentences: string[]): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  for (const s of sentences) {
    const key = s.toLowerCase().slice(0, 90);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(s);
  }
  return out;
}

function trimToConcise(text: string, maxChars: number): string {
  const clean = text.replace(/\s+/g, " ").trim();
  if (clean.length <= maxChars) return clean;
  const sliced = clean.slice(0, maxChars - 1);
  // Prefer ending at a clean punctuation mark inside the last third
  const punctIdx = Math.max(
    sliced.lastIndexOf(". "),
    sliced.lastIndexOf("। "),
    sliced.lastIndexOf("。"),
    sliced.lastIndexOf("; ")
  );
  if (punctIdx > maxChars * 0.55) {
    return sliced.slice(0, punctIdx + 1).trim();
  }
  const spaceIdx = sliced.lastIndexOf(" ");
  if (spaceIdx > maxChars * 0.6) {
    return `${sliced.slice(0, spaceIdx).replace(/[,:;—–-]+$/, "").trim()}…`;
  }
  return `${sliced.trim()}…`;
}

const CONTEXT_FACET_HEADINGS: Array<{
  re: RegExp;
  titles: Record<SupportedLanguage, string>;
  role: Record<SupportedLanguage, string>;
}> = [
  {
    re: /chemical|reaction|enzyme|molecule|oxygen|protein|compound|reacci[oó]n|mol[eé]cul|r[eé]action|chemisch|रासायनिक|化学/i,
    titles: {
      en: "Chemistry behind the process",
      es: "La química del proceso",
      fr: "La chimie du phénomène",
      de: "Die Chemie dahinter",
      hi: "प्रक्रिया के पीछे का रसायन",
      ja: "反応のしくみ",
    },
    role: { en: "Mechanism", es: "Mecanismo", fr: "Mécanisme", de: "Mechanismus", hi: "कार्यप्रणाली", ja: "仕組み" },
  },
  {
    re: /ocean|marine|sea|deep-sea|water|fish|bacteria|jellyfish|firefl|algae|fungus|species|organism|habitat|oc[eé]ano|marino|esp[eè]ce|oc[eé]an|meer|organismus|समुद्र|जीव|海洋|生物/i,
    titles: {
      en: "Where it appears in nature",
      es: "Dónde aparece en la naturaleza",
      fr: "Où l'observer dans la nature",
      de: "Vorkommen in der Natur",
      hi: "प्रकृति में कहाँ पाया जाता है",
      ja: "自然界での分布",
    },
    role: { en: "In Nature", es: "Naturaleza", fr: "Nature", de: "Natur", hi: "प्रकृति", ja: "自然界" },
  },
  {
    re: /used|use\b|application|medical|research|imaging|technology|engineer|sensor|marker|diagnos|aplicaci[oó]n|m[eé]dic|technologie|anwendung|उपयोग|प्रौद्योगिकी|応用/i,
    titles: {
      en: "Real-world applications",
      es: "Aplicaciones prácticas",
      fr: "Applications concrètes",
      de: "Praktische Anwendungen",
      hi: "व्यावहारिक उपयोग",
      ja: "実社会での応用",
    },
    role: { en: "Uses", es: "Usos", fr: "Usages", de: "Nutzen", hi: "उपयोग", ja: "応用" },
  },
  {
    re: /evolv|adapt|surviv|predator|prey|camouflag|mating|attract|defens|signal|communicat|evoluci[oó]n|adaptaci[oó]n|[eé]volution|anpassung|विकास|अनुकूलन|進化/i,
    titles: {
      en: "Why it evolved",
      es: "Por qué evolucionó",
      fr: "Rôle évolutif",
      de: "Evolutionärer Vorteil",
      hi: "विकास और अनुकूलन",
      ja: "進化の理由",
    },
    role: { en: "Evolution", es: "Evolución", fr: "Évolution", de: "Evolution", hi: "विकास", ja: "進化" },
  },
  {
    re: /histor|ancient|century|discover|first|observed|documented|pioneer|named|greek|latin|siglo|descubr|si[eè]cle|jahrhundert|entdeck|इतिहास|खोज|歴史|発見/i,
    titles: {
      en: "Discovery and history",
      es: "Descubrimiento e historia",
      fr: "Découverte et histoire",
      de: "Entdeckung & Geschichte",
      hi: "खोज और इतिहास",
      ja: "発見と歴史",
    },
    role: { en: "History", es: "Historia", fr: "Histoire", de: "Geschichte", hi: "इतिहास", ja: "歴史" },
  },
  {
    re: /energy|wave|photon|wavelength|color|colour|spectrum|blue|green|red|light|emit|glow|temperature|energ[ií]a|onda|luz|[eé]nergie|lumi[eè]re|energie|licht|ऊर्जा|प्रकाश|光|エネルギー/i,
    titles: {
      en: "Light, color, and energy",
      es: "Luz, color y energía",
      fr: "Lumière, couleur et énergie",
      de: "Licht, Farbe & Energie",
      hi: "प्रकाश, रंग और ऊर्जा",
      ja: "光・色・エネルギー",
    },
    role: { en: "Physics", es: "Física", fr: "Physique", de: "Physik", hi: "भौतिकी", ja: "物理" },
  },
  {
    re: /function|mechanism|process|works|causes|produces|generates|forms|creates|operates|mecanismo|proceso|fonctionne|funktioniert|प्रक्रिया|仕組み/i,
    titles: {
      en: "How the mechanism works",
      es: "Cómo funciona el mecanismo",
      fr: "Comment cela fonctionne",
      de: "So funktioniert der Prozess",
      hi: "यह कैसे काम करता है",
      ja: "主なメカニズム",
    },
    role: { en: "How It Works", es: "Funcionamiento", fr: "Fonctionnement", de: "Ablauf", hi: "प्रक्रिया", ja: "仕組み" },
  },
  {
    re: /structur|part|component|layer|cell|organ|system|type|form|category|class|estructura|componente|structure|aufbau|संरचना|構造/i,
    titles: {
      en: "Structure and key forms",
      es: "Estructura y tipos clave",
      fr: "Structure et formes clés",
      de: "Aufbau & Formen",
      hi: "संरचना और प्रकार",
      ja: "構造と主な種類",
    },
    role: { en: "Structure", es: "Estructura", fr: "Structure", de: "Aufbau", hi: "संरचना", ja: "構造" },
  },
  {
    re: /example|instance|such as|including|notable|famous|known|ejemplo|exemple|beispiel|उदाहरण|例/i,
    titles: {
      en: "Notable examples",
      es: "Ejemplos destacados",
      fr: "Exemples marquants",
      de: "Bekannte Beispiele",
      hi: "प्रमुख उदाहरण",
      ja: "代表的な例",
    },
    role: { en: "Examples", es: "Ejemplos", fr: "Exemples", de: "Beispiele", hi: "उदाहरण", ja: "例" },
  },
  {
    re: /limit|challenge|problem|risk|effect|impact|threat|debate|future|research|stud|impacto|risque|wirkung|प्रभाव|भविष्य|影響/i,
    titles: {
      en: "Impact and open questions",
      es: "Impacto y preguntas abiertas",
      fr: "Impact et enjeux ouverts",
      de: "Wirkung & offene Fragen",
      hi: "प्रभाव और शोध प्रश्न",
      ja: "影響と今後の課題",
    },
    role: { en: "Impact", es: "Impacto", fr: "Impact", de: "Wirkung", hi: "प्रभाव", ja: "影響" },
  },
];

const FALLBACK_CONCEPT_TITLES: Record<SupportedLanguage, Array<{ title: string; role: string }>> = {
  en: [
    { title: "What makes it distinct", role: "Concept" },
    { title: "Behind the phenomenon", role: "Insight" },
    { title: "Patterns worth noticing", role: "Observation" },
    { title: "Connections to know", role: "Context" },
    { title: "Deeper perspective", role: "Perspective" },
    { title: "The bigger picture", role: "Synthesis" },
  ],
  es: [
    { title: "Lo que lo hace único", role: "Concepto" },
    { title: "Detrás del fenómeno", role: "Enfoque" },
    { title: "Patrones clave", role: "Observación" },
    { title: "Conexiones importantes", role: "Contexto" },
    { title: "Una mirada más amplia", role: "Perspectiva" },
    { title: "La idea general", role: "Síntesis" },
  ],
  fr: [
    { title: "Ce qui le distingue", role: "Concept" },
    { title: "Au cœur du phénomène", role: "Éclairage" },
    { title: "Tendances à retenir", role: "Observation" },
    { title: "Liens essentiels", role: "Contexte" },
    { title: "Perspective approfondie", role: "Perspective" },
    { title: "Vue d'ensemble", role: "Synthèse" },
  ],
  de: [
    { title: "Was es besonders macht", role: "Konzept" },
    { title: "Hinter dem Phänomen", role: "Einblick" },
    { title: "Wichtige Muster", role: "Beobachtung" },
    { title: "Wesentliche Zusammenhänge", role: "Kontext" },
    { title: "Vertiefte Perspektive", role: "Perspektive" },
    { title: "Das große Ganze", role: "Überblick" },
  ],
  hi: [
    { title: "इसे खास क्या बनाता है", role: "अवधारणा" },
    { title: "घटना के पीछे की बात", role: "दृष्टिकोण" },
    { title: "ध्यान देने योग्य पैटर्न", role: "अवलोकन" },
    { title: "महत्वपूर्ण संबंध", role: "संदर्भ" },
    { title: "व्यापक दृष्टिकोण", role: "विश्लेषण" },
    { title: "बड़ी तस्वीर", role: "सार" },
  ],
  ja: [
    { title: "特徴的なポイント", role: "概念" },
    { title: "現象の背景", role: "解説" },
    { title: "注目すべき傾向", role: "観察" },
    { title: "押さえたい関連性", role: "背景" },
    { title: "より広い視点", role: "視点" },
    { title: "全体像をつかむ", role: "整理" },
  ],
};

function deriveContextualHeading(
  sentences: string[],
  lang: SupportedLanguage,
  usedTitles: Set<string>
): { title: string; role: string } {
  const joined = sentences.join(" ");

  for (const facet of CONTEXT_FACET_HEADINGS) {
    if (!facet.re.test(joined)) continue;
    const candidate = facet.titles[lang];
    const key = candidate.toLowerCase();
    if (!usedTitles.has(key)) {
      usedTitles.add(key);
      return { title: candidate, role: facet.role[lang] };
    }
  }

  // Try extracting a crisp subject phrase directly from the opening sentence (English/Latin scripts)
  const first = sentences[0] || "";
  if (lang === "en" || lang === "es" || lang === "fr" || lang === "de") {
    const clause = first
      .split(/\b(?:is|are|was|were|can|occurs?|involves?|uses?|refers?|means?|helps?|allows?|es|son|est|sont|ist|sind)\b/i)[0]
      ?.replace(/^[,;:\s]+|[,;:\s.]+$/g, "")
      .replace(/^(?:in addition|however|for example|also|furthermore|moreover|meanwhile|consequently|therefore|sin embargo|además|par exemple|jedoch|außerdem)\s*,?\s*/i, "")
      .trim();
    if (clause && clause.length >= 10 && clause.length <= 44 && !/\d{4}/.test(clause)) {
      const words = clause.split(/\s+/);
      if (words.length >= 2 && words.length <= 6) {
        const cleanTitle = clause.charAt(0).toUpperCase() + clause.slice(1);
        const key = cleanTitle.toLowerCase();
        if (!usedTitles.has(key)) {
          usedTitles.add(key);
          return { title: cleanTitle, role: words.slice(0, 2).join(" ") };
        }
      }
    }
  }

  // Clean non-numbered thematic fallback
  const fallbacks = FALLBACK_CONCEPT_TITLES[lang];
  for (const item of fallbacks) {
    const key = item.title.toLowerCase();
    if (!usedTitles.has(key)) {
      usedTitles.add(key);
      return item;
    }
  }

  const last = fallbacks[usedTitles.size % fallbacks.length];
  return last;
}

export function buildVerifiedFactCarousel(params: {
  carouselId: string;
  topic: string;
  subject: string;
  difficulty: "beginner" | "intermediate" | "advanced";
  preferredLength: "concise" | "balanced" | "deep";
  language: string;
  article: VerifiedKnowledgeArticle;
  resolvePalette: (category: string, fallbackIndex?: number) => PaletteId;
}): KnowledgeCarousel {
  const {
    carouselId,
    topic,
    subject,
    difficulty,
    preferredLength,
    language,
    article,
    resolvePalette,
  } = params;

  const lang = normalizeSupportedLanguage(language);
  const L = CAROUSEL_LABELS[lang];

  const basePalette = resolvePalette(subject, 0);
  const altPalette = resolvePalette(subject, 2);
  const thirdPalette = resolvePalette(subject, 5);

  const uniqueAll = dedupeSentences(article.allSentences);
  const intro = article.introSentences.length > 0 ? article.introSentences : uniqueAll.slice(0, 4);

  const usedKeys = new Set<string>();
  const markUsed = (list: string[]) => {
    for (const s of list) usedKeys.add(s.toLowerCase().slice(0, 90));
  };
  const takeFresh = (candidates: string[], maxCount: number): string[] => {
    const picked: string[] = [];
    for (const s of candidates) {
      const k = s.toLowerCase().slice(0, 90);
      if (usedKeys.has(k)) continue;
      usedKeys.add(k);
      picked.push(s);
      if (picked.length >= maxCount) break;
    }
    return picked;
  };

  // Keep every flashcard crisp and scannable so the entire card fits inside a single screen
  const targetSentencesPerCard = preferredLength === "concise" ? 2 : 3;
  const maxItemChars = preferredLength === "concise" ? 135 : 155;
  const usedTitles = new Set<string>([article.title.toLowerCase()]);

  const card1Sentences = intro
    .slice(0, 2)
    .map((s) => trimToConcise(s, 175));
  markUsed(intro.slice(0, 2));

  const middleDrafts: Array<{
    title: string;
    role: string;
    sentences: string[];
    palette: PaletteId;
    composition: CompositionMode;
    blocks?: ContentBlock[];
  }> = [];

  const introRemainder = takeFresh(intro, targetSentencesPerCard);
  if (introRemainder.length >= 2) {
    const ctxTitle = `${L.keyContext}: ${article.title}`;
    usedTitles.add(ctxTitle.toLowerCase());
    middleDrafts.push({
      title: L.keyContext,
      role: L.keyContext,
      sentences: introRemainder.map((s) => trimToConcise(s, maxItemChars)),
      palette: altPalette,
      composition: "editorial",
    });
    usedTitles.add(L.keyContext.toLowerCase());
  }

  for (const sec of article.sections) {
    if (middleDrafts.length >= 7) break;
    const fresh = takeFresh(sec.sentences, targetSentencesPerCard);
    if (fresh.length === 0) continue;
    const cleanHeading = sec.heading.replace(/\s*\(\d+\)\s*$/, "").trim();
    const headingKey = cleanHeading.toLowerCase();
    const finalHeading = usedTitles.has(headingKey)
      ? deriveContextualHeading(fresh, lang, usedTitles)
      : { title: cleanHeading, role: cleanHeading.slice(0, 28) };
    usedTitles.add(finalHeading.title.toLowerCase());
    middleDrafts.push({
      title: finalHeading.title,
      role: finalHeading.role,
      sentences: fresh.map((s) => trimToConcise(s, maxItemChars)),
      palette: middleDrafts.length % 2 === 0 ? basePalette : altPalette,
      composition: middleDrafts.length % 3 === 1 ? "split_feature" : "editorial",
    });
  }

  let chunkCursor = 0;
  while (middleDrafts.length < 7) {
    const remaining = takeFresh(uniqueAll, targetSentencesPerCard);
    if (remaining.length === 0) break;
    const derived = deriveContextualHeading(remaining, lang, usedTitles);
    middleDrafts.push({
      title: derived.title,
      role: derived.role,
      sentences: remaining.map((s) => trimToConcise(s, maxItemChars)),
      palette: chunkCursor % 2 === 0 ? basePalette : thirdPalette,
      composition: "editorial",
    });
    chunkCursor += 1;
  }

  let recycleIdx = 0;
  while (middleDrafts.length < 7 && uniqueAll.length > 0) {
    const start = (recycleIdx * 2) % uniqueAll.length;
    const slice = [
      uniqueAll[start],
      uniqueAll[(start + 1) % uniqueAll.length],
    ].filter((v, i, arr) => arr.indexOf(v) === i);
    const derived = deriveContextualHeading(slice, lang, usedTitles);
    middleDrafts.push({
      title: derived.title,
      role: derived.role,
      sentences: slice.map((s) => trimToConcise(s, maxItemChars)),
      palette: recycleIdx % 2 === 0 ? altPalette : thirdPalette,
      composition: "editorial",
    });
    recycleIdx += 1;
  }

  const datedEvents = extractChronologicalEvents(uniqueAll)
    .slice(0, 3)
    .map((e) => ({ ...e, detail: trimToConcise(e.detail, 110) }));
  if (datedEvents.length >= 3 && middleDrafts.length >= 3) {
    const timelineSlot = middleDrafts.findIndex((d) =>
      /history|origin|discover|develop|early|timeline|historia|histoire|geschichte|इतिहास|歴史/i.test(
        d.title
      )
    );
    const targetIdx = timelineSlot >= 0 ? timelineSlot : 2;
    middleDrafts[targetIdx] = {
      title: L.timelineTitle,
      role: L.timelineRole,
      sentences: datedEvents.map((e) => e.detail),
      palette: altPalette,
      composition: "chronicle",
      blocks: [
        { type: "heading", text: L.timelineHeading(article.title) },
        {
          type: "timeline",
          title: L.timelineSubtitle,
          events: datedEvents,
        },
      ],
    };
  }

  const quantSentences = extractQuantitativeSentences(uniqueAll);
  const card9Blocks: ContentBlock[] =
    quantSentences.length >= 2
      ? [
          { type: "heading", text: L.verifiedFigures },
          {
            type: "unordered_list",
            title: L.measurementsFor(article.title),
            items: quantSentences.slice(0, 3).map((s) => trimToConcise(s, 140)),
          },
        ]
      : [
          { type: "heading", text: L.additionalPoints },
          {
            type: "unordered_list",
            title: L.keyDetailsFor(article.title),
            items: uniqueAll.slice(-3).map((s) => trimToConcise(s, 140)),
          },
        ];

  const summaryLead = trimToConcise(intro[0] || uniqueAll[0] || article.title, 260);
  // Keep attribution crisp with NO unbreakable raw URL that would trigger horizontal scrolling
  const sourceNote = `${L.sourceLabel} — "${article.title}"`;

  const allDrafts: Array<{
    title: string;
    role: string;
    palette: PaletteId;
    composition: CompositionMode;
    blocks: ContentBlock[];
  }> = [
    {
      title: article.title,
      role: L.overview,
      palette: basePalette,
      composition: "editorial",
      blocks: [
        { type: "heading", eyebrow: subject, text: article.title },
        { type: "paragraph", text: card1Sentences[0] || trimToConcise(uniqueAll[0] || "", 180) },
        ...(card1Sentences.length > 1
          ? [
              {
                type: "highlight" as const,
                label: L.keyFact,
                text: card1Sentences[1],
              },
            ]
          : []),
      ],
    },
    ...middleDrafts.slice(0, 7).map((d, idx) => {
      if (d.blocks) {
        return {
          title: d.title,
          role: d.role,
          palette: d.palette,
          composition: d.composition,
          blocks: d.blocks,
        };
      }

      const blocks: ContentBlock[] =
        idx % 3 === 1 && d.sentences.length >= 2
          ? [
              { type: "heading", text: d.title },
              {
                type: "ordered_list",
                items: d.sentences.slice(0, 3),
              },
            ]
          : idx % 3 === 2 && d.sentences.length >= 2
          ? [
              { type: "heading", text: d.title },
              { type: "paragraph", text: d.sentences[0] },
              {
                type: "highlight",
                label: L.keyFact,
                text: d.sentences[1],
              },
            ]
          : [
              { type: "heading", text: d.title },
              {
                type: "unordered_list",
                title: d.sentences.length > 1 ? L.verifiedDetails : undefined,
                items: d.sentences.slice(0, 3),
              },
            ];

      return {
        title: d.title,
        role: d.role,
        palette: d.palette,
        composition: d.composition,
        blocks,
      };
    }),
    {
      title: quantSentences.length >= 2 ? L.verifiedFigures : L.additionalPoints,
      role: L.factsRole,
      palette: thirdPalette,
      composition: "data_brief",
      blocks: card9Blocks,
    },
    {
      title: L.summaryTitle(article.title),
      role: L.summaryRole,
      palette: basePalette,
      composition: "theorem_sheet",
      blocks: [
        { type: "heading", text: L.summaryTitle(article.title) },
        {
          type: "summary",
          title: L.essentialSynthesis,
          text: summaryLead,
        },
        {
          type: "paragraph",
          text: sourceNote,
        },
      ],
    },
  ];

  const pages: KnowledgePage[] = allDrafts.slice(0, 10).map((draft, idx) => {
    const plainText = JSON.stringify(draft.blocks);
    const wordCount = Math.max(20, Math.round(plainText.split(/\s+/).length * 0.72));
    return {
      page_index: idx,
      page_title: draft.title.slice(0, 140),
      pedagogical_role: draft.role.slice(0, 80),
      design: {
        palette: draft.palette,
        composition: draft.composition,
        heading_scale: idx === 0 ? "large" : "medium",
        density: "compact",
        accent_emphasis: idx === 0 || idx === 9 ? "vivid" : "editorial",
      },
      blocks: draft.blocks,
      word_count: wordCount,
      estimated_read_seconds: estimateReadSeconds(wordCount, draft.blocks),
    };
  });

  return KnowledgeCarouselSchema.parse({
    schema_version: 1,
    type: "carousel",
    carousel_id: carouselId,
    topic: topic.trim(),
    subject,
    difficulty,
    language: lang,
    pages,
    generation_model: `wikipedia-${lang}-verified-facts`,
    created_at: new Date().toISOString(),
  });
}

// --- Localized Discover seed queries for live multi-language Wikipedia feeds ---
const LOCALIZED_DISCOVER_SEEDS: Record<SupportedLanguage, Array<{ subject: string; query: string }>> = {
  en: [
    { subject: "Physics", query: "Black hole" },
    { subject: "Physics", query: "Quantum entanglement" },
    { subject: "Biology", query: "Bioluminescence" },
    { subject: "Biology", query: "Photosynthesis" },
    { subject: "History", query: "Library of Alexandria" },
    { subject: "History", query: "Printing press" },
    { subject: "Mathematics", query: "Fibonacci sequence" },
    { subject: "Mathematics", query: "Prime number" },
    { subject: "Economics", query: "Game theory" },
    { subject: "Psychology", query: "Cognitive dissonance" },
    { subject: "Philosophy", query: "Stoicism" },
    { subject: "Computer Science", query: "Cryptography" },
    { subject: "Artificial Intelligence", query: "Artificial neural network" },
    { subject: "Physics", query: "Superconductivity" },
    { subject: "Biology", query: "DNA" },
    { subject: "History", query: "Silk Road" },
    { subject: "Astronomy", query: "Neutron star" },
    { subject: "Psychology", query: "Sleep" },
  ],
  es: [
    { subject: "Physics", query: "Agujero negro" },
    { subject: "Physics", query: "Entrelazamiento cuántico" },
    { subject: "Biology", query: "Bioluminiscencia" },
    { subject: "Biology", query: "Fotosíntesis" },
    { subject: "History", query: "Biblioteca de Alejandría" },
    { subject: "History", query: "Imprenta" },
    { subject: "Mathematics", query: "Sucesión de Fibonacci" },
    { subject: "Mathematics", query: "Número primo" },
    { subject: "Economics", query: "Teoría de juegos" },
    { subject: "Psychology", query: "Disonancia cognitiva" },
    { subject: "Philosophy", query: "Estoicismo" },
    { subject: "Computer Science", query: "Criptografía" },
    { subject: "Artificial Intelligence", query: "Inteligencia artificial" },
    { subject: "Physics", query: "Relatividad general" },
    { subject: "Biology", query: "ADN" },
    { subject: "History", query: "Ruta de la seda" },
    { subject: "Physics", query: "Estrella de neutrones" },
    { subject: "Psychology", query: "Memoria humana" },
  ],
  fr: [
    { subject: "Physics", query: "Trou noir" },
    { subject: "Physics", query: "Intrication quantique" },
    { subject: "Biology", query: "Bioluminescence" },
    { subject: "Biology", query: "Photosynthèse" },
    { subject: "History", query: "Bibliothèque d'Alexandrie" },
    { subject: "History", query: "Imprimerie" },
    { subject: "Mathematics", query: "Suite de Fibonacci" },
    { subject: "Mathematics", query: "Nombre premier" },
    { subject: "Economics", query: "Théorie des jeux" },
    { subject: "Psychology", query: "Dissonance cognitive" },
    { subject: "Philosophy", query: "Stoïcisme" },
    { subject: "Computer Science", query: "Cryptographie" },
    { subject: "Artificial Intelligence", query: "Intelligence artificielle" },
    { subject: "Physics", query: "Relativité générale" },
    { subject: "Biology", query: "Acide désoxyribonucléique" },
    { subject: "History", query: "Route de la soie" },
    { subject: "Physics", query: "Étoile à neutrons" },
    { subject: "Psychology", query: "Sommeil" },
  ],
  de: [
    { subject: "Physics", query: "Schwarzes Loch" },
    { subject: "Physics", query: "Quantenverschränkung" },
    { subject: "Biology", query: "Biolumineszenz" },
    { subject: "Biology", query: "Photosynthese" },
    { subject: "History", query: "Bibliothek von Alexandria" },
    { subject: "History", query: "Buchdruck" },
    { subject: "Mathematics", query: "Fibonacci-Folge" },
    { subject: "Mathematics", query: "Primzahl" },
    { subject: "Economics", query: "Spieltheorie" },
    { subject: "Psychology", query: "Kognitive Dissonanz" },
    { subject: "Philosophy", query: "Stoa" },
    { subject: "Computer Science", query: "Kryptographie" },
    { subject: "Artificial Intelligence", query: "Künstliche Intelligenz" },
    { subject: "Physics", query: "Allgemeine Relativitätstheorie" },
    { subject: "Biology", query: "Desoxyribonukleinsäure" },
    { subject: "History", query: "Seidenstraße" },
    { subject: "Physics", query: "Neutronenstern" },
    { subject: "Psychology", query: "Gedächtnis" },
  ],
  hi: [
    { subject: "Physics", query: "कृष्ण विवर" },
    { subject: "Biology", query: "प्रकाश-संश्लेषण" },
    { subject: "History", query: "अलेक्जेंड्रिया का पुस्तकालय" },
    { subject: "History", query: "मुद्रण" },
    { subject: "Mathematics", query: "अभाज्य संख्या" },
    { subject: "Mathematics", query: "शून्य" },
    { subject: "Artificial Intelligence", query: "कृत्रिम बुद्धि" },
    { subject: "Physics", query: "गुरुत्वाकर्षण" },
    { subject: "Biology", query: "डीएनए" },
    { subject: "History", query: "रेशम मार्ग" },
    { subject: "Physics", query: "सापेक्षता का सिद्धांत" },
    { subject: "Philosophy", query: "दर्शनशास्त्र" },
    { subject: "Psychology", query: "मनोविज्ञान" },
    { subject: "Economics", query: "अर्थशास्त्र" },
    { subject: "Computer Science", query: "कंप्यूटर विज्ञान" },
    { subject: "Physics", query: "सूर्य" },
  ],
  ja: [
    { subject: "Physics", query: "ブラックホール" },
    { subject: "Physics", query: "量子もつれ" },
    { subject: "Biology", query: "生物発光" },
    { subject: "Biology", query: "光合成" },
    { subject: "History", query: "アレクサンドリア図書館" },
    { subject: "History", query: "活版印刷" },
    { subject: "Mathematics", query: "フィボナッチ数" },
    { subject: "Mathematics", query: "素数" },
    { subject: "Economics", query: "ゲーム理論" },
    { subject: "Psychology", query: "認知的不協和" },
    { subject: "Philosophy", query: "ストア派" },
    { subject: "Computer Science", query: "暗号" },
    { subject: "Artificial Intelligence", query: "人工知能" },
    { subject: "Physics", query: "一般相対性理論" },
    { subject: "Biology", query: "デオキシリボ核酸" },
    { subject: "History", query: "シルクロード" },
    { subject: "Physics", query: "中性子星" },
    { subject: "Psychology", query: "睡眠" },
  ],
};

function secureShuffle<T>(items: T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = crypto.randomInt(0, i + 1);
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

const PRESET_SUBJECT_KEYS = new Set([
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

function formatCustomSubjectLabel(raw: string): string {
  const cleaned = raw.trim().replace(/\s+/g, " ");
  if (!cleaned) return "General Knowledge";
  // Apply simple Title Case for lowercase Latin strings while preserving scripts like Hindi/Japanese
  if (/^[a-z0-9\s\-&'/]+$/.test(cleaned)) {
    return cleaned
      .split(" ")
      .map((w) => (w ? w.charAt(0).toUpperCase() + w.slice(1) : w))
      .join(" ")
      .slice(0, 60);
  }
  return cleaned.slice(0, 60);
}

function isDisambiguationOrListTitle(title: string): boolean {
  const lower = title.toLowerCase();
  return (
    lower.includes("(disambiguation)") ||
    lower.includes("(desambiguación)") ||
    lower.includes("(homonymie)") ||
    lower.includes("(begriffsklärung)") ||
    lower.includes("(बहुविकल्पी)") ||
    lower.includes("(曖昧さ回避)") ||
    lower.startsWith("list of ")
  );
}

async function resolveCustomInterestSeedTitles(
  interest: string,
  lang: SupportedLanguage,
  maxTitles: number,
  avoidHeadings: Set<string>
): Promise<string[]> {
  const clean = interest.trim();
  if (clean.length < 2) return [];

  const isUsefulSubtopic = (title: string) => {
    const t = title.trim();
    if (!t || t.length < 3 || isDisambiguationOrListTitle(t)) return false;
    if (/^\d+$/.test(t) || /^(category|template|help|file|portal|wikipedia|module):/i.test(t)) {
      return false;
    }
    if (/\b(index of|outline of|glossary of|timeline of|history of.*in \d{4})\b/i.test(t)) {
      return false;
    }
    return true;
  };

  const candidates: string[] = [];
  const pushUnique = (title: string) => {
    const trimmed = title.trim();
    if (!isUsefulSubtopic(trimmed)) return;
    if (!candidates.some((c) => c.toLowerCase() === trimmed.toLowerCase())) {
      candidates.push(trimmed);
    }
  };

  const searchModifiers =
    lang === "en"
      ? ["", "history", "culture", "style", "techniques", "design", "movements", "concepts"]
      : [""];
  const mod = searchModifiers[crypto.randomInt(0, searchModifiers.length)];
  const primaryQuery = mod ? `${clean} ${mod}` : clean;
  const randomOffset = crypto.randomInt(0, 3) * 10;

  try {
    const [broadRes, offsetRes] = await Promise.all([
      wikipediaGetJson(
        {
          action: "query",
          list: "search",
          srsearch: primaryQuery,
          srlimit: "25",
        },
        lang
      ).catch(() => ({} as Record<string, unknown>)),
      wikipediaGetJson(
        {
          action: "query",
          list: "search",
          srsearch: clean,
          srlimit: "25",
          sroffset: String(randomOffset),
        },
        lang
      ).catch(() => ({} as Record<string, unknown>)),
    ]);

    for (const res of [broadRes, offsetRes]) {
      const hits = ((res.query as { search?: Array<{ title?: string }> })?.search) || [];
      for (const hit of hits) {
        if (hit.title) pushUnique(String(hit.title));
      }
    }

    const interestTokens = clean
      .toLowerCase()
      .split(/\s+/)
      .filter((t) => t.length >= 3);
    const matchesInterest = (title: string) => {
      const low = title.toLowerCase();
      return interestTokens.some((tok) => low.includes(tok));
    };

    const freshSearchCount = candidates.filter((c) => !avoidHeadings.has(c.toLowerCase())).length;
    if (freshSearchCount < maxTitles) {
      const seedTitleForLinks = candidates[0] || clean;
      try {
        const linkData = await wikipediaGetJson(
          {
            action: "query",
            prop: "links",
            plnamespace: "0",
            pllimit: "40",
            redirects: "1",
            titles: seedTitleForLinks,
          },
          lang
        );
        const pagesObj = (linkData.query as { pages?: Record<string, Record<string, unknown>> })?.pages;
        const firstPage = pagesObj ? Object.values(pagesObj)[0] : undefined;
        const links = (firstPage?.links as Array<{ title?: string }> | undefined) || [];
        const linkTitles = links
          .map((l) => String(l.title || "").trim())
          .filter(
            (t) =>
              t.length >= 4 &&
              t.length <= 48 &&
              !/^\d/.test(t) &&
              isUsefulSubtopic(t) &&
              (interestTokens.length === 0 || matchesInterest(t))
          );
        for (const lt of secureShuffle(linkTitles).slice(0, 12)) {
          pushUnique(lt);
        }
      } catch {
        // Optional enrichment
      }
    }
  } catch {
    // Fall through to English langlink lookup
  }

  if (lang !== "en" && candidates.length === 0) {
    try {
      const enSearch = await wikipediaGetJson(
        {
          action: "query",
          list: "search",
          srsearch: clean,
          srlimit: "10",
          sroffset: String(crypto.randomInt(0, 2) * 8),
        },
        "en"
      );
      const enHits =
        ((enSearch.query as { search?: Array<{ pageid: number; title: string }> })?.search) || [];
      if (enHits.length > 0) {
        const llData = await wikipediaGetJson(
          {
            action: "query",
            prop: "langlinks",
            lllang: lang,
            lllimit: "1",
            redirects: "1",
            pageids: enHits.map((h) => String(h.pageid)).join("|"),
          },
          "en"
        );
        const enPages = (llData.query as { pages?: Record<string, Record<string, unknown>> })?.pages;
        if (enPages) {
          for (const h of enHits) {
            const p = enPages[String(h.pageid)];
            const links = p?.langlinks as Array<{ "*": string }> | undefined;
            const localized = links?.[0]?.["*"];
            if (localized) pushUnique(localized);
          }
        }
      }
    } catch {
      // Ignore network errors
    }
  }

  const fresh = secureShuffle(candidates.filter((t) => !avoidHeadings.has(t.toLowerCase())));
  const fallbackPool = secureShuffle(candidates.filter((t) => avoidHeadings.has(t.toLowerCase())));
  return [...fresh, ...fallbackPool].slice(0, maxTitles);
}

const DANGLING_END_WORDS = new Set([
  "a",
  "an",
  "the",
  "of",
  "for",
  "to",
  "in",
  "on",
  "at",
  "by",
  "with",
  "from",
  "into",
  "onto",
  "upon",
  "over",
  "under",
  "through",
  "between",
  "among",
  "during",
  "before",
  "after",
  "without",
  "within",
  "against",
  "around",
  "about",
  "and",
  "or",
  "nor",
  "but",
  "yet",
  "as",
  "than",
  "that",
  "which",
  "who",
  "whom",
  "whose",
  "its",
  "their",
  "our",
  "your",
  "his",
  "her",
  "this",
  "these",
  "those",
  "such",
  "many",
  "most",
  "more",
  "less",
  "both",
  "each",
  "every",
  "either",
  "neither",
  "is",
  "are",
  "was",
  "were",
  "be",
  "been",
  "being",
  "has",
  "have",
  "had",
]);

function toBaseEnglishVerb(verb: string): string {
  const lower = verb.toLowerCase();
  if (lower === "has") return "have";
  if (lower === "does") return "do";
  if (lower === "goes") return "go";
  if (/[^aeiou]ies$/.test(lower)) return `${lower.slice(0, -3)}y`;
  if (/(?:ss|sh|ch|zz|x|o)es$/.test(lower)) return lower.slice(0, -2);
  if (lower.endsWith("s")) return lower.slice(0, -1);
  return lower;
}

function trimClauseCleanly(raw: string, maxChars: number): string {
  const cleaned = raw
    .replace(/\([^)]*\)/g, "")
    .replace(/\s+/g, " ")
    .replace(/^[,;:\s—–-]+/, "")
    .replace(/[,;:\s—–.!]+$/, "")
    .trim();

  if (cleaned.length <= maxChars) {
    return cleaned;
  }

  // Only trim at genuine clause boundaries — never slice mid-noun-phrase or mid-list
  const clauses = cleaned.split(/(?<=[^,\s])\s*(?:;|—|–|,\s+(?:which|while|where|although|though|because|including|especially|such as|and thus|making|creating|allowing|causing|leading))\b/i);
  if (clauses[0] && clauses[0].trim().length >= 28 && clauses[0].trim().length <= maxChars) {
    return clauses[0].replace(/[,;:\s—–.!]+$/, "").trim();
  }

  return "";
}

function isCleanCompletePhrase(text: string): boolean {
  const words = text.split(/\s+/).filter(Boolean);
  if (words.length < 4) return false;
  const last = words[words.length - 1].toLowerCase().replace(/[^a-z']/g, "");
  if (DANGLING_END_WORDS.has(last)) return false;
  return true;
}

function scoreDiscoverFactSentence(sentence: string, lang: SupportedLanguage): number {
  const len = sentence.length;
  let score = 0;
  if (lang === "ja") {
    if (len >= 28 && len <= 95) score += 2.2;
    else if (len >= 18 && len <= 130) score += 1.0;
    if (/[0-9０-９]/.test(sentence)) score += 1.6;
    if (/(発見|開発|生成|変換|制御|仕組み|理由|最初|最大|最小|唯一|必要|影響)/.test(sentence)) {
      score += 1.8;
    }
    return score;
  }

  // Strongly prefer crisp, self-contained sentences that fit completely without trimming
  if (len >= 55 && len <= 132) score += 3.2;
  else if (len >= 40 && len <= 155) score += 1.8;
  else if (len < 32) score -= 2.2;
  else score -= 1.2;

  if (/\b\d+(?:[.,]\d+)?\s*(?:%|percent|billion|million|thousand|years?|km|meters?|degrees?|times)?\b/i.test(sentence)) {
    score += 1.8;
  }
  if (
    /\b(carries|encodes|stores|produces|converts|enables|creates|forms|controls|regulates|contains|allows|drives|generates|prevents|protects|transmits|measures|shapes|determines|combines|absorbs|emits|transforms|triggers|builds|maintains|processes|governs|powers|directs|releases|captures|reflects|bends|splits|connects|blocks|accelerates|slows|reduces|increases|guides|records|copies|repairs|translates|explains|describes|predicts|operates|functions|evolves|survives|travels|discovered|invented|proposed|developed|coined|built|created|unlike|first|only|largest|smallest|oldest|fastest|highest|lowest|because|through|without)\b/i.test(
      sentence
    )
  ) {
    score += 2.2;
  }
  // Slightly penalize dry opening dictionary sentences when choosing the curiosity hook
  if (/^\s*[^.]{2,60}\s+(?:is|are)\s+(?:a|an|the)\s+(?:term|branch|field|study|type|kind|form|general|broad)\b/i.test(sentence)) {
    score -= 1.6;
  }
  if (/\b(?:refers to|is defined as|is known as|may refer to)\b/i.test(sentence)) {
    score -= 1.5;
  }
  return score;
}

function buildDetailedHeadlineFromSentence(
  sentence: string,
  title: string,
  lang: SupportedLanguage
): string {
  const cleanTitle = title.replace(/\s*\([^)]*\)\s*/g, "").trim();
  // Normalize leading pronoun so the heading stands alone clearly
  let s = sentence
    .replace(/\([^)]*\)/g, "")
    .replace(/\s+/g, " ")
    .trim();

  if (lang === "en") {
    if (/^(?:It|This)\s+([a-z])/i.test(s) && cleanTitle.length >= 2 && cleanTitle.length <= 42) {
      s = s.replace(/^(?:It|This)\s+/i, `${cleanTitle} `);
    }

    // Pattern 1: Singular active mechanism verb -> "How does X <verb> <tail>?"
    const singularMatch = s.match(
      /^([^,;:]{2,48}?)\s+(carries|encodes|stores|uses|produces|converts|enables|creates|forms|controls|regulates|contains|allows|drives|generates|prevents|protects|transmits|measures|shapes|determines|combines|absorbs|emits|transforms|triggers|builds|maintains|processes|governs|powers|directs|coordinates|releases|captures|reflects|bends|splits|connects|links|separates|blocks|accelerates|slows|reduces|increases|supports|influences|affects|guides|records|reads|copies|repairs|translates|solves|explains|describes|predicts|operates|works|functions|grows|evolves|survives|spreads|travels|acts as|serves as|depends on|relies on)\s+([^;:.!?]+)[.!?]?$/i
    );
    if (singularMatch) {
      const subj = singularMatch[1].trim();
      const rawVerb = singularMatch[2].trim();
      const parts = rawVerb.split(/\s+/);
      const baseVerb = `${toBaseEnglishVerb(parts[0])}${parts.length > 1 ? ` ${parts.slice(1).join(" ")}` : ""}`;
      const tail = trimClauseCleanly(singularMatch[3], 108);
      const subjFormatted =
        subj === subj.toUpperCase() || /^[A-Z][a-z]+[A-Z]/.test(subj) || cleanTitle.includes(subj)
          ? subj
          : subj.charAt(0).toLowerCase() + subj.slice(1);
      if (tail && isCleanCompletePhrase(tail) && !/^(?:a|an|the|it|this|that)$/i.test(subj)) {
        const q = `How does ${subjFormatted} ${baseVerb} ${tail}?`;
        if (q.length >= 34 && q.length <= 140) return q;
      }
    }

    // Pattern 2: Plural active mechanism verb -> "How do X <verb> <tail>?"
    const pluralMatch = s.match(
      /^([^,;:]{2,48}?)\s+(carry|encode|store|use|produce|convert|enable|create|form|control|regulate|contain|allow|drive|generate|prevent|protect|transmit|measure|shape|determine|combine|absorb|emit|transform|trigger|build|maintain|process|govern|power|direct|coordinate|release|capture|reflect|bend|split|connect|link|separate|block|accelerate|slow|reduce|increase|support|influence|affect|guide|record|read|copy|repair|translate|solve|explain|describe|predict|operate|work|function|grow|evolve|survive|spread|travel|act as|serve as|depend on|rely on)\s+([^;:.!?]+)[.!?]?$/i
    );
    if (pluralMatch) {
      const subj = pluralMatch[1].trim();
      const verb = pluralMatch[2].trim().toLowerCase();
      const tail = trimClauseCleanly(pluralMatch[3], 108);
      const subjFormatted =
        subj === subj.toUpperCase() || /^[A-Z][a-z]+[A-Z]/.test(subj)
          ? subj
          : subj.charAt(0).toLowerCase() + subj.slice(1);
      if (tail && isCleanCompletePhrase(tail) && !/^(?:they|these|those)$/i.test(subj)) {
        const q = `How do ${subjFormatted} ${verb} ${tail}?`;
        if (q.length >= 34 && q.length <= 140) return q;
      }
    }

    // Pattern 3: Discovery / origin passive -> "How was X discovered/developed/..."
    const passiveMatch = s.match(
      /^([^,;:]{2,48}?)\s+(was|were)\s+(?:first\s+)?(discovered|invented|proposed|developed|created|built|coined|described|introduced|founded|formulated|observed|designed|used|named)\s+([^;:.!?]+)[.!?]?$/i
    );
    if (passiveMatch) {
      const subj = passiveMatch[1].trim();
      const aux = passiveMatch[2].toLowerCase();
      const participle = passiveMatch[3].toLowerCase();
      const tail = trimClauseCleanly(passiveMatch[4], 104);
      const subjFormatted =
        subj === subj.toUpperCase() || cleanTitle.includes(subj)
          ? subj
          : subj.charAt(0).toLowerCase() + subj.slice(1);
      if (tail && isCleanCompletePhrase(tail) && !/^(?:it|this|they|these)$/i.test(subj)) {
        const q = `How ${aux} ${subjFormatted} ${participle} ${tail}?`;
        if (q.length >= 32 && q.length <= 140) return q;
      }
    }

    // Fallback: keep the complete factual sentence (or trim ONLY at a clean clause boundary)
    const complete = trimClauseCleanly(s, 148);
    if (complete && complete.length >= 28 && isCleanCompletePhrase(complete)) {
      return complete.endsWith("?") ? complete : `${complete}.`;
    }
    if (s.length <= 165) {
      const cleanFull = s.replace(/[,;:\s—–]+$/, "");
      return /[.!?]$/.test(cleanFull) ? cleanFull : `${cleanFull}.`;
    }
    return `Why is ${cleanTitle} one of the most revealing ideas in its field?`;
  }

  // Non-English: keep the sharpest complete factual sentence cleanly trimmed at a clause boundary
  if (lang === "ja") {
    const cleanJa = s.replace(/\s+/g, "").replace(/[。]+$/, "");
    if (cleanJa.length <= 72) return `${cleanJa}。`;
    const cut = cleanJa.slice(0, 70);
    const commaIdx = Math.max(cut.lastIndexOf("、"), cut.lastIndexOf("・"));
    return `${(commaIdx > 32 ? cut.slice(0, commaIdx) : cut).replace(/[、・]+$/, "")}。`;
  }

  const trimmed = trimClauseCleanly(s, 145);
  if (trimmed && trimmed.length >= 26) {
    if (lang === "hi") return trimmed.endsWith("।") || trimmed.endsWith("?") ? trimmed : `${trimmed}।`;
    return /[.!?]$/.test(trimmed) ? trimmed : `${trimmed}.`;
  }
  const cleanFull = s.replace(/[,;:\s—–]+$/, "");
  if (lang === "hi") return cleanFull.endsWith("।") || cleanFull.endsWith("?") ? cleanFull : `${cleanFull}।`;
  return /[.!?]$/.test(cleanFull) ? cleanFull : `${cleanFull}.`;
}

function buildDetailedDiscoverCopy(
  title: string,
  extract: string,
  lang: SupportedLanguage
): { heading: string; body: string } | null {
  const sentences = splitFactualSentences(extract, lang);
  if (sentences.length === 0) return null;

  // Score sentences to pick the most vivid, detailed fact for the heading
  const ranked = sentences
    .map((text, index) => ({ text, index, score: scoreDiscoverFactSentence(text, lang) }))
    .sort((a, b) => b.score - a.score);

  let hookPick = ranked[0];
  // Avoid picking sentence 0 when sentence 1+ is similarly rich, so the definition naturally sits in the body
  if (hookPick.index === 0 && ranked.length > 1) {
    const nonZero = ranked.find((item) => item.index > 0 && item.score >= 1.2);
    if (nonZero) hookPick = nonZero;
  }

  const heading = buildDetailedHeadlineFromSentence(hookPick.text, title, lang);
  if (!heading || heading.trim().length < 22) return null;

  // Build crisp, fact-rich body from the remaining distinct sentences
  const remaining = sentences.filter((_, idx) => idx !== hookPick.index);
  const joiner = lang === "ja" ? "" : " ";
  const maxBodyChars = lang === "ja" ? 175 : 340;
  let body = "";

  if (remaining.length > 0) {
    const bodyCandidates = remaining.slice(0, 3);
    let acc = "";
    for (const s of bodyCandidates) {
      const next = acc ? `${acc}${joiner}${s}` : s;
      if (acc && next.length > maxBodyChars) break;
      acc = next;
      if (acc.length >= (lang === "ja" ? 105 : 220)) break;
    }
    body = trimToConcise(acc || remaining[0], maxBodyChars);
  } else {
    // Single-sentence intro: avoid verbatim duplication by giving the full sentence as body
    body = trimToConcise(sentences[0], maxBodyChars);
  }

  if (body.length < (lang === "ja" ? 28 : 45)) return null;
  return { heading, body };
}

async function fetchConnectedConceptsForTitle(
  title: string,
  subject: string,
  contextText: string,
  lang: SupportedLanguage
): Promise<string[]> {
  try {
    const data = await wikipediaGetJson(
      {
        action: "query",
        prop: "links",
        plnamespace: "0",
        pllimit: "100",
        redirects: "1",
        titles: title,
      },
      lang
    );
    const pagesObj = (data.query as { pages?: Record<string, Record<string, unknown>> })?.pages;
    const firstPage = pagesObj ? Object.values(pagesObj)[0] : undefined;
    const links = (firstPage?.links as Array<{ title?: string }> | undefined) || [];
    const titleLower = title.toLowerCase();
    const subjectLower = subject.toLowerCase();
    const contextLower = contextText.toLowerCase();

    const filtered = links
      .map((l) => String(l.title || "").trim())
      .filter((t) => {
        if (!t || t.length < 3 || t.length > 28) return false;
        const low = t.toLowerCase();
        if (low === titleLower || low === subjectLower) return false;
        if (/^\d+$/.test(t) || /^(list of|index of|outline of|glossary of|category:|portal:|help:|file:)/i.test(t)) {
          return false;
        }
        if (/\b(disambiguation|identifier|isbn|doi|issn|pmid|arxiv|oclc|lccn|s2cid)\b/i.test(low)) {
          return false;
        }
        if (/\([^)]*\)/.test(t)) return false;
        return true;
      });

    // Strongly prefer links actually mentioned in the card's facts over alphabetical A-links
    const inContext = filtered.filter((t) => contextLower.includes(t.toLowerCase()));
    const rest = filtered.filter((t) => !contextLower.includes(t.toLowerCase()));
    const picked = [...secureShuffle(inContext), ...secureShuffle(rest)];
    return picked.slice(0, 3);
  } catch {
    return [];
  }
}

export async function fetchDiscoverCardsFromWikipedia(params: {
  language: string;
  limit: number;
  difficulty: "beginner" | "intermediate" | "advanced";
  excludedSubjects: Set<string>;
  explicitInterests: string[];
  avoidHeadings: Set<string>;
  learnedTopicScores?: Record<string, number>;
  subjectWeights?: Record<string, number>;
  resolvePalette: (category: string, fallbackIndex?: number) => PaletteId;
}): Promise<DiscoverCard[]> {
  const lang = normalizeSupportedLanguage(params.language);
  const pool = LOCALIZED_DISCOVER_SEEDS[lang] || LOCALIZED_DISCOVER_SEEDS.en;

  const customInterests = Array.from(
    new Set(
      params.explicitInterests
        .map((item) => item.trim())
        .filter(
          (item) =>
            item.length >= 2 &&
            !PRESET_SUBJECT_KEYS.has(item.toLowerCase()) &&
            !params.excludedSubjects.has(item.toLowerCase())
        )
    )
  );

  const customSeeds: Array<{ subject: string; query: string }> = [];
  if (customInterests.length > 0) {
    const pickedCustom = secureShuffle(customInterests).slice(0, 3);
    const resolvedLists = await Promise.all(
      pickedCustom.map(async (interest) => {
        const subjectLabel = formatCustomSubjectLabel(interest);
        const titles = await resolveCustomInterestSeedTitles(interest, lang, 8, params.avoidHeadings);
        return titles.map((query) => ({ subject: subjectLabel, query }));
      })
    );
    const maxLen = Math.max(0, ...resolvedLists.map((l) => l.length));
    for (let i = 0; i < maxLen; i++) {
      for (const list of resolvedLists) {
        if (list[i]) customSeeds.push(list[i]);
      }
    }
  }

  const explicitLower = new Set(params.explicitInterests.map((e) => e.toLowerCase()));
  const learnedMap = params.learnedTopicScores || {};
  const weightMap = params.subjectWeights || {};

  const filtered = pool.filter((s) => !params.excludedSubjects.has(s.subject.toLowerCase()));
  const presetBoosted = filtered
    .map((seed) => {
      const subjLower = seed.subject.toLowerCase();
      const learned = learnedMap[seed.subject] ?? learnedMap[subjLower] ?? 0;
      const explicitBoost = explicitLower.has(subjLower) ? 1.4 : 0;
      const weight = Math.max(0.3, Math.min(2.0, weightMap[seed.subject] ?? 1.0));
      const freshScore = params.avoidHeadings.has(seed.query.toLowerCase()) ? -8.0 : 1.0;
      const jitter = crypto.randomInt(0, 1000) / 2500;
      return {
        seed,
        score: (learned * 2.4 + explicitBoost + freshScore + jitter) * weight,
      };
    })
    .sort((a, b) => b.score - a.score)
    .map((item) => item.seed);

  const rawSelected: Array<{
    title: string;
    heading: string;
    body: string;
    subject: string;
    paletteIndex: number;
  }> = [];
  const seenTitles = new Set<string>();

  const hydrateFromSeeds = async (
    seeds: Array<{ subject: string; query: string }>,
    maxCards: number,
    preserveOrder: boolean
  ) => {
    const batchSize = Math.max(maxCards * 2, 8);
    for (let offset = 0; offset < seeds.length && rawSelected.length < maxCards; offset += batchSize) {
      const targetTitles = seeds.slice(offset, offset + batchSize);
      if (targetTitles.length === 0) break;

      try {
        const data = await wikipediaGetJson(
          {
            action: "query",
            prop: "extracts",
            exintro: "1",
            explaintext: "1",
            redirects: "1",
            titles: targetTitles.map((t) => t.query).join("|"),
          },
          lang
        );

        const pagesObj = (data.query as { pages?: Record<string, Record<string, unknown>> })?.pages;
        const redirectsArr =
          ((data.query as { redirects?: Array<{ from?: string; to?: string }> })?.redirects) || [];
        const redirectFromByTo = new Map<string, string>();
        for (const r of redirectsArr) {
          if (r.from && r.to) {
            redirectFromByTo.set(r.to.trim().toLowerCase(), r.from.trim().toLowerCase());
          }
        }
        const findSeedForTitle = (tKey: string) => {
          const direct = targetTitles.find((t) => t.query.toLowerCase() === tKey);
          if (direct) return direct;
          const origin = redirectFromByTo.get(tKey);
          if (origin) {
            return targetTitles.find((t) => t.query.toLowerCase() === origin);
          }
          return undefined;
        };

        const rawPages = pagesObj ? Object.values(pagesObj) : [];
        const orderedPages = preserveOrder
          ? targetTitles
              .map((seed) =>
                rawPages.find((p) => {
                  if (!p || "missing" in p) return false;
                  const tk = String(p.title || "").trim().toLowerCase();
                  return tk === seed.query.toLowerCase() || redirectFromByTo.get(tk) === seed.query.toLowerCase();
                })
              )
              .filter((p): p is Record<string, unknown> => Boolean(p))
              .concat(
                rawPages.filter((p) => {
                  if (!p || "missing" in p) return false;
                  const tk = String(p.title || "").trim().toLowerCase();
                  return !findSeedForTitle(tk);
                })
              )
          : secureShuffle(rawPages);

        for (const page of orderedPages) {
          if (rawSelected.length >= maxCards) break;
          if (!page || "missing" in page) continue;
          const title = String(page.title || "").trim();
          const titleKey = title.toLowerCase();
          if (!title || seenTitles.has(titleKey) || isDisambiguationOrListTitle(title)) continue;
          const extract = cleanWikiText(String(page.extract || ""));
          const minLen = lang === "ja" ? 60 : 95;
          if (extract.length < minLen) continue;
          if (params.avoidHeadings.has(titleKey) && orderedPages.length > maxCards) {
            continue;
          }

          const copy = buildDetailedDiscoverCopy(title, extract, lang);
          if (!copy) continue;
          if (params.avoidHeadings.has(copy.heading.toLowerCase()) && orderedPages.length > maxCards) {
            continue;
          }
          seenTitles.add(titleKey);

          const matchedSeed =
            findSeedForTitle(titleKey) ||
            (preserveOrder ? targetTitles[0] : undefined);
          const subject = matchedSeed?.subject || "General Knowledge";

          rawSelected.push({
            title,
            heading: copy.heading,
            body: copy.body,
            subject,
            paletteIndex: rawSelected.length,
          });
        }
      } catch {
        break;
      }
    }
  };

  // Surface custom explicit interests prominently (up to 2 cards per batch, or up to limit if fewer)
  if (customSeeds.length > 0) {
    const customQuota = Math.min(params.limit, Math.max(1, Math.min(customInterests.length, 2)));
    await hydrateFromSeeds(customSeeds, customQuota, true);
  }

  // Fill remaining slots with fresh preset subject Wikipedia cards
  if (rawSelected.length < params.limit) {
    await hydrateFromSeeds(presetBoosted, params.limit, false);
  }

  // Fetch genuine connected concepts in parallel for each chosen card
  const connectedLists = await Promise.all(
    rawSelected.map((item) =>
      fetchConnectedConceptsForTitle(item.title, item.subject, `${item.heading} ${item.body}`, lang)
    )
  );

  const cards: DiscoverCard[] = rawSelected.map((item, idx) => {
    const fp = crypto
      .createHash("sha256")
      .update(`${lang}|${item.title}|${item.heading}|${Date.now()}|${crypto.randomBytes(2).toString("hex")}`)
      .digest("hex")
      .slice(0, 16);

    const blocks: ContentBlock[] = [
      { type: "heading", text: item.heading },
      { type: "paragraph", text: item.body },
    ];
    const words = Math.max(30, item.heading.split(/\s+/).length + item.body.split(/\s+/).length);
    const connected = connectedLists[idx]?.length > 0 ? connectedLists[idx] : [item.subject];

    return DiscoverCardSchema.parse({
      schema_version: 1,
      content_id: `cnt_${fp}`,
      concept_id: `wiki_${lang}_${fp.slice(0, 10)}`,
      concept: item.heading,
      subject: item.subject,
      difficulty: params.difficulty,
      language: lang,
      summary_blurb: item.body.slice(0, 280),
      design: {
        palette: params.resolvePalette(item.subject, idx),
        composition: "editorial",
        heading_scale: item.heading.length <= 85 ? "large" : "medium",
        density: "compact",
        accent_emphasis: "editorial",
      },
      blocks,
      related_concepts: connected,
      word_count: words,
      estimated_read_seconds: Math.max(30, Math.round((words / 185) * 60)),
      generation_model: `wikipedia-${lang}-discover`,
      created_at: new Date().toISOString(),
    });
  });

  return cards;
}
