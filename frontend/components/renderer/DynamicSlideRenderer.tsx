"use client";

import React from "react";
import {
  resolveDensityGap,
  resolvePalette,
  resolveSlidePastelTheme,
  type PaletteTokens,
} from "@/lib/design-tokens";
import type { ContentBlock, DesignSpec } from "@/schemas/content";
import { BlockRenderer } from "@/components/renderer/BlockRenderer";

interface DynamicSlideRendererProps {
  design: DesignSpec;
  blocks: ContentBlock[];
  subjectLabel?: string;
  difficulty?: string;
  metaRight?: React.ReactNode;
  footer?: React.ReactNode;
  fullHeight?: boolean;
  colorIndex?: number;
}

export function DynamicSlideRenderer({
  design,
  blocks,
  subjectLabel,
  difficulty,
  metaRight,
  footer,
  fullHeight = true,
  colorIndex,
}: DynamicSlideRendererProps) {
  const basePalette = resolvePalette(design.palette);
  const slideTheme = resolveSlidePastelTheme(colorIndex, subjectLabel);
  const gapClass = resolveDensityGap(design.density);

  // Derive cohesive high-contrast palette matching the deep pastel card box
  const palette: PaletteTokens = {
    ...basePalette,
    surface: slideTheme.pageBg,
    elevated: slideTheme.innerSoft,
    ink: "#232030",
    muted: slideTheme.muted,
    accent1: slideTheme.accentText,
    accent2: slideTheme.accent,
    accentSoft1: slideTheme.innerSoft,
    accentSoft2: slideTheme.innerSoft,
    badgeBg: slideTheme.innerSoft,
    hairline: slideTheme.hairline,
    isDark: false,
  };

  const isSplit = design.composition === "split_feature" && blocks.length >= 3;
  const leadBlocks = isSplit ? blocks.slice(0, 2) : [];
  const bodyBlocks = isSplit ? blocks.slice(2) : blocks;

  return (
    <article
      className={`flex w-full min-w-0 overflow-x-hidden flex-col justify-center px-3 py-3 sm:px-6 sm:py-5 transition-colors duration-300 ${
        fullHeight ? "min-h-full" : ""
      }`}
      style={{
        backgroundColor: slideTheme.pageBg,
        color: palette.ink,
      }}
    >
      <div
        className="mx-auto flex w-full min-w-0 max-w-4xl flex-col justify-between overflow-hidden rounded-card border px-4 py-4 sm:px-8 sm:py-6 shadow-editorial transition-colors duration-300"
        style={{
          backgroundColor: slideTheme.cardBg,
          borderColor: slideTheme.border,
        }}
      >
        <div className="min-w-0">
          {(subjectLabel || difficulty || metaRight) && (
            <div
              className="mb-3.5 flex flex-wrap items-center justify-between gap-2 border-b pb-2.5 text-xs"
              style={{ borderColor: slideTheme.hairline }}
            >
              <div className="flex items-center gap-2 min-w-0">
                {subjectLabel ? (
                  <>
                    <span
                      aria-hidden="true"
                      className="h-2.5 w-2.5 rounded-[3px] shrink-0"
                      style={{ backgroundColor: slideTheme.accent }}
                    />
                    <span
                      className="font-semibold tracking-wide truncate"
                      style={{ color: slideTheme.accentText }}
                    >
                      {subjectLabel}
                    </span>
                  </>
                ) : null}
                {difficulty ? (
                  <span className="capitalize whitespace-nowrap" style={{ color: slideTheme.muted }}>
                    · {difficulty}
                  </span>
                ) : null}
              </div>
              {metaRight}
            </div>
          )}

          {isSplit ? (
            <div className="grid grid-cols-1 gap-3.5 md:grid-cols-12 md:gap-6 items-start min-w-0">
              <div className={`flex min-w-0 flex-col ${gapClass} md:col-span-5`}>
                {leadBlocks.map((block, idx) => (
                  <BlockRenderer
                    key={`lead-${idx}`}
                    block={block}
                    design={design}
                    palette={palette}
                  />
                ))}
              </div>
              <div className={`flex min-w-0 flex-col ${gapClass} md:col-span-7`}>
                {bodyBlocks.map((block, idx) => (
                  <BlockRenderer
                    key={`body-${idx}`}
                    block={block}
                    design={design}
                    palette={palette}
                  />
                ))}
              </div>
            </div>
          ) : (
            <div className={`flex min-w-0 flex-col ${gapClass}`}>
              {bodyBlocks.map((block, idx) => (
                <BlockRenderer
                  key={`block-${idx}`}
                  block={block}
                  design={design}
                  palette={palette}
                />
              ))}
            </div>
          )}
        </div>

        {footer ? (
          <div className="mt-4 border-t pt-3" style={{ borderColor: slideTheme.hairline }}>
            {footer}
          </div>
        ) : null}
      </div>
    </article>
  );
}
