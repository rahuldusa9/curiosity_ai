"use client";

import React, { useId } from "react";
import { getCharacterById, type CharacterId } from "@/lib/characters";
import { CurioMascot, type CurioExpression } from "@/components/quiz/CurioMascot";

export type CompanionExpression = CurioExpression;

interface CompanionMascotProps {
  characterId?: CharacterId | string | null;
  expression?: CompanionExpression;
  size?: number;
  className?: string;
  label?: string;
  muted?: boolean;
  animated?: boolean;
}

function EyePair({
  expression,
  lx,
  rx,
  y,
  radius = 6,
  uid,
}: {
  expression: CompanionExpression;
  lx: number;
  rx: number;
  y: number;
  radius?: number;
  uid: string;
}) {
  if (expression === "celebrating" || expression === "excited") {
    return (
      <g stroke="#3B3749" strokeWidth="2.8" strokeLinecap="round" fill="none">
        <path d={`M${lx - radius} ${y + 2} Q${lx} ${y - radius} ${lx + radius} ${y + 2}`} />
        <path d={`M${rx - radius} ${y + 2} Q${rx} ${y - radius} ${rx + radius} ${y + 2}`} />
      </g>
    );
  }

  return (
    <g>
      <circle cx={lx} cy={y} r={radius} fill={`url(#eye-${uid})`} />
      <circle cx={rx} cy={y} r={radius} fill={`url(#eye-${uid})`} />
      <circle cx={lx - radius * 0.3} cy={y - radius * 0.3} r={radius * 0.33} fill="#FFFFFF" />
      <circle cx={rx - radius * 0.3} cy={y - radius * 0.3} r={radius * 0.33} fill="#FFFFFF" />
      <circle cx={lx + radius * 0.28} cy={y + radius * 0.32} r={radius * 0.16} fill="#FFFFFF" opacity="0.7" />
      <circle cx={rx + radius * 0.28} cy={y + radius * 0.32} r={radius * 0.16} fill="#FFFFFF" opacity="0.7" />
    </g>
  );
}

function MoodAccents({
  expression,
  color,
}: {
  expression: CompanionExpression;
  color: string;
}) {
  if (expression === "celebrating") {
    return (
      <g className="animate-doodle-twinkle">
        <path d="M24 30 L26 23 L28 30 L35 32 L28 34 L26 41 L24 34 L17 32 Z" fill="#F2C864" />
        <path d="M114 26 L115.6 21 L117.2 26 L122 27.6 L117.2 29.2 L115.6 34 L114 29.2 L109 27.6 Z" fill={color} />
        <circle cx="32" cy="54" r="3" fill="#D98F7C" opacity="0.85" />
        <circle cx="110" cy="52" r="2.8" fill="#6C9B83" opacity="0.85" />
      </g>
    );
  }
  if (expression === "excited") {
    return (
      <g>
        <path d="M111 28 L112.5 23 L114 28 L119 29.5 L114 31 L112.5 36 L111 31 L106 29.5 Z" fill={color} />
        <circle cx="28" cy="34" r="2.8" fill="#F2C864" opacity="0.9" />
      </g>
    );
  }
  if (expression === "thinking") {
    return (
      <g fill={color} opacity="0.65">
        <circle cx="109" cy="34" r="2.5" />
        <circle cx="116" cy="26" r="3.8" />
        <circle cx="123" cy="18" r="2.2" />
      </g>
    );
  }
  if (expression === "confused") {
    return (
      <text
        x="108"
        y="36"
        fontSize="20"
        fontWeight="700"
        fill={color}
        fontFamily="serif"
      >
        ?
      </text>
    );
  }
  return null;
}

