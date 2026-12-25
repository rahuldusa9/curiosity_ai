"use client";

import React from "react";

export type TopicIllustrationKind =
  | "ai"
  | "physics"
  | "psychology"
  | "economics"
  | "math"
  | "discover";

export function TopicCardIllustration({ kind }: { kind: TopicIllustrationKind }) {
  switch (kind) {
    case "ai":
      return (
        <svg viewBox="0 0 120 110" fill="none" aria-hidden="true" className="h-24 w-24 shrink-0">
          {/* Cute pastel study bot with headphones & laptop */}
          <path d="M58 14V22" stroke="#3B3749" strokeWidth="2.2" strokeLinecap="round" />
          <circle cx="58" cy="12" r="4" fill="#F7E9B5" stroke="#3B3749" strokeWidth="1.6" />
          {/* Headphone cups */}
          <rect x="24" y="34" width="10" height="22" rx="5" fill="#B5A4E3" stroke="#3B3749" strokeWidth="1.8" />
          <rect x="82" y="34" width="10" height="22" rx="5" fill="#B5A4E3" stroke="#3B3749" strokeWidth="1.8" />
          {/* Robot head */}
          <rect x="31" y="23" width="54" height="44" rx="16" fill="#FFFDF9" stroke="#3B3749" strokeWidth="2" />
          <rect x="39" y="32" width="38" height="24" rx="10" fill="#2E2A3D" />
          <circle cx="49" cy="43" r="4.2" fill="#A5E3D0" />
          <circle cx="67" cy="43" r="4.2" fill="#A5E3D0" />
          <circle cx="50.5" cy="41.5" r="1.5" fill="#FFFFFF" />
          <circle cx="68.5" cy="41.5" r="1.5" fill="#FFFFFF" />
          <path d="M54 50C56.5 52.5 59.5 52.5 62 50" stroke="#A5E3D0" strokeWidth="1.8" strokeLinecap="round" />
          {/* Laptop base */}
          <rect x="28" y="72" width="60" height="30" rx="6" fill="#D9D0F2" stroke="#3B3749" strokeWidth="1.8" />
          <circle cx="58" cy="87" r="3.5" fill="#FFFDF9" />
          {/* Little stars */}
          <path d="M18 22L20 17L22 22L27 24L22 26L20 31L18 26L13 24L18 22Z" fill="#F2B84B" />
        </svg>
      );

    case "physics":
      return (
        <svg viewBox="0 0 120 110" fill="none" aria-hidden="true" className="h-24 w-24 shrink-0">
          {/* Telescope gazing at starry cosmos */}
          <path d="M22 22L24 17L26 22L31 24L26 26L24 31L22 26L17 24L22 22Z" fill="#FFFDF9" stroke="#C5982B" strokeWidth="1.2" />
          <circle cx="96" cy="20" r="6" fill="#FFFDF9" stroke="#C5982B" strokeWidth="1.4" />
          <circle cx="38" cy="44" r="2.2" fill="#8875B9" />
          {/* Tripod */}
          <path d="M62 58L44 100M62 58L80 100M62 58V96" stroke="#3B3749" strokeWidth="2.4" strokeLinecap="round" />
          <circle cx="62" cy="58" r="5" fill="#8875B9" stroke="#3B3749" strokeWidth="1.8" />
          {/* Telescope barrel */}
          <g transform="rotate(-28 62 54)">
            <rect x="26" y="43" width="66" height="16" rx="5" fill="#FFFDF9" stroke="#3B3749" strokeWidth="2" />
            <rect x="76" y="40" width="18" height="22" rx="4" fill="#B5A4E3" stroke="#3B3749" strokeWidth="2" />
            <rect x="20" y="46" width="10" height="10" rx="3" fill="#D98F7C" stroke="#3B3749" strokeWidth="1.8" />
          </g>
        </svg>
      );

    case "psychology":
      return (
        <svg viewBox="0 0 120 110" fill="none" aria-hidden="true" className="h-24 w-24 shrink-0">
          {/* Expressive pastel brain with warm curiosity sparks */}
          <path
            d="M52 84V96C52 100 58 102 62 99L66 84"
            fill="#EBA193"
            stroke="#3B3749"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
          <path
            d="M42 74C28 74 22 63 26 52C22 42 29 30 41 30C46 21 60 20 68 27C79 25 91 34 90 46C97 54 93 69 81 72C75 80 57 81 42 74Z"
            fill="#F2A99D"
            stroke="#3B3749"
            strokeWidth="2"
            strokeLinejoin="round"
          />
          {/* Brain folds */}
          <path
            d="M44 37C50 42 48 52 40 55M62 32C60 42 66 50 75 48M56 54C56 62 63 68 71 66"
            stroke="#3B3749"
            strokeWidth="1.7"
            strokeLinecap="round"
          />
          {/* Little heart & spark */}
          <path
            d="M17 44C14 40 19 36 22 39C25 36 30 40 27 44L22 49L17 44Z"
            fill="#D98F7C"
            stroke="#3B3749"
            strokeWidth="1.4"
          />
          <path d="M98 28L100 23L102 28L107 30L102 32L100 37L98 32L93 30L98 28Z" fill="#FFFDF9" stroke="#9E5543" strokeWidth="1.3" />
        </svg>
      );

    case "economics":
      return (
        <svg viewBox="0 0 120 110" fill="none" aria-hidden="true" className="h-24 w-24 shrink-0">
          {/* Strategic twin coffee cups + equilibrium arc */}
          <path d="M26 30C45 14 75 14 94 30" stroke="#3E6B55" strokeWidth="2" strokeDasharray="4 4" strokeLinecap="round" />
          <circle cx="60" cy="18" r="4" fill="#F7E9B5" stroke="#3B3749" strokeWidth="1.5" />
          {/* Left shop cup */}
          <g transform="translate(18, 42)">
            <path d="M28 12C35 12 35 24 28 24" stroke="#3B3749" strokeWidth="2" strokeLinecap="round" />
            <rect x="4" y="6" width="24" height="30" rx="5" fill="#FFFDF9" stroke="#3B3749" strokeWidth="1.8" />
            <path d="M10 17H22M10 23H19" stroke="#6C9B83" strokeWidth="2" strokeLinecap="round" />
          </g>
          {/* Right shop cup */}
          <g transform="translate(66, 42)">
            <path d="M28 12C35 12 35 24 28 24" stroke="#3B3749" strokeWidth="2" strokeLinecap="round" />
            <rect x="4" y="6" width="24" height="30" rx="5" fill="#F7E9B5" stroke="#3B3749" strokeWidth="1.8" />
            <path d="M10 17H22M10 23H19" stroke="#3B3749" strokeWidth="2" strokeLinecap="round" />
          </g>
          <line x1="16" y1="84" x2="104" y2="84" stroke="#3B3749" strokeWidth="2" strokeLinecap="round" />
        </svg>
      );

    case "math":
      return (
        <svg viewBox="0 0 120 110" fill="none" aria-hidden="true" className="h-24 w-24 shrink-0">
          {/* Bayesian curves & interlocking probability circles */}
          <rect x="18" y="20" width="84" height="68" rx="14" fill="#FFFDF9" stroke="#3B3749" strokeWidth="1.8" />
          <circle cx="48" cy="54" r="19" fill="#E9E1F8" fillOpacity="0.85" stroke="#6D59A2" strokeWidth="1.8" />
          <circle cx="72" cy="54" r="19" fill="#D9EDE2" fillOpacity="0.8" stroke="#3E6B55" strokeWidth="1.8" />
          <path d="M60 39C64 44 64 64 60 69C56 64 56 44 60 39Z" fill="#8875B9" opacity="0.45" />
          <circle cx="94" cy="24" r="4" fill="#D98F7C" stroke="#3B3749" strokeWidth="1.4" />
        </svg>
      );

    case "discover":
    default:
      return (
        <svg viewBox="0 0 120 110" fill="none" aria-hidden="true" className="h-24 w-24 shrink-0">
          {/* Floating stacked pastel story cards + compass */}
          <rect x="18" y="34" width="56" height="58" rx="12" transform="rotate(-7 18 34)" fill="#F7E9B5" stroke="#3B3749" strokeWidth="1.8" />
          <rect x="34" y="24" width="58" height="62" rx="12" fill="#E9E1F8" stroke="#3B3749" strokeWidth="1.8" />
          <circle cx="63" cy="50" r="14" fill="#FFFDF9" stroke="#3B3749" strokeWidth="1.8" />
          <path d="M70 43L58 47L56 57L68 53L70 43Z" fill="#8875B9" stroke="#3B3749" strokeWidth="1.3" strokeLinejoin="round" />
          <line x1="46" y1="73" x2="80" y2="73" stroke="#3B3749" strokeWidth="2" strokeLinecap="round" />
          <path d="M96 20L98 15L100 20L105 22L100 24L98 29L96 24L91 22L96 20Z" fill="#D98F7C" />
        </svg>
      );
  }
}
