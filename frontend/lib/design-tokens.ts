import type { DesignSpec, PaletteId } from "@/schemas/content";

export interface PaletteTokens {
  surface: string;
  elevated: string;
  ink: string;
  muted: string;
  accent1: string;
  accent2: string;
  accentSoft1: string;
  accentSoft2: string;
  hairline: string;
  badgeBg: string;
  isDark: boolean;
}

export const CURIOSITY_COLORS = {
  warmCream: "#FAF8F3",
  softIvory: "#FFFDF9",
  deepCharcoal: "#292735",
  secondaryText: "#777481",
  accessibleMuted: "#625F6E",
  lavender: "#E9E1F8",
  butterYellow: "#F7E9B5",
  softPeach: "#F4D9CD",
  mutedMint: "#D9EDE2",
  powderBlue: "#DCE8F5",
  mutedPurple: "#8875B9",
  warmCoral: "#D98F7C",
  mutedGreen: "#6C9B83",
  hairline: "rgba(41, 39, 53, 0.1)",
} as const;

export interface SubjectPastelToken {
  bg: string;
  tint: string;
  accent: string;
  accentText: string;
}

export const SUBJECT_PASTEL_MAP: Record<string, SubjectPastelToken> = {
  "Artificial Intelligence": {
    bg: "#E9E1F8",
    tint: "#F4F0FC",
    accent: "#8875B9",
    accentText: "#5B4A8B",
  },
  "Computer Science": {
    bg: "#DCE8F5",
    tint: "#EEF4FB",
    accent: "#5D86B0",
    accentText: "#385E85",
  },
  Mathematics: {
    bg: "#F7E9B5",
    tint: "#FCF6DF",
    accent: "#B89535",
    accentText: "#7A5F15",
  },
  Economics: {
    bg: "#D9EDE2",
    tint: "#EEF7F2",
    accent: "#6C9B83",
    accentText: "#3E6B55",
  },
  Psychology: {
    bg: "#F4D9CD",
    tint: "#FBF0EB",
    accent: "#D98F7C",
    accentText: "#9E5543",
  },
  History: {
    bg: "#F7E9B5",
    tint: "#FCF6DF",
    accent: "#C59348",
    accentText: "#7E591F",
  },
  Physics: {
    bg: "#DCE8F5",
    tint: "#EEF4FB",
    accent: "#6787B4",
    accentText: "#3E5B86",
  },
  Biology: {
    bg: "#D9EDE2",
    tint: "#EEF7F2",
    accent: "#6C9B83",
    accentText: "#3E6B55",
  },
  Philosophy: {
    bg: "#E9E1F8",
    tint: "#F4F0FC",
    accent: "#8875B9",
    accentText: "#5B4A8B",
  },
  Business: {
    bg: "#F4D9CD",
    tint: "#FBF0EB",
    accent: "#D98F7C",
    accentText: "#9E5543",
  },
};

const PASTEL_FALLBACK_CYCLE: SubjectPastelToken[] = [
  SUBJECT_PASTEL_MAP["Artificial Intelligence"],
  SUBJECT_PASTEL_MAP.Economics,
  SUBJECT_PASTEL_MAP.Psychology,
  SUBJECT_PASTEL_MAP.Mathematics,
  SUBJECT_PASTEL_MAP["Computer Science"],
];

export function resolveSubjectPastel(subject: string | undefined): SubjectPastelToken {
  if (!subject) return SUBJECT_PASTEL_MAP["Artificial Intelligence"];
  if (subject in SUBJECT_PASTEL_MAP) return SUBJECT_PASTEL_MAP[subject];
  const lower = subject.toLowerCase();
  for (const [key, val] of Object.entries(SUBJECT_PASTEL_MAP)) {
    if (lower.includes(key.toLowerCase()) || key.toLowerCase().includes(lower)) {
      return val;
    }
  }
  const hash = Array.from(lower).reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
  return PASTEL_FALLBACK_CYCLE[hash % PASTEL_FALLBACK_CYCLE.length];
}

export interface SlidePastelTheme {
  cardBg: string;
  pageBg: string;
  border: string;
  hairline: string;
  accent: string;
  accentText: string;
  muted: string;
  innerSoft: string;
}

/**
 * Distinct deep pastel card box shades paired with matching lighter background shades.
 * Every card box maintains strong (>= 7.5:1) WCAG contrast with #232030 charcoal ink.
 */