function FynixSvg({ expression, uid }: { expression: CompanionExpression; uid: string }) {
  const tilt = expression === "thinking" || expression === "confused" ? -5 : 0;
  return (
    <svg viewBox="0 0 140 140" className="h-full w-full overflow-visible drop-shadow-[0_6px_14px_rgba(41,39,53,0.08)]" fill="none">
      <defs>
        <radialGradient id={`eye-${uid}`} cx="35%" cy="30%" r="70%">
          <stop offset="0%" stopColor="#58526B" />
          <stop offset="100%" stopColor="#2A2736" />
        </radialGradient>
        <linearGradient id={`fox-fur-${uid}`} x1="20" y1="20" x2="120" y2="120" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#E9A286" />
          <stop offset="100%" stopColor="#C97356" />
        </linearGradient>
      </defs>
      <circle cx="70" cy="74" r="54" fill={expression === "celebrating" ? "#F7E9B5" : "#F4D9CD"} opacity="0.72" />
      <MoodAccents expression={expression} color="#C97356" />

      <g transform={`rotate(${tilt} 70 76)`}>
        {/* Fluffy Tail */}
        <path
          d="M98 108 C120 105, 128 84, 118 68 C111 76, 102 86, 94 94 Z"
          fill={`url(#fox-fur-${uid})`}
          stroke="#3B3749"
          strokeWidth="2.6"
          strokeLinejoin="round"
        />
        <path
          d="M118 68 C116 74, 113 80, 109 84 C113 84, 118 82, 121 79 C122 75, 120 71, 118 68 Z"
          fill="#FFFDF9"
          stroke="#3B3749"
          strokeWidth="2"
          strokeLinejoin="round"
        />

        {/* Body */}
        <ellipse cx="70" cy="103" rx="28" ry="23" fill={`url(#fox-fur-${uid})`} stroke="#3B3749" strokeWidth="2.6" />
        <ellipse cx="70" cy="106" rx="16" ry="16" fill="#FFF7EE" />

        {/* Little scarf */}
        <path d="M47 91 Q70 100 93 91 L90 98 Q70 106 50 98 Z" fill="#6D59A2" stroke="#3B3749" strokeWidth="2.1" strokeLinejoin="round" />
        <path d="M80 97 L84 111 L76 110 L75 98 Z" fill="#8875B9" stroke="#3B3749" strokeWidth="2" strokeLinejoin="round" />

        {/* Ears */}
        <path d="M35 58 L28 24 L56 42 Z" fill={`url(#fox-fur-${uid})`} stroke="#3B3749" strokeWidth="2.6" strokeLinejoin="round" />
        <path d="M37 50 L33 32 L50 43 Z" fill="#FFF7EE" />
        <path d="M105 58 L112 24 L84 42 Z" fill={`url(#fox-fur-${uid})`} stroke="#3B3749" strokeWidth="2.6" strokeLinejoin="round" />
        <path d="M103 50 L107 32 L90 43 Z" fill="#FFF7EE" />

        {/* Head */}
        <path
          d="M32 68 C32 45, 50 38, 70 38 C90 38, 108 45, 108 68 C108 82, 92 94, 70 94 C48 94, 32 82, 32 68 Z"
          fill={`url(#fox-fur-${uid})`}
          stroke="#3B3749"
          strokeWidth="2.6"
        />
        {/* Cream cheek tufts & muzzle */}
        <path
          d="M34 72 C46 70, 58 70, 70 60 C82 70, 94 70, 106 72 C104 84, 89 94, 70 94 C51 94, 36 84, 34 72 Z"
          fill="#FFF7EE"
        />
        {/* Cheeks */}
        <ellipse cx="46" cy="76" rx="6" ry="3.8" fill="#E89A8A" opacity="0.45" />
        <ellipse cx="94" cy="76" rx="6" ry="3.8" fill="#E89A8A" opacity="0.45" />

        <EyePair expression={expression} lx={53} rx={87} y={64} radius={5.6} uid={uid} />

        {/* Nose & Mouth */}
        <path d="M65 73 L75 73 L70 79 Z" fill="#3B3749" stroke="#3B3749" strokeWidth="1.5" strokeLinejoin="round" />
        {expression === "confused" ? (
          <path d="M64 85 Q70 81 76 85" stroke="#3B3749" strokeWidth="2.1" strokeLinecap="round" fill="none" />
        ) : (
          <path d="M62 82 Q66 87 70 82 Q74 87 78 82" stroke="#3B3749" strokeWidth="2.1" strokeLinecap="round" fill="none" />
        )}

        {/* Little feet */}
        <ellipse cx="56" cy="123" rx="8.5" ry="5" fill="#4E4257" stroke="#3B3749" strokeWidth="2" />
        <ellipse cx="84" cy="123" rx="8.5" ry="5" fill="#4E4257" stroke="#3B3749" strokeWidth="2" />
      </g>
    </svg>
  );
}

