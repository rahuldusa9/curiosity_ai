"use client";

import React from "react";
import { resolveSubjectPastel } from "@/lib/design-tokens";

export function Button({
  variant = "primary",
  size = "md",
  className = "",
  children,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "secondary" | "pastel" | "ghost" | "danger";
  size?: "sm" | "md" | "lg";
}) {
  const sizeClass =
    size === "sm"
      ? "px-3.5 py-2 text-xs min-h-[36px]"
      : size === "lg"
      ? "px-6 py-3 text-sm min-h-[46px]"
      : "px-5 py-2.5 text-sm min-h-[42px]";

  const variantClass =
    variant === "primary"
      ? "bg-[#292735] text-[#FFFDF9] hover:bg-[#3A374B] shadow-soft"
      : variant === "pastel"
      ? "bg-[#E9E1F8] text-[#292735] border border-[#292735]/10 hover:bg-[#DFD4F5]"
      : variant === "secondary"
      ? "bg-[#FFFDF9] text-[#292735] border border-[#292735]/14 hover:border-[#292735]/35"
      : variant === "danger"
      ? "bg-[#FFFDF9] text-[#9F3A2B] border border-[#D98F7C] hover:bg-[#F4D9CD]/35"
      : "bg-transparent text-[#625F6E] hover:text-[#292735] hover:bg-[#292735]/5";

  return (
    <button
      {...props}
      className={`inline-flex items-center justify-center gap-2 rounded-control font-medium whitespace-nowrap shrink-0 transition-all duration-150 disabled:opacity-45 disabled:pointer-events-none ${sizeClass} ${variantClass} ${className}`}
    >
      {children}
    </button>
  );
}

export function SurfaceCard({
  className = "",
  children,
  style,
}: {
  className?: string;
  children: React.ReactNode;
  style?: React.CSSProperties;
}) {
  return (
    <div
      style={style}
      className={`rounded-card border border-[#292735]/10 bg-[#FFFDF9] shadow-editorial ${className}`}
    >
      {children}
    </div>
  );
}

export function ProgressBar({
  value,
  max = 100,
  accentColor = "#8875B9",
  trackColor = "rgba(41, 39, 53, 0.08)",
  className = "",
  label,
}: {
  value: number;
  max?: number;
  accentColor?: string;
  trackColor?: string;
  className?: string;
  label?: string;
}) {
  const pct = max > 0 ? Math.max(0, Math.min(100, (value / max) * 100)) : 0;
  return (
    <div
      role="progressbar"
      aria-valuenow={Math.round(value)}
      aria-valuemin={0}
      aria-valuemax={max}
      aria-label={label}
      className={`h-1.5 w-full overflow-hidden rounded-full ${className}`}
      style={{ backgroundColor: trackColor }}
    >
      <div
        className="h-full rounded-full transition-transform duration-300 ease-out origin-left"
        style={{
          backgroundColor: accentColor,
          transform: `scaleX(${pct / 100})`,
        }}
      />
    </div>
  );
}

export function SubjectMetaLine({
  subject,
  secondary,
  trailing,
}: {
  subject: string;
  secondary?: string;
  trailing?: React.ReactNode;
}) {
  const pastel = resolveSubjectPastel(subject);
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#625F6E]">
      <div className="flex items-center gap-2 min-w-0">
        <span
          aria-hidden="true"
          className="h-2 w-2 rounded-[3px] shrink-0"
          style={{ backgroundColor: pastel.accent }}
        />
        <span className="font-medium text-[#292735] truncate">{subject}</span>
        {secondary ? (
          <>
            <span aria-hidden="true" className="text-[#777481]">
              ·
            </span>
            <span className="capitalize text-[#625F6E]">{secondary}</span>
          </>
        ) : null}
      </div>
      {trailing ? <div className="shrink-0">{trailing}</div> : null}
    </div>
  );
}