export const DEEP_PASTEL_SLIDE_THEMES: SlidePastelTheme[] = [
  {
    // Deep Lavender -> Soft Lavender Tint
    cardBg: "#CABAEF",
    pageBg: "#EDE7FA",
    border: "rgba(91, 69, 152, 0.28)",
    hairline: "rgba(41, 32, 68, 0.16)",
    accent: "#6B53AE",
    accentText: "#3F2D75",
    muted: "#42395B",
    innerSoft: "rgba(255, 253, 249, 0.56)",
  },
  {
    // Deep Powder Blue -> Light Sky Tint
    cardBg: "#B2D0EC",
    pageBg: "#E4EFFA",
    border: "rgba(56, 98, 148, 0.28)",
    hairline: "rgba(28, 52, 82, 0.16)",
    accent: "#3F6C9E",
    accentText: "#21446B",
    muted: "#344A63",
    innerSoft: "rgba(255, 253, 249, 0.58)",
  },
  {
    // Deep Sage Mint -> Light Mint Tint
    cardBg: "#ADD7C3",
    pageBg: "#E3F2EB",
    border: "rgba(49, 108, 79, 0.28)",
    hairline: "rgba(26, 59, 43, 0.16)",
    accent: "#3B7759",
    accentText: "#1E4B35",
    muted: "#314F40",
    innerSoft: "rgba(255, 253, 249, 0.58)",
  },
  {
    // Deep Warm Peach -> Light Blush Peach Tint
    cardBg: "#EFC3B4",
    pageBg: "#F9EAE4",
    border: "rgba(155, 78, 55, 0.28)",
    hairline: "rgba(77, 36, 24, 0.15)",
    accent: "#A65941",
    accentText: "#6B301E",
    muted: "#573B32",
    innerSoft: "rgba(255, 253, 249, 0.56)",
  },
  {
    // Deep Butter Amber -> Light Cream Yellow Tint
    cardBg: "#EED894",
    pageBg: "#FAF1D6",
    border: "rgba(145, 108, 28, 0.28)",
    hairline: "rgba(76, 56, 14, 0.16)",
    accent: "#8B6A18",
    accentText: "#563F09",
    muted: "#534729",
    innerSoft: "rgba(255, 253, 249, 0.58)",
  },
  {
    // Deep Dusty Rose -> Light Rose Tint
    cardBg: "#E6BBD0",
    pageBg: "#F7E8F0",
    border: "rgba(138, 69, 103, 0.28)",
    hairline: "rgba(69, 31, 50, 0.16)",
    accent: "#924D6D",
    accentText: "#5E2741",
    muted: "#523544",
    innerSoft: "rgba(255, 253, 249, 0.56)",
  },
  {
    // Deep Seafoam Teal -> Light Seafoam Tint
    cardBg: "#A9D5D5",
    pageBg: "#E1F2F2",
    border: "rgba(42, 108, 108, 0.28)",
    hairline: "rgba(22, 58, 58, 0.16)",
    accent: "#2E7272",
    accentText: "#174848",
    muted: "#2E4D4D",
    innerSoft: "rgba(255, 253, 249, 0.58)",
  },
];

export function resolveSlidePastelTheme(
  index?: number,
  subject?: string
): SlidePastelTheme {
  if (typeof index === "number" && Number.isFinite(index) && index >= 0) {
    return DEEP_PASTEL_SLIDE_THEMES[Math.floor(index) % DEEP_PASTEL_SLIDE_THEMES.length];
  }
  const lower = (subject || "curiosity").toLowerCase();
  const hash = Array.from(lower).reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
  return DEEP_PASTEL_SLIDE_THEMES[hash % DEEP_PASTEL_SLIDE_THEMES.length];
}