function OllieSvg({ expression, uid }: { expression: CompanionExpression; uid: string }) {
  const tilt = expression === "thinking" || expression === "confused" ? 4 : 0;
  return (
    <svg viewBox="0 0 140 140" className="h-full w-full overflow-visible drop-shadow-[0_6px_14px_rgba(41,39,53,0.08)]" fill="none">
      <defs>
        <radialGradient id={`eye-${uid}`} cx="35%" cy="30%" r="70%">
          <stop offset="0%" stopColor="#58526B" />
          <stop offset="100%" stopColor="#2A2736" />
        </radialGradient>
        <linearGradient id={`owl-body-${uid}`} x1="35" y1="24" x2="105" y2="124" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#8AA8CE" />
          <stop offset="100%" stopColor="#5F83B3" />
        </linearGradient>
      </defs>
      <circle cx="70" cy="74" r="54" fill={expression === "celebrating" ? "#F7E9B5" : "#DCE8F5"} opacity="0.82" />
      <MoodAccents expression={expression} color="#4F719E" />

      <g transform={`rotate(${tilt} 70 76)`}>
        {/* Ear tufts */}
        <path d="M40 46 L34 26 L55 37 Z" fill="#5F83B3" stroke="#3B3749" strokeWidth="2.6" strokeLinejoin="round" />
        <path d="M100 46 L106 26 L85 37 Z" fill="#5F83B3" stroke="#3B3749" strokeWidth="2.6" strokeLinejoin="round" />

        {/* Wings */}
        <ellipse cx="34" cy="84" rx="11" ry="21" transform="rotate(14 34 84)" fill="#4D6F9D" stroke="#3B3749" strokeWidth="2.5" />
        <ellipse cx="106" cy="84" rx="11" ry="21" transform="rotate(-14 106 84)" fill="#4D6F9D" stroke="#3B3749" strokeWidth="2.5" />

        {/* Plump owl body */}
        <ellipse cx="70" cy="76" rx="37" ry="44" fill={`url(#owl-body-${uid})`} stroke="#3B3749" strokeWidth="2.6" />

        {/* Cream belly with subtle scallop feather arcs */}
        <ellipse cx="70" cy="94" rx="25" ry="24" fill="#FBF8F1" />
        <g stroke="#9EB4D1" strokeWidth="1.9" strokeLinecap="round" fill="none">
          <path d="M56 88 Q61 92 66 88" />
          <path d="M74 88 Q79 92 84 88" />
          <path d="M65 98 Q70 102 75 98" />
          <path d="M55 106 Q60 110 65 106" />
          <path d="M75 106 Q80 110 85 106" />
        </g>

        {/* Cream eye disks */}
        <circle cx="53" cy="58" r="16" fill="#FBF8F1" stroke="#3B3749" strokeWidth="2.2" />
        <circle cx="87" cy="58" r="16" fill="#FBF8F1" stroke="#3B3749" strokeWidth="2.2" />

        <EyePair expression={expression} lx={53} rx={87} y={58} radius={5.6} uid={uid} />

        {/* Refined spectacles */}
        <circle cx="53" cy="58" r="14" stroke="#3B3749" strokeWidth="2.4" fill="none" />
        <circle cx="87" cy="58" r="14" stroke="#3B3749" strokeWidth="2.4" fill="none" />
        <path d="M67 58 H73" stroke="#3B3749" strokeWidth="2.4" strokeLinecap="round" />

        {/* Warm beak */}
        <path d="M64 66 L76 66 L70 76 Z" fill="#E3B155" stroke="#3B3749" strokeWidth="2.2" strokeLinejoin="round" />

        {/* Feet */}
        <path d="M56 118 L52 124 M58 118 L58 125 M61 118 L64 124" stroke="#C99238" strokeWidth="3.2" strokeLinecap="round" />
        <path d="M84 118 L80 124 M82 118 L82 125 M79 118 L76 124" stroke="#C99238" strokeWidth="3.2" strokeLinecap="round" />
      </g>
    </svg>
  );
}

