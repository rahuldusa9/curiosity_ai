import React, { Suspense } from "react";
import { KnowledgeWorkspace } from "@/components/knowledge/KnowledgeWorkspace";
import { LoadingScreen } from "@/components/ui/LoadingScreen";

export default function KnowledgePage() {
  return (
    <Suspense
      fallback={
        <LoadingScreen
          label="Knowledge"
          title="Opening topic studio"
          subtitle="Preparing your 10-page learning workspace."
        />
      }
    >
      <KnowledgeWorkspace />
    </Suspense>
  );
}
