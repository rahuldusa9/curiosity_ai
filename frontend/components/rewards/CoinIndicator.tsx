"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useAppStore } from "@/stores/useAppStore";
import { getCharacterById } from "@/lib/characters";

export function CoinGlyph({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <circle cx="12" cy="12" r="9.5" fill="#F2C864" stroke="#8C6715" strokeWidth="1.6" />
      <circle cx="12" cy="12" r="6.5" stroke="#B68A25" strokeWidth="1.2" opacity="0.85" />
      <path
        d="M12 7.8 L13.1 10.6 L16 11.4 L13.1 12.2 L12 15 L10.9 12.2 L8 11.4 L10.9 10.6 Z"
        fill="#FFF7D6"
      />
    </svg>
  );
}

export function CoinIndicator() {
  const rewards = useAppStore((s) => s.rewards);
  const coinPulseTick = useAppStore((s) => s.coinPulseTick);
  const [pulsing, setPulsing] = useState(false);

  const balance = rewards?.coin_balance ?? 0;
  const activeCompanion = getCharacterById(rewards?.selected_character_id);

  useEffect(() => {
    if (coinPulseTick === 0) return;
    setPulsing(true);
    const timer = window.setTimeout(() => setPulsing(false), 520);
    return () => window.clearTimeout(timer);
  }, [coinPulseTick]);

  return (
    <Link
      href="/characters"
      aria-label={`Coins balance: ${balance}. Open character collection (${activeCompanion.name} active).`}
      title={`${balance} coins · ${activeCompanion.name} active`}
      className={`inline-flex items-center gap-1.5 rounded-control border border-[#C9A13B]/35 bg-[#FEF9E6] px-2.5 sm:px-3 py-1.5 text-xs font-semibold text-[#5E460D] whitespace-nowrap shrink-0 transition-colors hover:bg-[#F9EEBF] ${
        pulsing ? "animate-coin-pop border-[#C9A13B]" : ""
      }`}
    >
      <CoinGlyph className="h-4 w-4 shrink-0" />
      <span className="font-mono tabular-nums">{balance}</span>
    </Link>
  );
}
