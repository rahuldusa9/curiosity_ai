"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, Check, Lock, Sparkles } from "lucide-react";
import { fetchRewards, selectCompanionCharacter } from "@/lib/api";
import { CHARACTER_BY_ID, type CharacterId } from "@/lib/characters";
import type { UserRewardsSummary } from "@/schemas/content";
import { useAppStore } from "@/stores/useAppStore";
import { CompanionMascot } from "@/components/characters/CompanionMascot";
import { CoinGlyph } from "@/components/rewards/CoinIndicator";
import { Button, ProgressBar, SurfaceCard } from "@/components/ui/DesignPrimitives";

export function CharacterCollectionView() {
  const sessionReady = useAppStore((s) => s.sessionReady);
  const storeRewards = useAppStore((s) => s.rewards);
  const setStoreRewards = useAppStore((s) => s.setRewards);

  const [rewards, setRewards] = useState<UserRewardsSummary | null>(storeRewards);
  const [loading, setLoading] = useState(!storeRewards);
  const [selectingId, setSelectingId] = useState<CharacterId | null>(null);
  const [feedback, setFeedback] = useState<{ kind: "ok" | "err"; text: string } | null>(null);

  const loadRewards = useCallback(async () => {
    try {
      const data = await fetchRewards();
      setRewards(data);
      setStoreRewards(data);
    } catch {
      // Retain existing store state
    } finally {
      setLoading(false);
    }
  }, [setStoreRewards]);

  useEffect(() => {
    void loadRewards();
  }, [sessionReady, loadRewards]);

  const handleEquip = async (characterId: CharacterId) => {
    setSelectingId(characterId);
    setFeedback(null);
    try {
      const updated = await selectCompanionCharacter(characterId);
      setRewards(updated);
      setStoreRewards(updated);
      const def = CHARACTER_BY_ID[characterId];
      setFeedback({
        kind: "ok",
        text: `${def.name} is now your active quiz companion.`,
      });
    } catch (err) {
      setFeedback({
        kind: "err",
        text: err instanceof Error ? err.message : "Could not equip that companion.",
      });
    } finally {
      setSelectingId(null);
    }
  };

  const unlockedCount = rewards?.unlocked_character_ids.length ?? 1;
  const totalCount = rewards?.characters.length ?? 6;
  const activeId = rewards?.selected_character_id ?? "curio";
  const activeDef = CHARACTER_BY_ID[activeId] || CHARACTER_BY_ID.curio;

  return (
    <div className="scroll-centered h-full w-full overflow-y-auto px-4 py-6 sm:px-6 sm:py-9">
      <div className="mx-auto w-full max-w-4xl space-y-6 pb-8">
        {/* Editorial Heading */}
        <header className="space-y-2">
          <div className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.06em] text-[#6D59A2]">
            <Sparkles className="h-3.5 w-3.5" />
            <span>Companion Collection</span>
          </div>
          <h1 className="font-editorial text-3xl sm:text-4xl font-semibold tracking-tight text-[#292735]">
            Your Reading Companions
          </h1>
          <p className="max-w-2xl text-sm leading-relaxed text-[#625F6E]">
            Earn coins from Knowledge quizzes (+5 correct, −1 wrong). Unlocks are permanent and
            based on lifetime coins earned—switching companions is always free.
          </p>
        </header>

        {/* Summary Metrics Strip */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <SurfaceCard className="p-4 sm:p-5 flex items-center justify-between gap-3 bg-[#FEFBF0]">
            <div className="space-y-0.5">
              <div className="text-xs font-medium text-[#7D6117]">Current Balance</div>
              <div className="font-editorial text-2xl sm:text-3xl font-semibold tabular-nums text-[#292735]">
                {rewards?.coin_balance ?? 0}
              </div>
              <div className="text-[11px] text-[#7D6117]/85">Quiz coins available</div>
            </div>
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-[#C9A13B]/30 bg-[#F7E9B5]/65">
              <CoinGlyph className="h-6 w-6" />
            </div>
          </SurfaceCard>

          <SurfaceCard className="p-4 sm:p-5 flex items-center justify-between gap-3">
            <div className="space-y-0.5">
              <div className="text-xs font-medium text-[#625F6E]">Lifetime Earned</div>
              <div className="font-editorial text-2xl sm:text-3xl font-semibold tabular-nums text-[#292735]">
                {rewards?.lifetime_coins_earned ?? 0}
              </div>
              <div className="text-[11px] text-[#625F6E]">Counts toward permanent unlocks</div>
            </div>
            <div className="font-mono tabular-nums text-xs font-semibold text-[#4D7D65]">
              {unlockedCount}/{totalCount}
            </div>
          </SurfaceCard>

          <SurfaceCard className="p-4 sm:p-5 flex items-center gap-3.5">
            <CompanionMascot
              characterId={activeDef.id}
              expression="happy"
              size={58}
              animated={false}
            />
            <div className="min-w-0 space-y-0.5">
              <div className="text-xs font-medium text-[#625F6E]">Active Companion</div>
              <div className="truncate font-editorial text-xl font-semibold text-[#292735]">
                {activeDef.name} {activeDef.emoji}
              </div>
              <div className="truncate text-[11px] text-[#6D59A2]">{activeDef.tagline}</div>
            </div>
          </SurfaceCard>
        </div>

        {feedback ? (
          <div
            role="status"
            className={`rounded-[14px] border px-4 py-3 text-sm font-medium ${
              feedback.kind === "ok"
                ? "border-[#6C9B83]/45 bg-[#D9EDE2]/55 text-[#292735]"
                : "border-[#D98F7C]/55 bg-[#F4D9CD]/55 text-[#8A3224]"
            }`}
          >
            {feedback.text}
          </div>
        ) : null}

        {/* Collection Grid */}
        {loading && !rewards ? (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {[0, 1, 2, 3, 4, 5].map((i) => (
              <div
                key={i}
                className="h-72 rounded-[18px] border border-[#292735]/8 bg-[#FFFDF9] p-5 animate-pulse"
              />
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {(rewards?.characters || []).map((item) => {
              const def = CHARACTER_BY_ID[item.id];
              const isSelected = item.selected;
              const isBusy = selectingId === item.id;

              return (
                <SurfaceCard
                  key={item.id}
                  className={`relative flex flex-col justify-between p-5 transition-all duration-200 ${
                    item.unlocked
                      ? isSelected
                        ? "border-[#8875B9] ring-1 ring-[#8875B9]/30 shadow-editorial"
                        : "hover:-translate-y-0.5 hover:shadow-editorial"
                      : "bg-[#F5F3EE] border-[#292735]/10"
                  }`}
                  style={
                    item.unlocked
                      ? {
                          backgroundImage: `linear-gradient(165deg, ${def.palette.surface} 0%, #FFFDF9 65%)`,
                        }
                      : undefined
                  }
                >
                  <div className="space-y-4">
                    {/* Top Meta Line */}
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-medium text-[#625F6E]">{item.species}</span>
                      {item.unlocked ? (
                        <span
                          className="inline-flex items-center gap-1 font-semibold"
                          style={{ color: isSelected ? "#6D59A2" : "#3E6B55" }}
                        >
                          <Check className="h-3.5 w-3.5" />
                          <span>{isSelected ? "Active" : "Unlocked"}</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 font-mono tabular-nums text-[#777481]">
                          <Lock className="h-3 w-3" />
                          <span>{item.unlock_coins} coins</span>
                        </span>
                      )}
                    </div>

                    {/* Illustration */}
                    <div className="flex justify-center py-1">
                      <CompanionMascot
                        characterId={item.id}
                        expression={isSelected ? "excited" : "happy"}
                        size={112}
                        muted={!item.unlocked}
                        animated={item.unlocked && isSelected}
                      />
                    </div>

                    {/* Name & Personality */}
                    <div className="space-y-1.5 text-center">
                      <h2
                        className={`font-editorial text-xl font-semibold ${
                          item.unlocked ? "text-[#292735]" : "text-[#686575]"
                        }`}
                      >
                        {item.name} <span aria-hidden="true">{item.emoji}</span>
                      </h2>
                      <p
                        className={`text-xs leading-relaxed ${
                          item.unlocked ? "text-[#625F6E]" : "text-[#777481]"
                        }`}
                      >
                        {item.personality}
                      </p>
                    </div>
                  </div>

                  {/* Footer Action or Progress */}
                  <div className="mt-5 pt-4 border-t border-[#292735]/8">
                    {item.unlocked ? (
                      <Button
                        type="button"
                        variant={isSelected ? "secondary" : "primary"}
                        disabled={isSelected || isBusy}
                        onClick={() => void handleEquip(item.id)}
                        className={`w-full ${
                          !isSelected
                            ? "bg-[#292735] text-[#FFFDF9] hover:bg-[#3A374B]"
                            : "bg-[#E9E1F8]/70 border-[#8875B9]/40 text-[#4E3E7A]"
                        }`}
                      >
                        {isSelected ? (
                          <>
                            <Check className="h-4 w-4" />
                            <span>Equipped</span>
                          </>
                        ) : isBusy ? (
                          <span>Equipping...</span>
                        ) : (
                          <span>Equip {item.name}</span>
                        )}
                      </Button>
                    ) : (
                      <div className="space-y-2">
                        <div className="flex items-center justify-between text-[11px] font-mono tabular-nums text-[#686575]">
                          <span>
                            {rewards?.lifetime_coins_earned ?? 0} / {item.unlock_coins}
                          </span>
                          <span>{item.coins_remaining} to go</span>
                        </div>
                        <ProgressBar
                          value={item.progress_percent}
                          max={100}
                          accentColor={def.palette.accent}
                          label={`${item.name} unlock progress`}
                        />
                      </div>
                    )}
                  </div>
                </SurfaceCard>
              );
            })}
          </div>
        )}

        {/* Recent Coin Activity */}
        <SurfaceCard className="p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-editorial text-xl font-semibold text-[#292735]">
                Recent Coin Activity
              </h2>
              <p className="text-xs text-[#625F6E]">
                Every Knowledge quiz question awards +5 coins if correct or deducts −1 coin if
                incorrect, counted once.
              </p>
            </div>
            <Link
              href="/knowledge"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#6D59A2] hover:text-[#292735]"
            >
              <span>Go to Knowledge</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          {!rewards || rewards.recent_transactions.length === 0 ? (
            <p className="text-sm text-[#625F6E]">
              Complete a quiz after reading 10 flash cards in Knowledge to earn your first coins.
            </p>
          ) : (
            <div className="space-y-2">
              {rewards.recent_transactions.slice(0, 8).map((tx) => {
                const isGain = tx.outcome === "correct";
                return (
                  <div
                    key={tx.tx_id}
                    className="flex items-center justify-between gap-3 rounded-[12px] border border-[#292735]/8 bg-[#FAF8F3] px-4 py-2.5 text-sm"
                  >
                    <div className="min-w-0">
                      <div className="truncate font-medium text-[#292735]">{tx.topic}</div>
                      <div className="text-[11px] text-[#625F6E]">
                        {isGain ? "Correct quiz answer" : "Incorrect quiz answer"}
                      </div>
                    </div>
                    <div className="flex items-center gap-3 shrink-0 font-mono tabular-nums text-xs">
                      <span
                        className={`font-semibold ${
                          isGain ? "text-[#3E6B55]" : "text-[#9F3A2B]"
                        }`}
                      >
                        {isGain
                          ? `+${tx.applied_delta}`
                          : tx.applied_delta === 0
                          ? "0"
                          : `${tx.applied_delta}`}
                      </span>
                      <span className="text-[#777481]">Bal {tx.balance_after}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </SurfaceCard>
      </div>
    </div>
  );
}
