"use client";

import React, { useMemo } from "react";
import { ArrowRight, CheckCircle2, Sparkles, Volume2 } from "lucide-react";
import { getCharacterById } from "@/lib/characters";
import { resolveSubjectPastel } from "@/lib/design-tokens";
import { getUIText, translateSubject } from "@/lib/i18n";
import { speakCurioLine } from "@/lib/quiz-audio";
import { useAppStore } from "@/stores/useAppStore";
import { Button } from "@/components/ui/DesignPrimitives";
import { CompanionMascot } from "@/components/characters/CompanionMascot";

interface QuizTransitionCardProps {
  topic: string;
  subject: string;
  completedResult?: { score: number; total: number; accuracy: number };
  onTakeQuiz: () => void;
  onDismiss: () => void;
}

export function QuizTransitionCard({
  topic,
  subject,
  completedResult,
  onTakeQuiz,
  onDismiss,
}: QuizTransitionCardProps) {
  const pastel = resolveSubjectPastel(subject);
  const setQuizSoundEnabled = useAppStore((s) => s.setQuizSoundEnabled);
  const activeLang = useAppStore((s) => s.preferences?.language || "en");
  const selectedCharacterId = useAppStore((s) => s.rewards?.selected_character_id || "curio");
  const activeCompanion = getCharacterById(selectedCharacterId);
  const t = getUIText(activeLang);
  const displaySubject = translateSubject(subject, activeLang);

  const dialogue = useMemo(() => {
    const cleanTopic = topic.replace(/[?!.]+$/, "").trim();
    const shortTopic =
      cleanTopic.length > 48 ? `${cleanTopic.slice(0, 45).trim()}...` : cleanTopic;
    const digest = Array.from(topic).reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
    const lines = t.quiz.dialogueLines(shortTopic, displaySubject);
    return lines[digest % lines.length];
  }, [topic, displaySubject, t]);

  if (completedResult) {
    return (
      <div className="mx-auto w-full max-w-4xl px-3 pb-6 sm:px-6 animate-curio-pop">
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-[18px] border border-[#6C9B83]/45 bg-[#D9EDE2]/60 px-5 py-4 text-sm text-[#292735] shadow-soft">
          <div className="flex items-center gap-3.5 min-w-0">
            <CompanionMascot
              characterId={activeCompanion.id}
              expression="celebrating"
              size={76}
            />
            <div className="min-w-0 space-y-0.5">
              <div className="flex items-center gap-1.5 font-semibold text-[#292735]">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-[#4D7D65]" />
                <span className="truncate">{t.quiz.completeBanner}</span>
              </div>
              <p className="font-mono tabular-nums text-xs text-[#3E6B55]">
                {t.quiz.scoreLabel} {completedResult.score}/{completedResult.total} ·{" "}
                {completedResult.accuracy}% {t.quiz.accuracyLabel.toLowerCase()}
              </p>
            </div>
          </div>
          <span className="text-xs font-medium text-[#3E6B55] whitespace-nowrap">
            {t.quiz.completed}
          </span>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-4xl px-3 pb-8 sm:px-6 animate-curio-pop">
      <div
        className="relative rounded-[18px] border border-[#292735]/12 bg-[#FFFDF9] p-5 sm:p-7 shadow-editorial"
        style={{
          backgroundImage: `linear-gradient(135deg, ${pastel.bg}65 0%, #FFFDF9 58%, #E9E1F840 100%)`,
        }}
      >
        <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
          {/* Active Companion Mascot + Speech Bubble */}
          <div className="flex flex-col items-center sm:flex-row sm:items-center gap-4 min-w-0 flex-1">
            <CompanionMascot
              characterId={activeCompanion.id}
              expression="excited"
              size={132}
              className="shrink-0"
              label={`${activeCompanion.name} the ${activeCompanion.species.toLowerCase()} invites you to a quiz`}
            />

            <div className="relative min-w-0 flex-1 rounded-[16px] border border-[#292735]/10 bg-[#FFFDF9] px-4 py-3.5 shadow-soft">
              {/* Speech bubble tail pointing left toward companion */}
              <span
                aria-hidden="true"
                className="hidden sm:block absolute -left-2 top-8 h-3.5 w-3.5 rotate-45 border-b border-l border-[#292735]/10 bg-[#FFFDF9]"
              />

              <div className="flex items-center justify-between gap-2 mb-1">
                <div className="flex items-center gap-2 text-xs text-[#625F6E] min-w-0">
                  <span className="font-playful font-semibold text-[#6D59A2]">
                    {activeCompanion.name}
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setQuizSoundEnabled(true);
                    speakCurioLine(dialogue, true, "cheerful", activeLang);
                  }}
                  aria-label={t.quiz.hearCurio}
                  title={t.quiz.hearCurio}
                  className="inline-flex h-7 w-7 items-center justify-center rounded-subtle text-[#6D59A2] transition-colors hover:bg-[#E9E1F8]/70 hover:text-[#292735]"
                >
                  <Volume2 className="h-3.5 w-3.5" />
                </button>
              </div>

              <p className="font-editorial text-base sm:text-lg font-medium leading-snug text-[#292735]">
                &ldquo;{dialogue}&rdquo;
              </p>
            </div>
          </div>

          {/* CTA Buttons */}
          <div className="flex flex-wrap items-center gap-2.5 shrink-0 sm:pl-2">
            <Button
              type="button"
              onClick={onTakeQuiz}
              className="bg-[#8875B9] text-[#FFFDF9] hover:bg-[#7562A8] hover:-translate-y-0.5 shadow-soft"
            >
              <Sparkles className="h-4 w-4" />
              <span>{t.quiz.letsGo}</span>
              <ArrowRight className="h-4 w-4" />
            </Button>
            <Button type="button" variant="ghost" onClick={onDismiss}>
              {t.quiz.maybeLater}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
