"use client";

import React, { useState } from "react";
import { Check, Sparkles, X } from "lucide-react";
import { getCharacterById, type CharacterId } from "@/lib/characters";
import { selectCompanionCharacter } from "@/lib/api";
import { useAppStore } from "@/stores/useAppStore";
import { CompanionMascot } from "@/components/characters/CompanionMascot";
import { Button } from "@/components/ui/DesignPrimitives";

interface UnlockCelebrationModalProps {
  characterId: CharacterId;
  onClose: () => void;
  onEquipped?: (characterId: CharacterId) => void;
}

const CONFETTI_PIECES = [
  { left: "14%", color: "#8875B9", x: "-26px", y: "120px", r: "-180deg", delay: "0ms" },
  { left: "26%", color: "#F2C864", x: "-14px", y: "145px", r: "220deg", delay: "70ms" },
  { left: "38%", color: "#6C9B83", x: "18px", y: "130px", r: "160deg", delay: "30ms" },
  { left: "52%", color: "#D98F7C", x: "-10px", y: "155px", r: "-240deg", delay: "110ms" },
  { left: "64%", color: "#5F83B3", x: "22px", y: "125px", r: "210deg", delay: "50ms" },
  { left: "76%", color: "#F2C864", x: "30px", y: "140px", r: "-150deg", delay: "90ms" },
  { left: "86%", color: "#8875B9", x: "14px", y: "118px", r: "260deg", delay: "20ms" },
];

export function UnlockCelebrationModal({
  characterId,
  onClose,
  onEquipped,
}: UnlockCelebrationModalProps) {
  const def = getCharacterById(characterId);
  const setRewards = useAppStore((s) => s.setRewards);
  const [equipping, setEquipping] = useState(false);
  const [equipped, setEquipped] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleEquip = async () => {
    setEquipping(true);
    setError(null);
    try {
      const updated = await selectCompanionCharacter(def.id);
      setRewards(updated);
      setEquipped(true);
      onEquipped?.(def.id);
      window.setTimeout(() => onClose(), 550);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not equip companion right now.");
    } finally {
      setEquipping(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Unlocked ${def.name}`}
      className="fixed inset-0 z-[70] flex items-center justify-center bg-[#292735]/45 px-4 py-6 backdrop-blur-sm"
    >
      <div
        className="relative w-full max-w-md overflow-hidden rounded-[22px] border border-[#292735]/12 bg-[#FFFDF9] p-6 sm:p-8 text-center shadow-editorial animate-curio-pop"
        style={{
          backgroundImage: `linear-gradient(160deg, ${def.palette.aura}75 0%, #FFFDF9 56%, #FEFBF0 100%)`,
        }}
      >
        {/* Subtle pastel confetti drift */}
        <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-44 overflow-hidden">
          {CONFETTI_PIECES.map((piece, idx) => (
            <span
              key={idx}
              className="animate-confetti-drift absolute top-0 h-2.5 w-1.5 rounded-[2px]"
              style={
                {
                  left: piece.left,
                  backgroundColor: piece.color,
                  animationDelay: piece.delay,
                  "--confetti-x": piece.x,
                  "--confetti-y": piece.y,
                  "--confetti-r": piece.r,
                } as React.CSSProperties
              }
            />
          ))}
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="Dismiss unlock message"
          className="absolute right-4 top-4 flex h-8 w-8 items-center justify-center rounded-control text-[#625F6E] transition-colors hover:bg-[#292735]/8 hover:text-[#292735]"
        >
          <X className="h-4 w-4" />
        </button>

        <div className="relative z-10 flex flex-col items-center space-y-4">
          <div className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.06em] text-[#6D59A2]">
            <Sparkles className="h-3.5 w-3.5" />
            <span>New Companion Unlocked</span>
          </div>

          <CompanionMascot
            characterId={def.id}
            expression="celebrating"
            size={140}
            label={`${def.name} the ${def.species.toLowerCase()} unlocked`}
          />

          <div className="space-y-1.5">
            <h3 className="font-editorial text-2xl sm:text-3xl font-semibold text-[#292735]">
              {def.name} {def.emoji}
            </h3>
            <p className="text-xs font-medium text-[#625F6E]">
              {def.species} · Unlocked at{" "}
              <span className="font-mono tabular-nums">{def.unlock_coins}</span> lifetime coins
            </p>
            <p className="mx-auto max-w-xs pt-1 text-sm leading-relaxed text-[#292735]/85">
              {def.personality}
            </p>
          </div>

          {error ? <p className="text-xs text-[#9F3A2B]">{error}</p> : null}

          <div className="flex flex-wrap items-center justify-center gap-2.5 pt-2 w-full">
            <Button
              type="button"
              disabled={equipping || equipped}
              onClick={() => void handleEquip()}
              className="bg-[#8875B9] text-[#FFFDF9] hover:bg-[#7562A8] min-w-[140px]"
            >
              {equipped ? (
                <>
                  <Check className="h-4 w-4" />
                  <span>Equipped</span>
                </>
              ) : equipping ? (
                <span>Equipping...</span>
              ) : (
                <span>Equip {def.name}</span>
              )}
            </Button>
            <Button type="button" variant="secondary" onClick={onClose}>
              Keep current
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
