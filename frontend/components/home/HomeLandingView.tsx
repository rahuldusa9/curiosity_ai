"use client";

import React, { Suspense } from "react";
import { getUIText } from "@/lib/i18n";
import { useAppStore } from "@/stores/useAppStore";
import { KnowledgeWorkspace } from "@/components/knowledge/KnowledgeWorkspace";

export function HomeLandingView() {
  const lang = useAppStore((s) => s.preferences?.language || "en");
  const t = getUIText(lang);

  return (
    <Suspense
      fallback={
        <div className="flex h-full items-center justify-center bg-[#FAF8F3] text-sm font-medium text-[#625F6E]">
          {t.loading.loadingCuriosity}
        </div>
      }
    >
      <KnowledgeWorkspace mode="home" />
    </Suspense>
  );
}