export const EDITORIAL_PALETTES: Record<PaletteId, PaletteTokens> = {
  ivory_charcoal: {
    surface: "#FAF8F3",
    elevated: "#FFFDF9",
    ink: "#292735",
    muted: "#625F6E",
    accent1: "#6D59A2",
    accent2: "#4D7D65",
    accentSoft1: "#E9E1F8",
    accentSoft2: "#D9EDE2",
    hairline: "rgba(41, 39, 53, 0.11)",
    badgeBg: "#F7E9B5",
    isDark: false,
  },
  ivory_forest: {
    surface: "#F2F7F4",
    elevated: "#FFFDF9",
    ink: "#292735",
    muted: "#5A6560",
    accent1: "#4D7D65",
    accent2: "#B86652",
    accentSoft1: "#D9EDE2",
    accentSoft2: "#F4D9CD",
    hairline: "rgba(41, 39, 53, 0.1)",
    badgeBg: "#D9EDE2",
    isDark: false,
  },
  deep_teal_mint: {
    surface: "#F1F7F4",
    elevated: "#FFFDF9",
    ink: "#292735",
    muted: "#5B6463",
    accent1: "#487B63",
    accent2: "#6D59A2",
    accentSoft1: "#D9EDE2",
    accentSoft2: "#E9E1F8",
    hairline: "rgba(41, 39, 53, 0.1)",
    badgeBg: "#D9EDE2",
    isDark: false,
  },
  midnight_navy: {
    surface: "#F3F6FB",
    elevated: "#FFFDF9",
    ink: "#292735",
    muted: "#5B6073",
    accent1: "#486B99",
    accent2: "#6D59A2",
    accentSoft1: "#DCE8F5",
    accentSoft2: "#E9E1F8",
    hairline: "rgba(41, 39, 53, 0.1)",
    badgeBg: "#DCE8F5",
    isDark: false,
  },
  sage_forest: {
    surface: "#F2F7F4",
    elevated: "#FFFDF9",
    ink: "#292735",
    muted: "#57635D",
    accent1: "#4D7D65",
    accent2: "#486B99",
    accentSoft1: "#D9EDE2",
    accentSoft2: "#DCE8F5",
    hairline: "rgba(41, 39, 53, 0.1)",
    badgeBg: "#D9EDE2",
    isDark: false,
  },
  burgundy_cream: {
    surface: "#FCF4F1",
    elevated: "#FFFDF9",
    ink: "#292735",
    muted: "#6A5B5A",
    accent1: "#A85D4B",
    accent2: "#6D59A2",
    accentSoft1: "#F4D9CD",
    accentSoft2: "#E9E1F8",
    hairline: "rgba(41, 39, 53, 0.1)",
    badgeBg: "#F4D9CD",
    isDark: false,
  },
  amber_umber: {
    surface: "#FCF8ED",
    elevated: "#FFFDF9",
    ink: "#292735",
    muted: "#686050",
    accent1: "#8A6B21",
    accent2: "#A85D4B",
    accentSoft1: "#F7E9B5",
    accentSoft2: "#F4D9CD",
    hairline: "rgba(41, 39, 53, 0.1)",
    badgeBg: "#F7E9B5",
    isDark: false,
  },
  indigo_lavender: {
    surface: "#F6F3FC",
    elevated: "#FFFDF9",
    ink: "#292735",
    muted: "#615D72",
    accent1: "#6D59A2",
    accent2: "#4D7D65",
    accentSoft1: "#E9E1F8",
    accentSoft2: "#D9EDE2",
    hairline: "rgba(41, 39, 53, 0.1)",
    badgeBg: "#E9E1F8",
    isDark: false,
  },
  graphite_cyan: {
    surface: "#F3F6FA",
    elevated: "#FFFDF9",
    ink: "#292735",
    muted: "#5C6170",
    accent1: "#426C99",
    accent2: "#A85D4B",
    accentSoft1: "#DCE8F5",
    accentSoft2: "#F4D9CD",
    hairline: "rgba(41, 39, 53, 0.1)",
    badgeBg: "#DCE8F5",
    isDark: false,
  },
};

export function resolvePalette(paletteId: string | undefined): PaletteTokens {
  if (paletteId && paletteId in EDITORIAL_PALETTES) {
    return EDITORIAL_PALETTES[paletteId as PaletteId];
  }
  return EDITORIAL_PALETTES.ivory_charcoal;
}

export function resolveHeadingSizeClass(
  scale: DesignSpec["heading_scale"],
  headingLength: number
): string {
  if (headingLength > 48 && (scale === "display" || scale === "large")) {
    return "text-[clamp(1.12rem,2.1vw,1.45rem)] leading-[1.2] tracking-[-0.016em]";
  }
  switch (scale) {
    case "display":
      return "text-[clamp(1.38rem,3vw,2.05rem)] leading-[1.15] tracking-[-0.022em]";
    case "large":
      return "text-[clamp(1.26rem,2.5vw,1.78rem)] leading-[1.18] tracking-[-0.02em]";
    case "medium":
      return "text-[clamp(1.16rem,2.2vw,1.52rem)] leading-[1.2] tracking-[-0.016em]";
    case "small":
      return "text-[clamp(1.04rem,1.8vw,1.28rem)] leading-[1.25] tracking-[-0.012em]";
    default:
      return "text-[clamp(1.16rem,2.2vw,1.52rem)] leading-[1.2] tracking-[-0.016em]";
  }
}

export function resolveDensityGap(density: DesignSpec["density"]): string {
  switch (density) {
    case "airy":
      return "gap-3.5 sm:gap-4";
    case "compact":
      return "gap-2.5 sm:gap-3";
    case "balanced":
    default:
      return "gap-3 sm:gap-3.5";
  }
}
