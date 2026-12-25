"use client";

import React from "react";
import { Loader2, RefreshCw } from "lucide-react";
import { Button, SurfaceCard } from "@/components/ui/DesignPrimitives";
import { CuriosityMark } from "@/components/ui/CuriosityBrand";

interface LoadingScreenProps {
  label?: string;
  title?: string;
  subtitle?: string;
  error?: string | null;
  onRetry?: () => void;
}

export function LoadingScreen({
  label = "Preparing Curiosity",
  title = "Opening your reading space",
  subtitle = "Restoring your session and personalized preferences.",
  error = null,
  onRetry,
}: LoadingScreenProps) {
  return (
    <div className="flex h-full w-full items-center justify-center bg-[#FAF8F3] px-5 text-[#292735]">
      <SurfaceCard className="w-full max-w-md p-6 sm:p-8 space-y-5">
        {error ? (
          <>
            <div className="flex items-center gap-2.5 text-xs font-medium text-[#9F3A2B]">
              <span className="h-2 w-2 rounded-sm bg-[#D98F7C]" aria-hidden="true" />
              <span>Connection issue</span>
            </div>
            <h2 className="font-editorial text-2xl font-semibold tracking-tight text-[#292735]">
              Could not reach Curiosity
            </h2>
            <p className="text-sm leading-relaxed text-[#625F6E]">{error}</p>
            {onRetry ? (
              <Button type="button" onClick={onRetry}>
                <RefreshCw className="h-4 w-4" />
                <span>Try again</span>
              </Button>
            ) : null}
          </>
        ) : (
          <>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5 text-xs font-medium text-[#6D59A2]">
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>{label}</span>
              </div>
              <CuriosityMark size={22} />
            </div>
            <h2 className="font-editorial text-2xl font-semibold tracking-tight text-[#292735]">
              {title}
            </h2>
            <p className="text-sm leading-relaxed text-[#625F6E]">{subtitle}</p>
            <div className="space-y-2.5 pt-1 animate-pulse">
              <div className="h-3 w-4/5 rounded-md bg-[#E9E1F8]" />
              <div className="h-3 w-full rounded-md bg-[#F7E9B5]/80" />
              <div className="h-3 w-2/3 rounded-md bg-[#D9EDE2]" />
            </div>
          </>
        )}
      </SurfaceCard>
    </div>
  );
}
