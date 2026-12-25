"use client";

import React, { useId } from "react";

export type CurioExpression =
  | "thinking"
  | "excited"
  | "happy"
  | "confused"
  | "celebrating";

interface CurioMascotProps {
  expression?: CurioExpression;
  size?: number;
  className?: string;
  label?: string;
  animated?: boolean;
}

export function CurioMascot({
  expression = "happy",
  size = 128,
  className = "",
  label = "Curio the panda",
  animated = true,
}: CurioMascotProps) {
  const uid = useId().replace(/:/g, "");
  const isTiltedLeft = expression === "thinking" || expression === "confused";
  const isCheering = expression === "excited" || expression === "celebrating";

  const haloColor =
    expression === "celebrating"
      ? "#F7E9B5"
      : expression === "excited"
      ? "#D9EDE2"
      : expression === "confused"
      ? "#F4D9CD"
      : "#E9E1F8";

  const furId = `curio-fur-${uid}`;
  const darkId = `curio-dark-${uid}`;
  const bellyId = `curio-belly-${uid}`;
  const eyeId = `curio-eye-${uid}`;

  return (
    <div
      className={`relative inline-flex shrink-0 items-center justify-center select-none ${
        animated ? (isCheering ? "animate-curio-cheer" : "animate-curio-float") : ""
      } ${className}`}
      style={{ width: size, height: size }}
      role="img"
      aria-label={`${label} (${expression})`}
    >
      <svg
        width={size}
        height={size}
        viewBox="0 0 140 140"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="overflow-visible drop-shadow-[0_6px_14px_rgba(41,39,53,0.08)]"
      >
        <defs>
          {/* Plush creamy panda fur */}
          <radialGradient id={furId} cx="45%" cy="35%" r="68%">
            <stop offset="0%" stopColor="#FFFFFF" />
            <stop offset="72%" stopColor="#FFFBF4" />
            <stop offset="100%" stopColor="#EFE9DF" />
          </radialGradient>

          {/* Soft velvety charcoal-plum panda dark fur */}
          <radialGradient id={darkId} cx="38%" cy="30%" r="72%">
            <stop offset="0%" stopColor="#524D63" />
            <stop offset="65%" stopColor="#3B3749" />
            <stop offset="100%" stopColor="#2B2836" />
          </radialGradient>

          {/* Plush chubby tummy shading */}
          <radialGradient id={bellyId} cx="50%" cy="35%" r="65%">
            <stop offset="0%" stopColor="#FFFFFF" />
            <stop offset="80%" stopColor="#FAF4EB" />
            <stop offset="100%" stopColor="#EAE2D6" />
          </radialGradient>

          {/* Warm glossy amber-espresso eye iris */}
          <radialGradient id={eyeId} cx="50%" cy="55%" r="55%">
            <stop offset="0%" stopColor="#6D452D" />
            <stop offset="55%" stopColor="#3A2319" />
            <stop offset="100%" stopColor="#1E1621" />
          </radialGradient>
        </defs>

        {/* Soft pastel aura behind Curio */}
        <circle cx="70" cy="76" r="56" fill={haloColor} opacity="0.78" />

        {/* Subtle floor shadow */}
        <ellipse cx="70" cy="127" rx="34" ry="6" fill="#292735" opacity="0.09" />

        {/* Floating mood sparkles */}
        {expression === "celebrating" ? (
          <g>
            <path
              d="M17 34L20 26L23 34L31 37L23 40L20 48L17 40L9 37L17 34Z"
              fill="#8875B9"
            />
            <path
              d="M121 26L123.5 19L126 26L133 28.5L126 31L123.5 38L121 31L114 28.5L121 26Z"
              fill="#D98F7C"
            />
            <circle cx="126" cy="60" r="4" fill="#6C9B83" />
            <circle cx="14" cy="64" r="3.5" fill="#F7E9B5" stroke="#8875B9" strokeWidth="1.4" />
          </g>
        ) : null}

        {expression === "excited" ? (
          <g>
            <path
              d="M119 27L121.5 21L124 27L130 29.5L124 32L121.5 38L119 32L113 29.5L119 27Z"
              fill="#8875B9"
            />
            <path
              d="M22 30L26 23M15 39L21 36"
              stroke="#6C9B83"
              strokeWidth="2.6"
              strokeLinecap="round"
            />
          </g>
        ) : null}

        {expression === "thinking" ? (
          <g>
            <circle cx="115" cy="34" r="3.5" fill="#8875B9" opacity="0.55" />
            <circle
              cx="123"
              cy="22"
              r="5.5"
              fill="#FFFDF9"
              stroke="#8875B9"
              strokeWidth="2"
            />
          </g>
        ) : null}

        {expression === "confused" ? (
          <text
            x="116"
            y="34"
            fill="#C76A58"
            fontSize="19"
            fontWeight="700"
            fontFamily="sans-serif"
          >
            ?
          </text>
        ) : null}

        {/* Plump Chubby Baby Panda Body */}
        <g>
          {/* Little chubby feet peeking out */}
          <ellipse
            cx="50"
            cy="121"
            rx="11"
            ry="7.5"
            transform="rotate(-10 50 121)"
            fill={`url(#${darkId})`}
          />
          <ellipse cx="48.5" cy="121.5" rx="4.2" ry="3" fill="#F4C5BE" opacity="0.9" />
          <ellipse
            cx="90"
            cy="121"
            rx="11"
            ry="7.5"
            transform="rotate(10 90 121)"
            fill={`url(#${darkId})`}
          />
          <ellipse cx="91.5" cy="121.5" rx="4.2" ry="3" fill="#F4C5BE" opacity="0.9" />

          {/* Round squishy tummy */}
          <path
            d="M41 99C41 85 52 79 70 79C88 79 99 85 99 99C99 114 89 122 70 122C51 122 41 114 41 99Z"
            fill={`url(#${bellyId})`}
            stroke="#3B3749"
            strokeWidth="1.8"
          />

          {/* Cozy little nerdy sweater-vest & shoulder band */}
          <path
            d="M42.5 94C45 83 55 79 70 79C85 79 95 83 97.5 94C93 90 82 88.5 70 88.5C58 88.5 47 90 42.5 94Z"
            fill={`url(#${darkId})`}
          />
          {/* Tiny adorable pastel bowtie */}
          <path
            d="M62 89L70 93L62 97V89ZM78 89L70 93L78 97V89Z"
            fill="#9E8BD1"
            stroke="#3B3749"
            strokeWidth="1.4"
            strokeLinejoin="round"
          />
          <circle cx="70" cy="93" r="2.8" fill="#F7E9B5" stroke="#3B3749" strokeWidth="1.4" />
        </g>

        {/* Big Chubby Mochi Head Group */}
        <g
          transform={
            isTiltedLeft
              ? "rotate(-5.5 70 58)"
              : expression === "excited"
              ? "rotate(2.5 70 58)"
              : undefined
          }
        >
          {/* Fluffy Round Ears */}
          <circle cx="37" cy="31" r="14.5" fill={`url(#${darkId})`} />
          <circle cx="38" cy="32" r="6.8" fill="#F4C5BE" opacity="0.58" />
          <circle cx="103" cy="31" r="14.5" fill={`url(#${darkId})`} />
          <circle cx="102" cy="32" r="6.8" fill="#F4C5BE" opacity="0.58" />

          {/* Plump Mochi Cheek Silhouette (wider puffy cheeks, soft round dome) */}
          <path
            d="M70 22C91 22 106 34 109 53C112 72 99 88 70 88C41 88 28 72 31 53C34 34 49 22 70 22Z"
            fill={`url(#${furId})`}
            stroke="#3B3749"
            strokeWidth="1.9"
          />

          {/* Adorable fluffy hair tuft on crown */}
          <path
            d="M64 23C65 15 71 14 72.5 21C75.5 16.5 79 20 75.5 24"
            fill="#FFFDF9"
            stroke="#3B3749"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />

          {/* Soft Panda Eye Patches */}
          <ellipse
            cx="50.5"
            cy="55.5"
            rx="13.5"
            ry="15"
            transform="rotate(-14 50.5 55.5)"
            fill={`url(#${darkId})`}
          />
          <ellipse
            cx="89.5"
            cy="55.5"
            rx="13.5"
            ry="15"
            transform="rotate(14 89.5 55.5)"
            fill={`url(#${darkId})`}
          />

          {/* Soft Rosy Pastel Cheek Blush */}
          <ellipse cx="38" cy="69.5" rx="7.2" ry="4.2" fill="#F5B8B0" opacity="0.72" />
          <ellipse cx="102" cy="69.5" rx="7.2" ry="4.2" fill="#F5B8B0" opacity="0.72" />

          {/* HUGE Glossy Kawaii Eyes */}
          {expression === "celebrating" ? (
            <g>
              <path
                d="M42.5 56.5C45.5 49 55.5 49 58.5 56.5"
                stroke="#FFFDF9"
                strokeWidth="3.5"
                strokeLinecap="round"
              />
              <path
                d="M81.5 56.5C84.5 49 94.5 49 97.5 56.5"
                stroke="#FFFDF9"
                strokeWidth="3.5"
                strokeLinecap="round"
              />
            </g>
          ) : expression === "thinking" ? (
            <g>
              {/* Big soulful glossy eyes looking slightly up */}
              <circle cx="51" cy="54.5" r="8.2" fill="#FFFDF9" />
              <circle cx="52.2" cy="52.5" r="6.4" fill={`url(#${eyeId})`} />
              <circle cx="52.4" cy="52.5" r="3.2" fill="#18121E" />
              <circle cx="49.8" cy="49.8" r="2.6" fill="#FFFFFF" />
              <circle cx="54.8" cy="55.2" r="1.2" fill="#FFFFFF" />

              <circle cx="89" cy="54.5" r="8.2" fill="#FFFDF9" />
              <circle cx="90.2" cy="52.5" r="6.4" fill={`url(#${eyeId})`} />
              <circle cx="90.4" cy="52.5" r="3.2" fill="#18121E" />
              <circle cx="87.8" cy="49.8" r="2.6" fill="#FFFFFF" />
              <circle cx="92.8" cy="55.2" r="1.2" fill="#FFFFFF" />
            </g>
          ) : expression === "confused" ? (
            <g>
              {/* Cute slightly asymmetrical puppy eyes & worried little brows */}
              <path d="M41 40L53 42.5" stroke="#3B3749" strokeWidth="2.1" strokeLinecap="round" />
              <path d="M87 42.5L99 39" stroke="#3B3749" strokeWidth="2.1" strokeLinecap="round" />

              <circle cx="51" cy="55.5" r="8.4" fill="#FFFDF9" />
              <circle cx="51" cy="56" r="6.6" fill={`url(#${eyeId})`} />
              <circle cx="51" cy="56" r="3.3" fill="#18121E" />
              <circle cx="48.5" cy="53" r="2.7" fill="#FFFFFF" />
              <circle cx="53.5" cy="58.5" r="1.2" fill="#FFFFFF" />

              <circle cx="89" cy="56" r="7.4" fill="#FFFDF9" />
              <circle cx="89" cy="56.5" r="5.6" fill={`url(#${eyeId})`} />
              <circle cx="89" cy="56.5" r="2.8" fill="#18121E" />
              <circle cx="86.8" cy="54" r="2.2" fill="#FFFFFF" />
              <circle cx="91.2" cy="58.8" r="1" fill="#FFFFFF" />
            </g>
          ) : (
            /* happy & excited: huge dreamy sparkling puppy eyes */
            <g>
              <circle cx="51" cy="55" r="8.8" fill="#FFFDF9" />
              <circle cx="51.2" cy="55.5" r="7.1" fill={`url(#${eyeId})`} />
              <circle cx="51.2" cy="55.5" r="3.6" fill="#18121E" />
              <circle cx="48.3" cy="52" r="3" fill="#FFFFFF" />
              <circle cx="54.2" cy="58.2" r="1.4" fill="#FFFFFF" />
              {expression === "excited" ? (
                <circle cx="53.8" cy="52" r="1" fill="#FFFDF9" />
              ) : null}

              <circle cx="89" cy="55" r="8.8" fill="#FFFDF9" />
              <circle cx="88.8" cy="55.5" r="7.1" fill={`url(#${eyeId})`} />
              <circle cx="88.8" cy="55.5" r="3.6" fill="#18121E" />
              <circle cx="86" cy="52" r="3" fill="#FFFFFF" />
              <circle cx="91.8" cy="58.2" r="1.4" fill="#FFFFFF" />
              {expression === "excited" ? (
                <circle cx="91.5" cy="52" r="1" fill="#FFFDF9" />
              ) : null}
            </g>
          )}

          {/* Tiny Cute Button Nose */}
          <ellipse cx="70" cy="66.5" rx="4.6" ry="3" fill="#322D3D" />
          <ellipse cx="68.8" cy="65.6" rx="1.5" ry="0.8" fill="#FFFFFF" opacity="0.55" />

          {/* Expressive Sweet Mouth */}
          {expression === "excited" || expression === "celebrating" ? (
            <g>
              <path
                d="M62.5 72C65 79.5 75 79.5 77.5 72Z"
                fill="#EE8C84"
                stroke="#322D3D"
                strokeWidth="1.8"
                strokeLinejoin="round"
              />
              {/* Cute little pink tongue highlight */}
              <path d="M66 76.2C68.5 74.5 71.5 74.5 74 76.2" fill="#F9B8B2" />
            </g>
          ) : expression === "confused" ? (
            <ellipse
              cx="70"
              cy="73.8"
              rx="3"
              ry="2.5"
              fill="#EE8C84"
              stroke="#322D3D"
              strokeWidth="1.8"
            />
          ) : expression === "thinking" ? (
            <path
              d="M66 73.2C68.5 74.2 72.5 73.2 75 71.6"
              stroke="#322D3D"
              strokeWidth="2"
              strokeLinecap="round"
            />
          ) : (
            /* classic kawaii ':3' kitty-bear smile */
            <path
              d="M62.5 71.5C64.5 75 68 75 70 71.5C72 75 75.5 75 77.5 71.5"
              stroke="#322D3D"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          )}

          {/* Sleek Thin Round Nerdy Glasses (framing the big eyes cleanly!) */}
          <g>
            <circle
              cx="50.5"
              cy="55.5"
              r="16.5"
              fill="#FFFFFF"
              fillOpacity="0.12"
              stroke="#463E59"
              strokeWidth="2.1"
            />
            <circle
              cx="89.5"
              cy="55.5"
              r="16.5"
              fill="#FFFFFF"
              fillOpacity="0.12"
              stroke="#463E59"
              strokeWidth="2.1"
            />
            {/* Delicate bridge */}
            <path
              d="M67 54.5C68.8 52.8 71.2 52.8 73 54.5"
              stroke="#463E59"
              strokeWidth="2.1"
              strokeLinecap="round"
            />
            {/* Subtle temples */}
            <path
              d="M31 53.5L34 54.5M106 54.5L109 53.5"
              stroke="#463E59"
              strokeWidth="1.9"
              strokeLinecap="round"
            />
            {/* Glossy diagonal glass shine */}
            <path
              d="M39 46.5L44 41.5M78 46.5L83 41.5"
              stroke="#FFFFFF"
              strokeWidth="1.6"
              strokeLinecap="round"
              opacity="0.55"
            />
          </g>
        </g>

        {/* Adorable Squishy Paws with Pink Toe Beans */}
        {expression === "thinking" ? (
          <g>
            <ellipse
              cx="42"
              cy="103"
              rx="9.5"
              ry="7"
              transform="rotate(-18 42 103)"
              fill={`url(#${darkId})`}
            />
            <ellipse
              cx="85"
              cy="86"
              rx="8.5"
              ry="7"
              transform="rotate(-32 85 86)"
              fill={`url(#${darkId})`}
            />
          </g>
        ) : expression === "celebrating" ? (
          <g>
            <ellipse
              cx="30"
              cy="86"
              rx="10"
              ry="8"
              transform="rotate(-32 30 86)"
              fill={`url(#${darkId})`}
            />
            <circle cx="29" cy="87" r="2.8" fill="#F4C5BE" />
            <circle cx="26" cy="83" r="1.2" fill="#F4C5BE" />
            <circle cx="30" cy="82" r="1.2" fill="#F4C5BE" />
            <circle cx="33" cy="84" r="1.2" fill="#F4C5BE" />

            <ellipse
              cx="110"
              cy="86"
              rx="10"
              ry="8"
              transform="rotate(32 110 86)"
              fill={`url(#${darkId})`}
            />
            <circle cx="111" cy="87" r="2.8" fill="#F4C5BE" />
            <circle cx="107" cy="84" r="1.2" fill="#F4C5BE" />
            <circle cx="110" cy="82" r="1.2" fill="#F4C5BE" />
            <circle cx="114" cy="83" r="1.2" fill="#F4C5BE" />
          </g>
        ) : expression === "excited" || expression === "happy" ? (
          <g>
            <ellipse
              cx="42"
              cy="104"
              rx="9.5"
              ry="7.5"
              transform="rotate(-14 42 104)"
              fill={`url(#${darkId})`}
            />
            <ellipse
              cx="109"
              cy="89"
              rx="10"
              ry="8"
              transform="rotate(28 109 89)"
              fill={`url(#${darkId})`}
            />
            <circle cx="110" cy="90" r="2.8" fill="#F4C5BE" />
            <circle cx="106.5" cy="86.5" r="1.2" fill="#F4C5BE" />
            <circle cx="110.5" cy="85.2" r="1.2" fill="#F4C5BE" />
            <circle cx="114" cy="87" r="1.2" fill="#F4C5BE" />
          </g>
        ) : (
          /* confused */
          <g>
            <ellipse
              cx="41"
              cy="104"
              rx="9.5"
              ry="7.5"
              transform="rotate(-14 41 104)"
              fill={`url(#${darkId})`}
            />
            <ellipse
              cx="102"
              cy="80"
              rx="8.5"
              ry="7"
              transform="rotate(40 102 80)"
              fill={`url(#${darkId})`}
            />
          </g>
        )}
      </svg>
    </div>
  );
}