function MochiSvg({ expression, uid }: { expression: CompanionExpression; uid: string }) {
  const tilt = expression === "thinking" ? -4 : expression === "confused" ? 4 : 0;
  return (
    <svg viewBox="0 0 140 140" className="h-full w-full overflow-visible drop-shadow-[0_6px_14px_rgba(41,39,53,0.08)]" fill="none">
      <defs>
        <radialGradient id={`eye-${uid}`} cx="35%" cy="30%" r="70%">
          <stop offset="0%" stopColor="#58526B" />
          <stop offset="100%" stopColor="#2A2736" />
        </radialGradient>
        <linearGradient id={`frog-body-${uid}`} x1="30" y1="32" x2="110" y2="122" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#9ED0B6" />
          <stop offset="100%" stopColor="#6C9B83" />
        </linearGradient>
      </defs>
      <circle cx="70" cy="76" r="54" fill={expression === "celebrating" ? "#F7E9B5" : "#D9EDE2"} opacity="0.82" />
      <MoodAccents expression={expression} color="#4D7D65" />

      <g transform={`rotate(${tilt} 70 80)`}>
        {/* Top eye bumps */}
        <circle cx="48" cy="48" r="15" fill={`url(#frog-body-${uid})`} stroke="#3B3749" strokeWidth="2.6" />
        <circle cx="92" cy="48" r="15" fill={`url(#frog-body-${uid})`} stroke="#3B3749" strokeWidth="2.6" />
        <circle cx="48" cy="49" r="10.5" fill="#FFFDF9" />
        <circle cx="92" cy="49" r="10.5" fill="#FFFDF9" />

        {/* Little frog feet */}
        <ellipse cx="44" cy="118" rx="14" ry="7" fill="#5D8A73" stroke="#3B3749" strokeWidth="2.4" />
        <ellipse cx="96" cy="118" rx="14" ry="7" fill="#5D8A73" stroke="#3B3749" strokeWidth="2.4" />

        {/* Body */}
        <ellipse cx="70" cy="94" rx="34" ry="26" fill={`url(#frog-body-${uid})`} stroke="#3B3749" strokeWidth="2.6" />
        <ellipse cx="70" cy="98" rx="22" ry="16" fill="#F2FBF5" />

        {/* Head */}
        <ellipse cx="70" cy="69" rx="40" ry="26" fill={`url(#frog-body-${uid})`} stroke="#3B3749" strokeWidth="2.6" />

        {/* Hide upper inner seams cleanly */}
        <ellipse cx="48" cy="54" rx="12" ry="8" fill="#8BC1A6" />
        <ellipse cx="92" cy="54" rx="12" ry="8" fill="#8BC1A6" />
        <circle cx="48" cy="49" r="10.2" fill="#FFFDF9" />
        <circle cx="92" cy="49" r="10.2" fill="#FFFDF9" />

        <EyePair expression={expression} lx={48} rx={92} y={49} radius={5.4} uid={uid} />

        {/* Rosy cheeks */}
        <ellipse cx="41" cy="70" rx="7" ry="4" fill="#E8A29A" opacity="0.55" />
        <ellipse cx="99" cy="70" rx="7" ry="4" fill="#E8A29A" opacity="0.55" />

        {/* Tiny nostrils */}
        <circle cx="65" cy="65" r="1.4" fill="#3B3749" />
        <circle cx="75" cy="65" r="1.4" fill="#3B3749" />

        {/* Mouth */}
        {expression === "confused" ? (
          <path d="M58 76 Q70 71 82 76" stroke="#3B3749" strokeWidth="2.2" strokeLinecap="round" fill="none" />
        ) : (
          <path d="M55 73 Q70 84 85 73" stroke="#3B3749" strokeWidth="2.3" strokeLinecap="round" fill="none" />
        )}

        {/* Cute leaf sprout on head */}
        <path d="M70 43 C70 34, 72 28, 76 26" stroke="#3B3749" strokeWidth="2" strokeLinecap="round" />
        <path d="M74 28 C82 22, 89 27, 84 34 C80 37, 74 34 74 28 Z" fill="#A9DABF" stroke="#3B3749" strokeWidth="1.9" />
      </g>
    </svg>
  );
}

