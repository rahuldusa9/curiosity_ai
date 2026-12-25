"use client";

import React from "react";

export function CuriosityMark({ size = 24 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 28 28"
      fill="none"
      aria-hidden="true"
      className="shrink-0"
    >
      <rect x="2" y="2" width="24" height="24" rx="8" fill="#E9E1F8" />
      <circle cx="14" cy="14" r="7.5" stroke="#292735" strokeWidth="1.6" fill="#FFFDF9" />
      <path
        d="M16.8 11.2L12.1 12.4L11.2 16.8L15.9 15.6L16.8 11.2Z"
        fill="#8875B9"
        stroke="#292735"
        strokeWidth="1.1"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function EditorialHeroIllustration() {
  return (
    <svg
      viewBox="0 0 420 340"
      fill="none"
      aria-hidden="true"
      className="w-full h-auto max-w-[420px] select-none"
    >
      {/* Subtle architectural magazine composition */}
      <rect x="24" y="20" width="372" height="300" rx="18" fill="#FFFDF9" stroke="#292735" strokeOpacity="0.1" />
      {/* Soft pastel editorial blocks */}
      <rect x="44" y="42" width="160" height="122" rx="14" fill="#E9E1F8" />
      <rect x="220" y="42" width="156" height="68" rx="14" fill="#F7E9B5" />
      <rect x="220" y="124" width="156" height="40" rx="12" fill="#D9EDE2" />
      <rect x="44" y="180" width="212" height="118" rx="14" fill="#DCE8F5" />
      <rect x="270" y="180" width="106" height="118" rx="14" fill="#F4D9CD" />

      {/* Geometric compass motif */}
      <circle cx="124" cy="103" r="36" fill="#FFFDF9" stroke="#292735" strokeWidth="1.5" strokeOpacity="0.85" />
      <path
        d="M138 89L114 96L110 117L134 110L138 89Z"
        fill="#8875B9"
        stroke="#292735"
        strokeWidth="1.3"
        strokeLinejoin="round"
      />
      <circle cx="124" cy="103" r="3.5" fill="#FFFDF9" stroke="#292735" strokeWidth="1.3" />

      {/* Abstract magazine lines */}
      <line x1="238" y1="68" x2="342" y2="68" stroke="#292735" strokeWidth="2.4" strokeLinecap="round" strokeOpacity="0.82" />
      <line x1="238" y1="84" x2="314" y2="84" stroke="#292735" strokeWidth="1.8" strokeLinecap="round" strokeOpacity="0.45" />
      <line x1="238" y1="144" x2="334" y2="144" stroke="#292735" strokeWidth="1.8" strokeLinecap="round" strokeOpacity="0.65" />

      {/* Botanical curve + mini bar chart */}
      <path
        d="M68 256C96 256 108 212 142 212C174 212 190 242 228 222"
        stroke="#292735"
        strokeWidth="2"
        strokeLinecap="round"
      />
      <circle cx="142" cy="212" r="4.5" fill="#D98F7C" stroke="#292735" strokeWidth="1.3" />
      <circle cx="228" cy="222" r="4.5" fill="#6C9B83" stroke="#292735" strokeWidth="1.3" />
      <line x1="68" y1="274" x2="180" y2="274" stroke="#292735" strokeWidth="1.5" strokeLinecap="round" strokeOpacity="0.3" />

      {/* Stacked reading pages icon */}
      <rect x="292" y="212" width="62" height="54" rx="10" fill="#FFFDF9" stroke="#292735" strokeWidth="1.3" />
      <line x1="304" y1="229" x2="342" y2="229" stroke="#D98F7C" strokeWidth="2.2" strokeLinecap="round" />
      <line x1="304" y1="241" x2="336" y2="241" stroke="#292735" strokeWidth="1.5" strokeLinecap="round" strokeOpacity="0.5" />
      <line x1="304" y1="251" x2="328" y2="251" stroke="#292735" strokeWidth="1.5" strokeLinecap="round" strokeOpacity="0.35" />
    </svg>
  );
}

export function TopicStudioIllustration() {
  return (
    <svg
      viewBox="0 0 120 88"
      fill="none"
      aria-hidden="true"
      className="h-20 w-auto shrink-0 select-none"
    >
      <rect x="8" y="14" width="66" height="62" rx="12" fill="#DCE8F5" stroke="#292735" strokeOpacity="0.12" />
      <rect x="28" y="8" width="66" height="62" rx="12" fill="#E9E1F8" stroke="#292735" strokeOpacity="0.12" />
      <rect x="46" y="18" width="66" height="62" rx="12" fill="#FFFDF9" stroke="#292735" strokeOpacity="0.16" />
      <line x1="58" y1="36" x2="98" y2="36" stroke="#8875B9" strokeWidth="2.4" strokeLinecap="round" />
      <line x1="58" y1="48" x2="92" y2="48" stroke="#292735" strokeWidth="1.6" strokeLinecap="round" strokeOpacity="0.55" />
      <line x1="58" y1="58" x2="84" y2="58" stroke="#292735" strokeWidth="1.6" strokeLinecap="round" strokeOpacity="0.35" />
    </svg>
  );
}
