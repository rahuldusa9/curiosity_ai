import type { Metadata } from "next";
import { CharacterCollectionView } from "@/components/characters/CharacterCollectionView";

export const metadata: Metadata = {
  title: "Companions · Curiosity",
  description:
    "View your coin balance, unlock reading companions through Knowledge quizzes, and choose your active quiz partner.",
};

export default function CharactersPage() {
  return <CharacterCollectionView />;
}