function PipSvg({ expression, uid }: { expression: CompanionExpression; uid: string }) {
  const tilt = expression === "thinking" || expression === "confused" ? -5 : 0;
  return (
    <svg viewBox="0 0 140 140" className="h-full w-full overflow-visible drop-shadow-[0_6px_14px_rgba(41,39,53,0.08)]" fill="none">
      <defs>
        <radialGradient id={`eye-${uid}`} cx="35%" cy="30%" r="70%">
          <stop offset="0%" stopColor="#58526B" />
          <stop offset="100%" stopColor="#2A2736" />
        </radialGradient>
        <linearGradient id={`chick-body-${uid}`} x1="35" y1="30" x2="105" y2="122" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FBEAB0" />
          <stop offset="100%" stopColor="#ECCA6A" />
        </linearGradient>
      </defs>
      <circle cx="70" cy="76" r="54" fill={expression === "celebrating" ? "#E9E1F8" : "#F7E9B5"} opacity="0.72" />
      <MoodAccents expression={expression} color="#C99829" />

      <g transform={`rotate(${tilt} 70 80)`}>
        {/* Top tuft feathers */}
        <path d="M64 36 C60 22, 70 20, 71 34" fill="#FBEAB0" stroke="#3B3749" strokeWidth="2.3" strokeLinejoin="round" />
        <path d="M72 34 C74 20, 84 22, 79 36" fill="#FBEAB0" stroke="#3B3749" strokeWidth="2.3" strokeLinejoin="round" />

        {/* Little feet */}
        <path d="M55 117 L50 125 M57 117 L57 125 M60 117 L64 124" stroke="#D98F7C" strokeWidth="3.2" strokeLinecap="round" />
        <path d="M85 117 L80 124 M83 117 L83 125 M80 117 L76 125" stroke="#D98F7C" strokeWidth="3.2" strokeLinecap="round" />

        {/* Flappy wings */}
        <ellipse
          cx="32"
          cy="86"
          rx="10"
          ry="17"
          transform={expression === "excited" || expression === "celebrating" ? "rotate(42 32 86)" : "rotate(20 32 86)"}
          fill="#E5BF59"
          stroke="#3B3749"
          strokeWidth="2.5"
        />
        <ellipse
          cx="108"
          cy="86"
          rx="10"
          ry="17"
          transform={expression === "excited" || expression === "celebrating" ? "rotate(-42 108 86)" : "rotate(-20 108 86)"}
          fill="#E5BF59"
          stroke="#3B3749"
          strokeWidth="2.5"
        />

        {/* Round egg-like body */}
        <path
          d="M70 34 C96 34, 110 58, 108 88 C106 112, 90 120, 70 120 C50 120, 34 112, 32 88 C30 58, 44 34, 70 34 Z"
          fill={`url(#chick-body-${uid})`}
          stroke="#3B3749"
          strokeWidth="2.6"
        />
        <ellipse cx="70" cy="96" rx="22" ry="18" fill="#FFFDF2" />

        {/* Tiny ribbon scarf */}
        <path d="M46 84 Q70 92 94 84" stroke="#6C9B83" strokeWidth="6" strokeLinecap="round" />
        <path d="M46 84 Q70 92 94 84" stroke="#3B3749" strokeWidth="1.4" strokeLinecap="round" fill="none" />

        {/* Cheeks */}
        <ellipse cx="45" cy="70" rx="6.5" ry="4" fill="#E89A8A" opacity="0.52" />
        <ellipse cx="95" cy="70" rx="6.5" ry="4" fill="#E89A8A" opacity="0.52" />

        <EyePair expression={expression} lx={55} rx={85} y={62} radius={5.5} uid={uid} />

        {/* Cute beak */}
        <path d="M62 69 Q70 63 78 69 L70 79 Z" fill="#E48F73" stroke="#3B3749" strokeWidth="2.2" strokeLinejoin="round" />
      </g>
    </svg>
  );
}

