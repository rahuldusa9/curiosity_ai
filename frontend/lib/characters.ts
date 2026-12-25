export const QUIZ_CORRECT_COIN_REWARD = 5;
export const QUIZ_WRONG_COIN_PENALTY = 1;

export type CharacterId = "curio" | "fynix" | "ollie" | "mochi" | "pip" | "bloop";

export interface CharacterDefinition {
  id: CharacterId;
  name: string;
  species: string;
  emoji: string;
  personality: string;
  tagline: string;
  unlock_coins: number;
  is_default: boolean;
  palette: {
    aura: string;
    accent: string;
    surface: string;
    border: string;
    ink: string;
  };
}

export const CHARACTER_CATALOG: readonly CharacterDefinition[] = [
  {
    id: "curio",
    name: "Curio",
    species: "Panda",
    emoji: "🐼",
    personality:
      "A calm, observant panda who takes notes in the margins and celebrates every insight with quiet warmth.",
    tagline: "Your steady reading companion",
    unlock_coins: 0,
    is_default: true,
    palette: {
      aura: "#E9E1F8",
      accent: "#8875B9",
      surface: "#F6F2FC",
      border: "rgba(136, 117, 185, 0.28)",
      ink: "#4E3E7A",
    },
  },
  {
    id: "fynix",
    name: "Fynix",
    species: "Fox",
    emoji: "🦊",
    personality:
      "Quick-witted and sharp-eyed, Fynix loves connecting distant ideas and spotting subtle patterns.",
    tagline: "Sharp instincts, curious mind",
    unlock_coins: 50,
    is_default: false,
    palette: {
      aura: "#F4D9CD",
      accent: "#D98F7C",
      surface: "#FDF5F1",
      border: "rgba(217, 143, 124, 0.34)",
      ink: "#8E4B39",
    },
  },
  {
    id: "ollie",
    name: "Ollie",
    species: "Owl",
    emoji: "🦉",
    personality:
      "Thoughtful and unhurried, Ollie thrives on deep questions, clean logic, and late-evening reading.",
    tagline: "Quiet focus for deep dives",
    unlock_coins: 100,
    is_default: false,
    palette: {
      aura: "#DCE8F5",
      accent: "#5F83B3",
      surface: "#F2F7FC",
      border: "rgba(95, 131, 179, 0.32)",
      ink: "#36567F",
    },
  },
  {
    id: "mochi",
    name: "Mochi",
    species: "Frog",
    emoji: "🐸",
    personality:
      "Easygoing and persistently cheerful, Mochi turns tricky concepts into refreshing aha moments.",
    tagline: "Calm leaps toward mastery",
    unlock_coins: 175,
    is_default: false,
    palette: {
      aura: "#D9EDE2",
      accent: "#6C9B83",
      surface: "#F2F9F5",
      border: "rgba(108, 155, 131, 0.34)",
      ink: "#36634D",
    },
  },
  {
    id: "pip",
    name: "Pip",
    species: "Chick",
    emoji: "🐥",
    personality:
      "Bright, inquisitive, and endlessly energetic—Pip approaches every new subject with fresh momentum.",
    tagline: "Small spark, bright energy",
    unlock_coins: 275,
    is_default: false,
    palette: {
      aura: "#F7E9B5",
      accent: "#C9A13B",
      surface: "#FEFBF0",
      border: "rgba(201, 161, 59, 0.34)",
      ink: "#7D6117",
    },
  },
  {
    id: "bloop",
    name: "Bloop",
    species: "Whale",
    emoji: "🐳",
    personality:
      "Serene and expansive, Bloop collects wide-ranging knowledge from every ocean of inquiry.",
    tagline: "Vast curiosity, gentle pace",
    unlock_coins: 400,
    is_default: false,
    palette: {
      aura: "#D3ECEE",
      accent: "#4E8E98",
      surface: "#F0F9FA",
      border: "rgba(78, 142, 152, 0.34)",
      ink: "#2E6068",
    },
  },
] as const;

export const CHARACTER_IDS: readonly CharacterId[] = CHARACTER_CATALOG.map((c) => c.id);

export const CHARACTER_BY_ID: Record<CharacterId, CharacterDefinition> = CHARACTER_CATALOG.reduce(
  (acc, item) => {
    acc[item.id] = item;
    return acc;
  },
  {} as Record<CharacterId, CharacterDefinition>
);

export function getCharacterById(id?: string | null): CharacterDefinition {
  if (id && id in CHARACTER_BY_ID) {
    return CHARACTER_BY_ID[id as CharacterId];
  }
  return CHARACTER_BY_ID.curio;
}

export function computeUnlockedCharacterIds(
  lifetimeCoinsEarned: number,
  existingUnlocked: string[] = []
): CharacterId[] {
  const safeLifetime = Math.max(0, Math.floor(lifetimeCoinsEarned));
  const set = new Set<CharacterId>(["curio"]);
  for (const id of existingUnlocked) {
    if (id in CHARACTER_BY_ID) {
      set.add(id as CharacterId);
    }
  }
  for (const def of CHARACTER_CATALOG) {
    if (safeLifetime >= def.unlock_coins) {
      set.add(def.id);
    }
  }
  return CHARACTER_CATALOG.map((c) => c.id).filter((id) => set.has(id));
}
