"use client";

import React, { useEffect } from "react";
import { RefreshCw } from "lucide-react";
import { Button, SurfaceCard } from "@/components/ui/DesignPrimitives";

export default function AppRouteError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const isChunkError = /ChunkLoadError|Loading chunk .* failed/i.test(
    `${error?.name || ""} ${error?.message || ""}`
  );

  useEffect(() => {
    if (!isChunkError || typeof window === "undefined") return;
    try {
      const key = "curiosity_chunk_reload_ts";
      const last = Number(window.sessionStorage.getItem(key) || "0");
      const now = Date.now();
      if (now - last > 15000) {
        window.sessionStorage.setItem(key, String(now));
        window.location.reload();
      }
    } catch {
      // Ignore storage errors
    }
  }, [isChunkError]);

  return (
    <div className="flex h-full w-full items-center justify-center bg-[#FAF8F3] px-5">
      <SurfaceCard className="max-w-md p-7 space-y-4">
        <div className="text-xs font-medium text-[#6D59A2]">
          {isChunkError ? "App updated" : "Something went wrong"}
        </div>
        <h2 className="font-editorial text-2xl font-semibold text-[#292735]">
          {isChunkError ? "Refreshing this page" : "Unable to display this view"}
        </h2>
        <p className="text-sm leading-relaxed text-[#625F6E]">
          {isChunkError
            ? "A newer bundle was built while this tab was open. Reload to pick up the latest page."
            : error?.message || "An unexpected client error occurred."}
        </p>
        <div className="flex flex-wrap gap-2.5 pt-1">
          <Button
            type="button"
            onClick={() => {
              if (typeof window !== "undefined") {
                window.location.reload();
              } else {
                reset();
              }
            }}
          >
            <RefreshCw className="h-4 w-4" />
            <span>Reload page</span>
          </Button>
          {!isChunkError ? (
            <Button type="button" variant="secondary" onClick={reset}>
              Try again
            </Button>
          ) : null}
        </div>
      </SurfaceCard>
    </div>
  );
}