function BloopSvg({ expression, uid }: { expression: CompanionExpression; uid: string }) {
  const tilt = expression === "thinking" ? -3 : expression === "confused" ? 4 : 0;
  return (
    <svg viewBox="0 0 140 140" className="h-full w-full overflow-visible drop-shadow-[0_6px_14px_rgba(41,39,53,0.08)]" fill="none">
      <defs>
        <radialGradient id={`eye-${uid}`} cx="35%" cy="30%" r="70%">
          <stop offset="0%" stopColor="#58526B" />
          <stop offset="100%" stopColor="#2A2736" />
        </radialGradient>
        <linearGradient id={`whale-body-${uid}`} x1="30" y1="38" x2="110" y2="112" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#81BAC3" />
          <stop offset="100%" stopColor="#4E8E98" />
        </linearGradient>
      </defs>
      <circle cx="70" cy="74" r="54" fill={expression === "celebrating" ? "#F7E9B5" : "#D3ECEE"} opacity="0.82" />
      <MoodAccents expression={expression} color="#4E8E98" />

      <g transform={`rotate(${tilt} 70 78)`}>
        {/* Water spout droplets */}
        <g stroke="#4E8E98" strokeWidth="2.6" strokeLinecap="round" fill="none">
          <path d="M68 42 C66 32, 59 27, 52 29" />
          <path d="M72 42 C74 32, 81 27, 88 29" />
        </g>
        <circle cx="49" cy="30" r="2.6" fill="#7AC3CC" />
        <circle cx="91" cy="30" r="2.6" fill="#7AC3CC" />

        {/* Tail */}
        <path
          d="M104 88 C117 88, 125 78, 127 68 C118 68, 113 73, 112 78 C111 73, 106 69, 98 71 C102 78, 101 84, 104 88 Z"
          fill="#4E8E98"
          stroke="#3B3749"
          strokeWidth="2.4"
          strokeLinejoin="round"
        />

        {/* Side Flippers */}
        <ellipse cx="32" cy="92" rx="11" ry="6.5" transform="rotate(-24 32 92)" fill="#4E8E98" stroke="#3B3749" strokeWidth="2.3" />
        <ellipse cx="96" cy="98" rx="11" ry="6" transform="rotate(20 96 98)" fill="#4E8E98" stroke="#3B3749" strokeWidth="2.3" />

        {/* Rounded whale body */}
        <path
          d="M25 84 C25 56, 46 42, 72 42 C99 42, 112 58, 112 82 C112 104, 93 114, 68 114 C40 114, 25 103, 25 84 Z"
          fill={`url(#whale-body-${uid})`}
          stroke="#3B3749"
          strokeWidth="2.6"
        />

        {/* Cream ribbed belly */}
        <path
          d="M29 90 C44 96, 78 96, 107 88 C103 105, 88 114, 68 114 C46 114, 33 105, 29 90 Z"
          fill="#F4FBFC"
        />
        <g stroke="#B8DFE4" strokeWidth="1.9" strokeLinecap="round">
          <path d="M46 98 L49 109" />
          <path d="M60 100 L61 112" />
          <path d="M74 100 L73 112" />
          <path d="M88 97 L85 108" />
        </g>

        {/* Rosy cheeks */}
        <ellipse cx="42" cy="83" rx="6" ry="3.5" fill="#E89A8A" opacity="0.48" />
        <ellipse cx="86" cy="83" rx="6" ry="3.5" fill="#E89A8A" opacity="0.48" />

        <EyePair expression={expression} lx={50} rx={78} y={74} radius={5.1} uid={uid} />

        {/* Calm whale smile */}
        {expression === "confused" ? (
          <path d="M58 88 Q64 84 70 88" stroke="#3B3749" strokeWidth="2.1" strokeLinecap="round" fill="none" />
        ) : (
          <path d="M55 86 Q64 93 73 86" stroke="#3B3749" strokeWidth="2.2" strokeLinecap="round" fill="none" />
        )}
      </g>
    </svg>
  );
}

export function CompanionMascot({
  characterId = "curio",
  expression = "happy",
  size = 128,
  className = "",
  label,
  muted = false,
  animated = true,
}: CompanionMascotProps) {
  const uid = useId().replace(/:/g, "");
  const def = getCharacterById(characterId);
  const resolvedLabel = label || `${def.name} the ${def.species.toLowerCase()}`;
  const isCheering = animated && !muted && (expression === "excited" || expression === "celebrating");
  const isFloating = animated && !muted && !isCheering;

  if (def.id === "curio") {
    return (
      <div
        className={`relative inline-flex shrink-0 items-center justify-center ${
          muted ? "grayscale opacity-45 contrast-75" : ""
        } ${className}`}
        style={{ width: size, height: size }}
      >
        <CurioMascot
          expression={expression}
          size={size}
          label={resolvedLabel}
          animated={animated}
        />
      </div>
    );
  }

  return (
    <div
      className={`relative inline-flex shrink-0 items-center justify-center select-none ${
        isCheering ? "animate-curio-cheer" : isFloating ? "animate-curio-float" : ""
      } ${muted ? "grayscale opacity-45 contrast-75" : ""} ${className}`}
      style={{ width: size, height: size }}
      role="img"
      aria-label={`${resolvedLabel} (${muted ? "locked" : expression})`}
    >
      {def.id === "fynix" && <FynixSvg expression={expression} uid={uid} />}
      {def.id === "ollie" && <OllieSvg expression={expression} uid={uid} />}
      {def.id === "mochi" && <MochiSvg expression={expression} uid={uid} />}
      {def.id === "pip" && <PipSvg expression={expression} uid={uid} />}
      {def.id === "bloop" && <BloopSvg expression={expression} uid={uid} />}
    </div>
  );
}
