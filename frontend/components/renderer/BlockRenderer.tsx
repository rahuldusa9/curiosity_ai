"use client";

import React from "react";
import { resolveHeadingSizeClass, type PaletteTokens } from "@/lib/design-tokens";
import type { ContentBlock, DesignSpec } from "@/schemas/content";
import { MathEquation } from "@/components/renderer/MathEquation";
import {
  BarChartSvg,
  HierarchyDiagramSvg,
  LineChartSvg,
  ProcessFlowDiagram,
  RelationshipDiagramSvg,
  ScatterChartSvg,
} from "@/components/renderer/ChartsAndDiagrams";

interface BlockRendererProps {
  block: ContentBlock;
  design: DesignSpec;
  palette: PaletteTokens;
}

function stripInlineUrls(text: string): string {
  return text
    .replace(/\s*\(https?:\/\/[^\s)]+\)\.?/gi, "")
    .replace(/\s*https?:\/\/\S+/gi, "")
    .replace(/\s{2,}/g, " ")
    .trim();
}

export function BlockRenderer({ block, design, palette }: BlockRendererProps) {
  switch (block.type) {
    case "heading": {
      const headingClass = resolveHeadingSizeClass(design.heading_scale, block.text.length);
      return (
        <header className="space-y-1 min-w-0">
          {block.eyebrow ? (
            <div
              className="text-xs font-medium tracking-wide"
              style={{ color: palette.accent1 }}
            >
              {block.eyebrow}
            </div>
          ) : null}
          <h1
            className={`font-editorial font-semibold break-words [text-wrap:balance] ${headingClass}`}
            style={{ color: palette.ink }}
          >
            {block.text}
          </h1>
        </header>
      );
    }

    case "subheading":
      return (
        <h2
          className="font-editorial text-[clamp(1.02rem,1.6vw,1.2rem)] font-semibold leading-snug tracking-tight pt-0.5 break-words"
          style={{ color: palette.ink }}
        >
          {block.text}
        </h2>
      );

    case "paragraph":
      return (
        <p
          className="max-w-[66ch] break-words [overflow-wrap:anywhere] text-[clamp(0.88rem,1.05vw,0.96rem)] leading-[1.52]"
          style={{ color: palette.ink }}
        >
          {stripInlineUrls(block.text)}
        </p>
      );

    case "rich_text":
      return (
        <p
          className="max-w-[66ch] break-words [overflow-wrap:anywhere] text-[clamp(0.88rem,1.05vw,0.96rem)] leading-[1.52]"
          style={{ color: palette.ink }}
        >
          {block.segments.map((seg, i) => {
            if (seg.style === "strong") {
              return (
                <strong key={i} className="font-semibold">
                  {seg.text}
                </strong>
              );
            }
            if (seg.style === "italic") {
              return (
                <em key={i} className="italic">
                  {seg.text}
                </em>
              );
            }
            if (seg.style === "code") {
              return (
                <code
                  key={i}
                  className="mx-0.5 rounded-md px-1.5 py-0.5 font-mono text-[0.86em]"
                  style={{ backgroundColor: palette.accentSoft1, color: palette.accent1 }}
                >
                  {seg.text}
                </code>
              );
            }
            if (seg.style === "accent") {
              return (
                <span key={i} className="font-medium" style={{ color: palette.accent1 }}>
                  {seg.text}
                </span>
              );
            }
            return <React.Fragment key={i}>{seg.text}</React.Fragment>;
          })}
        </p>
      );

    case "highlight":
      return (
        <blockquote
          className="min-w-0 rounded-[12px] border p-3 sm:p-3.5 space-y-1"
          style={{
            borderColor: palette.hairline,
            backgroundColor: palette.accentSoft1,
          }}
        >
          {block.label ? (
            <div
              className="text-[11px] font-semibold uppercase tracking-wider"
              style={{ color: palette.accent1 }}
            >
              {block.label}
            </div>
          ) : null}
          <p
            className="font-editorial break-words [overflow-wrap:anywhere] text-[clamp(0.9rem,1.15vw,1.02rem)] leading-[1.45]"
            style={{ color: palette.ink }}
          >
            {block.text}
          </p>
        </blockquote>
      );

    case "metric_callout":
      return (
        <div
          className="rounded-[14px] border bg-[#FAF8F3] px-5 py-4 flex flex-col gap-1.5 sm:flex-row sm:items-baseline sm:justify-between"
          style={{ borderColor: palette.hairline }}
        >
          <div className="flex items-baseline gap-3">
            <span
              className="font-editorial tabular-nums text-[clamp(2rem,4vw,2.75rem)] font-semibold leading-none tracking-tight"
              style={{ color: palette.accent1 }}
            >
              {block.value}
            </span>
            <span className="text-sm font-semibold" style={{ color: palette.ink }}>
              {block.label}
            </span>
          </div>
          {block.context ? (
            <p className="text-sm max-w-[38ch]" style={{ color: palette.muted }}>
              {block.context}
            </p>
          ) : null}
        </div>
      );

    case "ordered_list":
      return (
        <div className="space-y-1.5 max-w-[66ch] min-w-0">
          {block.title ? (
            <div className="text-xs font-semibold uppercase tracking-wide" style={{ color: palette.accent1 }}>
              {block.title}
            </div>
          ) : null}
          <ol className="space-y-1.5">
            {block.items.map((item, idx) => (
              <li
                key={idx}
                className="flex gap-2.5 text-[0.87rem] sm:text-[0.93rem] leading-[1.48] break-words [overflow-wrap:anywhere]"
                style={{ color: palette.ink }}
              >
                <span
                  className="font-mono tabular-nums text-[11px] font-semibold pt-0.5 shrink-0"
                  style={{ color: palette.accent1 }}
                >
                  {idx + 1}.
                </span>
                <span>{item}</span>
              </li>
            ))}
          </ol>
        </div>
      );

    case "unordered_list":
      return (
        <div className="space-y-1.5 max-w-[66ch] min-w-0">
          {block.title ? (
            <div className="text-xs font-semibold uppercase tracking-wide" style={{ color: palette.accent1 }}>
              {block.title}
            </div>
          ) : null}
          <ul className="space-y-1.5">
            {block.items.map((item, idx) => (
              <li
                key={idx}
                className="flex gap-2.5 text-[0.87rem] sm:text-[0.93rem] leading-[1.48] break-words [overflow-wrap:anywhere]"
                style={{ color: palette.ink }}
              >
                <span
                  aria-hidden="true"
                  className="mt-2 h-1.5 w-1.5 rounded-full shrink-0"
                  style={{ backgroundColor: palette.accent1 }}
                />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>
      );

    case "comparison":
      return (
        <div className="space-y-3">
          {block.title ? (
            <div className="text-sm font-semibold tracking-tight" style={{ color: palette.ink }}>
              {block.title}
            </div>
          ) : null}
          <div
            className={`grid grid-cols-1 gap-3.5 ${
              block.columns.length === 3 ? "md:grid-cols-3" : "md:grid-cols-2"
            }`}
          >
            {block.columns.map((col, idx) => {
              const colAccent = idx % 2 === 0 ? palette.accent1 : palette.accent2;
              const colSoft = idx % 2 === 0 ? palette.accentSoft1 : palette.accentSoft2;
              return (
                <div
                  key={`${col.heading}-${idx}`}
                  className="rounded-[14px] border p-4 space-y-2"
                  style={{ borderColor: palette.hairline, backgroundColor: colSoft }}
                >
                  <div className="text-sm font-semibold" style={{ color: colAccent }}>
                    {col.heading}
                  </div>
                  <p className="text-[0.94rem] leading-relaxed" style={{ color: palette.ink }}>
                    {col.body}
                  </p>
                  {col.points.length > 0 ? (
                    <ul className="space-y-1 pt-1">
                      {col.points.map((pt, pIdx) => (
                        <li
                          key={pIdx}
                          className="text-xs leading-relaxed"
                          style={{ color: palette.muted }}
                        >
                          — {pt}
                        </li>
                      ))}
                    </ul>
                  ) : null}
                </div>
              );
            })}
          </div>
        </div>
      );

    case "example":
      return (
        <aside
          className="min-w-0 rounded-[12px] border p-3 sm:p-3.5 space-y-1"
          style={{
            backgroundColor: palette.accentSoft2,
            borderColor: palette.hairline,
          }}
        >
          <div
            className="text-[11px] font-semibold uppercase tracking-wider"
            style={{ color: palette.accent2 }}
          >
            {block.title}
          </div>
          <p className="text-[0.87rem] sm:text-[0.92rem] leading-[1.48] break-words [overflow-wrap:anywhere]" style={{ color: palette.ink }}>
            {block.body}
          </p>
          {block.takeaway ? (
            <p className="text-xs font-medium pt-0.5 break-words" style={{ color: palette.muted }}>
              {block.takeaway}
            </p>
          ) : null}
        </aside>
      );

    case "timeline":
      return (
        <div className="space-y-2 min-w-0">
          {block.title ? (
            <div className="text-xs font-semibold uppercase tracking-wide" style={{ color: palette.accent1 }}>
              {block.title}
            </div>
          ) : null}
          <ol className="space-y-2">
            {block.events.map((ev, idx) => (
              <li
                key={`${ev.marker}-${idx}`}
                className="rounded-[12px] border bg-[#FAF8F3] px-3 py-2 flex flex-col sm:flex-row sm:items-baseline gap-0.5 sm:gap-3 min-w-0"
                style={{ borderColor: palette.hairline }}
              >
                <span
                  className="font-mono tabular-nums text-xs font-semibold shrink-0 sm:w-16"
                  style={{ color: idx % 2 === 0 ? palette.accent1 : palette.accent2 }}
                >
                  {ev.marker}
                </span>
                <div className="space-y-0.5 min-w-0">
                  <div className="text-xs sm:text-sm font-semibold break-words" style={{ color: palette.ink }}>
                    {ev.title}
                  </div>
                  <p className="text-xs sm:text-[0.84rem] leading-snug break-words [overflow-wrap:anywhere]" style={{ color: palette.muted }}>
                    {ev.detail}
                  </p>
                </div>
              </li>
            ))}
          </ol>
        </div>
      );

    case "equation":
      return (
        <MathEquation
          latex={block.latex}
          caption={block.caption}
          variables={block.variables}
          palette={palette}
        />
      );

    case "code":
      return (
        <figure className="space-y-1.5 overflow-hidden rounded-[14px] border" style={{ borderColor: palette.hairline }}>
          <div
            className="flex items-center justify-between px-4 py-2 text-xs font-mono"
            style={{ backgroundColor: palette.accentSoft1, color: palette.ink }}
          >
            <span>{block.language}</span>
            <span className="text-[#625F6E]">Snippet</span>
          </div>
          <pre
            className="overflow-x-auto p-4 font-mono text-[0.83rem] leading-[1.55] bg-[#292735] text-[#FAF8F3]"
          >
            <code>{block.code}</code>
          </pre>
          {block.caption ? (
            <figcaption className="px-4 py-2 text-xs" style={{ color: palette.muted }}>
              {block.caption}
            </figcaption>
          ) : null}
        </figure>
      );

    case "table":
      return (
        <div
          className="overflow-x-auto rounded-[14px] border bg-[#FAF8F3] px-4 py-3"
          style={{ borderColor: palette.hairline }}
        >
          {block.caption ? (
            <div className="mb-2 text-xs font-semibold" style={{ color: palette.muted }}>
              {block.caption}
            </div>
          ) : null}
          <table className="w-full border-collapse text-left text-sm tabular-nums">
            <thead>
              <tr className="border-b" style={{ borderColor: palette.hairline }}>
                {block.headers.map((h, idx) => (
                  <th
                    key={idx}
                    className="py-2 pr-4 font-semibold"
                    style={{ color: palette.ink }}
                  >
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {block.rows.map((row, rIdx) => (
                <tr
                  key={rIdx}
                  className="border-b last:border-b-0"
                  style={{ borderColor: palette.hairline }}
                >
                  {row.map((cell, cIdx) => (
                    <td key={cIdx} className="py-2 pr-4 align-top" style={{ color: palette.muted }}>
                      {cell}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );

    case "bar_chart":
      return <BarChartSvg block={block} palette={palette} />;

    case "line_chart":
      return <LineChartSvg block={block} palette={palette} />;

    case "scatter_chart":
      return <ScatterChartSvg block={block} palette={palette} />;

    case "process_flow":
      return <ProcessFlowDiagram block={block} palette={palette} />;

    case "relationship_diagram":
      return <RelationshipDiagramSvg block={block} palette={palette} />;

    case "hierarchy_diagram":
      return <HierarchyDiagramSvg block={block} palette={palette} />;

    case "grid":
      return (
        <div
          className={`grid grid-cols-1 gap-3.5 ${
            block.columns === 3 ? "md:grid-cols-3" : "sm:grid-cols-2"
          }`}
        >
          {block.items.map((item, idx) => (
            <div
              key={`${item.title}-${idx}`}
              className="rounded-[14px] border bg-[#FAF8F3] p-4 space-y-1.5"
              style={{ borderColor: palette.hairline }}
            >
              {item.tag ? (
                <div
                  className="font-mono tabular-nums text-[11px] font-semibold"
                  style={{ color: palette.accent1 }}
                >
                  {item.tag}
                </div>
              ) : null}
              <div className="text-sm font-semibold" style={{ color: palette.ink }}>
                {item.title}
              </div>
              <p className="text-sm leading-relaxed" style={{ color: palette.muted }}>
                {item.body}
              </p>
            </div>
          ))}
        </div>
      );

    case "divider":
      return (
        <div className="flex items-center gap-3 py-1">
          <div className="h-px flex-1" style={{ backgroundColor: palette.hairline }} />
          {block.label ? (
            <span className="text-xs font-medium" style={{ color: palette.muted }}>
              {block.label}
            </span>
          ) : null}
          <div className="h-px flex-1" style={{ backgroundColor: palette.hairline }} />
        </div>
      );

    case "summary":
      return (
        <div
          className="min-w-0 rounded-[12px] border p-3.5 sm:p-4 space-y-1"
          style={{
            borderColor: palette.hairline,
            backgroundColor: palette.badgeBg,
          }}
        >
          <div
            className="text-[11px] font-semibold uppercase tracking-wider"
            style={{ color: palette.ink }}
          >
            {block.title}
          </div>
          <p className="text-[0.88rem] sm:text-[0.94rem] leading-[1.52] break-words [overflow-wrap:anywhere]" style={{ color: palette.ink }}>
            {stripInlineUrls(block.text)}
          </p>
        </div>
      );

    default:
      return null;
  }
}
