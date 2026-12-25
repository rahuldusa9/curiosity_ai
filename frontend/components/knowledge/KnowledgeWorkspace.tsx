"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ArrowLeft, ArrowRight, ChevronLeft, ChevronRight, Loader2, Search, X } from "lucide-react";
import {
  ApiError,
  fetchFeaturedTopics,
  fetchKnowledgeCarousel,
  fetchQuizHistory,
  generateKnowledgeCarousel,
  listKnowledgeCarousels,
  sendInteractionsBatch,
  type FeaturedTopicBox,
  type InteractionPayload,
} from "@/lib/api";
import { cacheKnowledgeCarousel, readCachedCarousel } from "@/lib/indexeddb";
import { getUIText, translateDifficulty, translateSubject } from "@/lib/i18n";
import { resolveSlidePastelTheme, resolveSubjectPastel } from "@/lib/design-tokens";
import type { ContentBlock, KnowledgeCarousel } from "@/schemas/content";
import { useAppStore } from "@/stores/useAppStore";
import { DynamicSlideRenderer } from "@/components/renderer/DynamicSlideRenderer";
import { CurioQuizModal } from "@/components/quiz/CurioQuizModal";
import { QuizTransitionCard } from "@/components/quiz/QuizTransitionCard";
import { TopicCardIllustration } from "@/components/home/TopicCardIllustrations";
import { CompanionMascot } from "@/components/characters/CompanionMascot";
import { Button, ProgressBar, SurfaceCard } from "@/components/ui/DesignPrimitives";

function makeKnowledgeEventId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return `kn_evt_${crypto.randomUUID().replace(/-/g, "").slice(0, 18)}`;
  }
  return `kn_evt_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 9)}`;
}

function slugifyTopic(topic: string): string {
  return (
    topic
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "_")
      .replace(/^_+|_+$/g, "")
      .slice(0, 96) || "knowledge_topic"
  );
}

function extractCarouselReadingText(carousel: KnowledgeCarousel): string {
  const parts: string[] = [];
  for (const page of carousel.pages) {
    for (const b of page.blocks as ContentBlock[]) {
      if (b.type === "heading" || b.type === "subheading") {
        continue;
      }
      if ("text" in b && typeof b.text === "string") {
        parts.push(b.text);
      } else if (b.type === "rich_text") {
        parts.push(b.segments.map((s) => s.text).join(""));
      } else if (b.type === "example") {
        parts.push(b.body);
      } else if (b.type === "ordered_list" || b.type === "unordered_list") {
        parts.push(...b.items);
      } else if (b.type === "grid") {
        for (const item of b.items) {
          parts.push(item.body);
        }
      } else if (b.type === "timeline") {
        for (const ev of b.events) {
          parts.push(ev.detail);
        }
      } else if (b.type === "comparison") {
        for (const c of b.columns) {
          parts.push(c.body);
        }
      } else if (b.type === "metric_callout") {
        if (b.context) parts.push(`${b.value} — ${b.label}: ${b.context}`);
        else parts.push(`${b.value} — ${b.label}`);
      } else if (b.type === "summary") {
        parts.push(b.text);
      }
    }
  }
  return parts
    .map((p) => p.replace(/\s+/g, " ").trim())
    .filter(Boolean)
    .join("\n")
    .trim() || carousel.topic;
}

export function KnowledgeWorkspace({ mode = "knowledge" }: { mode?: "knowledge" | "home" } = {}) {
  const isHome = mode === "home";
  const searchParams = useSearchParams();
  const sessionReady = useAppStore((s) => s.sessionReady);
  const preferences = useAppStore((s) => s.preferences);
  const topicDraft = useAppStore((s) => s.knowledgeTopicDraft);
  const setTopicDraft = useAppStore((s) => s.setKnowledgeTopicDraft);
  const activeCarousel = useAppStore((s) => s.activeCarousel);
  const activePage = useAppStore((s) => s.activeCarouselPage);
  const viewMode = useAppStore((s) => s.knowledgeViewMode);
  const openCarousel = useAppStore((s) => s.openCarousel);
  const setActiveCarouselPage = useAppStore((s) => s.setActiveCarouselPage);
  const setViewMode = useAppStore((s) => s.setKnowledgeViewMode);
  const dismissedQuizIds = useAppStore((s) => s.dismissedQuizIds);
  const completedQuizzes = useAppStore((s) => s.completedQuizzes);
  const dismissQuizPrompt = useAppStore((s) => s.dismissQuizPrompt);
  const markQuizCompleted = useAppStore((s) => s.markQuizCompleted);
  const rewards = useAppStore((s) => s.rewards);
  const activeCharacterId = rewards?.selected_character_id || "curio";

  const trackingEnabled = preferences?.personalization_enabled ?? true;
  const activeLang = preferences?.language || "en";
  const t = getUIText(activeLang);

  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [quizModalOpen, setQuizModalOpen] = useState(false);
  const [searchPopupOpen, setSearchPopupOpen] = useState(false);
  const [featuredTopics, setFeaturedTopics] = useState<FeaturedTopicBox[]>([]);
  const [loadingFeatured, setLoadingFeatured] = useState(false);
  const [recentList, setRecentList] = useState<
    Array<{
      carousel_id: string;
      topic: string;
      subject: string;
      difficulty: string;
      created_at: string;
    }>
  >([]);

  const horizontalRef = useRef<HTMLDivElement | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const searchWrapRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const onPointerDown = (e: MouseEvent) => {
      if (searchWrapRef.current && !searchWrapRef.current.contains(e.target as Node)) {
        setSearchPopupOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setSearchPopupOpen(false);
      }
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, []);

  // Knowledge reading telemetry session refs
  const readingSessionRef = useRef<{
    carousel: KnowledgeCarousel;
    activeStartMs: number | null;
    accumulatedMs: number;
    maxPage: number;
    pagesSeen: Set<number>;
  } | null>(null);
  const seenCarouselIdsRef = useRef<Set<string>>(new Set());

  const finalizeKnowledgeReading = useCallback(() => {
    const sess = readingSessionRef.current;
    if (!sess) return;
    readingSessionRef.current = null;
    if (!trackingEnabled) return;

    const now = performance.now();
    if (sess.activeStartMs !== null && !document.hidden) {
      sess.accumulatedMs += Math.max(0, now - sess.activeStartMs);
    }

    const activeMs = Math.round(sess.accumulatedMs);
    const totalPages = Math.max(1, sess.carousel.pages.length);
    const depth = Math.max(0.15, Math.min(1, (sess.maxPage + 1) / totalPages));
    const isRevisit = seenCarouselIdsRef.current.has(sess.carousel.carousel_id);
    seenCarouselIdsRef.current.add(sess.carousel.carousel_id);

    const viewedWords = Array.from(sess.pagesSeen).reduce((sum, idx) => {
      return sum + (sess.carousel.pages[idx]?.word_count ?? 50);
    }, 0);
    const estSeconds = Math.max(15, Math.min(75, sess.pagesSeen.size * 18));

    const payload: InteractionPayload = {
      event_id: makeKnowledgeEventId(),
      content_id: sess.carousel.carousel_id,
      concept_id: slugifyTopic(sess.carousel.topic),
      subject: sess.carousel.subject || "Interdisciplinary",
      event_type: isRevisit ? "revisit" : activeMs < 1500 && depth <= 0.15 ? "impression" : "dwell",
      active_ms: activeMs,
      estimated_read_seconds: estSeconds,
      word_count: Math.max(40, viewedWords),
      scroll_depth: depth,
      is_revisit: isRevisit,
    };

    void sendInteractionsBatch([payload]).catch(() => {
      // Non-fatal telemetry flush
    });
  }, [trackingEnabled]);

  useEffect(() => {
    if (viewMode !== "carousel" || !activeCarousel || !trackingEnabled) {
      finalizeKnowledgeReading();
      return;
    }

    if (readingSessionRef.current?.carousel.carousel_id !== activeCarousel.carousel_id) {
      finalizeKnowledgeReading();
      const initialPages = new Set<number>([activePage]);
      readingSessionRef.current = {
        carousel: activeCarousel,
        activeStartMs: document.hidden ? null : performance.now(),
        accumulatedMs: 0,
        maxPage: activePage,
        pagesSeen: initialPages,
      };
      const isRevisit = seenCarouselIdsRef.current.has(activeCarousel.carousel_id);
      void sendInteractionsBatch([
        {
          event_id: makeKnowledgeEventId(),
          content_id: activeCarousel.carousel_id,
          concept_id: slugifyTopic(activeCarousel.topic),
          subject: activeCarousel.subject || "Interdisciplinary",
          event_type: isRevisit ? "revisit" : "impression",
          active_ms: 0,
          estimated_read_seconds: Math.max(15, activeCarousel.pages[activePage]?.estimated_read_seconds ?? 30),
          word_count: activeCarousel.pages[activePage]?.word_count ?? 50,
          scroll_depth: Math.max(0.1, (activePage + 1) / Math.max(1, activeCarousel.pages.length)),
          is_revisit: isRevisit,
        },
      ]).catch(() => {
        // Non-fatal
      });
    } else {
      const sess = readingSessionRef.current;
      sess.maxPage = Math.max(sess.maxPage, activePage);
      sess.pagesSeen.add(activePage);
    }
  }, [activeCarousel, activePage, finalizeKnowledgeReading, trackingEnabled, viewMode]);

  useEffect(() => {
    const onVisibility = () => {
      const sess = readingSessionRef.current;
      if (!sess) return;
      const now = performance.now();
      if (document.hidden) {
        if (sess.activeStartMs !== null) {
          sess.accumulatedMs += Math.max(0, now - sess.activeStartMs);
          sess.activeStartMs = null;
        }
      } else if (sess.activeStartMs === null) {
        sess.activeStartMs = now;
      }
    };

    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      finalizeKnowledgeReading();
    };
  }, [finalizeKnowledgeReading]);

  useEffect(() => {
    const prefill = searchParams?.get("topic");
    if (prefill && prefill.trim().length >= 2) {
      setTopicDraft(prefill.trim());
      setViewMode("input");
    }
  }, [searchParams, setTopicDraft, setViewMode]);

  useEffect(() => {
    if (!sessionReady) return;
    fetchQuizHistory()
      .then((history) => {
        for (const attempt of history.recent_attempts) {
          markQuizCompleted(
            attempt.content_id,
            attempt.score,
            attempt.total_questions,
            attempt.accuracy_percent
          );
          markQuizCompleted(
            `topic:${attempt.topic.trim().toLowerCase()}`,
            attempt.score,
            attempt.total_questions,
            attempt.accuracy_percent
          );
        }
      })
      .catch(() => {
        // Non-fatal
      });
  }, [markQuizCompleted, sessionReady]);

  useEffect(() => {
    if (!sessionReady || viewMode !== "input") return;
    listKnowledgeCarousels()
      .then(setRecentList)
      .catch(() => {
        // Non-fatal
      });
  }, [sessionReady, viewMode]);

  useEffect(() => {
    if (!isHome) return;
    if (!sessionReady) return;
    const controller = new AbortController();
    setLoadingFeatured(true);
    fetchFeaturedTopics(controller.signal)
      .then((res) => {
        setFeaturedTopics(res.items.slice(0, 6));
      })
      .catch(() => {
        // Keep existing boxes if offline
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoadingFeatured(false);
        }
      });
    return () => controller.abort();
  }, [activeLang, isHome, sessionReady]);

  // Whenever user lands fresh on the home route, show the search + 6 boxes view first
  useEffect(() => {
    if (isHome) {
      setViewMode("input");
    }
  }, [isHome, setViewMode]);

  useEffect(() => {
    const el = horizontalRef.current;
    if (!el || viewMode !== "carousel" || !activeCarousel) return;
    if (activePage > 0) {
      el.scrollTo({
        left: activePage * el.clientWidth,
        behavior: "instant" as ScrollBehavior,
      });
    }
  }, [activeCarousel, activePage, viewMode]);

  const handleCarouselScroll = () => {
    const el = horizontalRef.current;
    if (!el || el.clientWidth === 0) return;
    const idx = Math.round(el.scrollLeft / el.clientWidth);
    if (idx !== activePage && idx >= 0 && idx < 10) {
      setActiveCarouselPage(idx);
    }
  };

  const scrollToPage = (targetIndex: number) => {
    const el = horizontalRef.current;
    if (!el) return;
    const clamped = Math.max(0, Math.min(9, targetIndex));
    el.scrollTo({
      left: clamped * el.clientWidth,
      behavior: "smooth",
    });
    setActiveCarouselPage(clamped);
  };

  const generateByTopic = useCallback(
    async (rawTopic: string) => {
      const trimmed = rawTopic.trim();
      if (trimmed.length < 2) {
        setError(t.home.enterTopicError);
        return;
      }

      setTopicDraft(trimmed);
      setSearchPopupOpen(false);
      setGenerating(true);
      setError(null);
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      try {
        const carousel = await generateKnowledgeCarousel(trimmed, controller.signal);
        await cacheKnowledgeCarousel(carousel);
        openCarousel(carousel, 0);
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") return;
        setError(
          err instanceof ApiError
            ? err.message
            : "Unable to generate this learning sequence right now. Your topic is preserved to retry."
        );
      } finally {
        setGenerating(false);
      }
    },
    [openCarousel, setTopicDraft, t.home.enterTopicError]
  );

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    await generateByTopic(topicDraft);
  };

  const trimmedDraft = topicDraft.trim();
  const filteredRecent = useMemo(() => {
    if (!trimmedDraft) return [];
    const q = trimmedDraft.toLowerCase();
    const matched = recentList.filter(
      (item) =>
        item.topic.toLowerCase().includes(q) || item.subject.toLowerCase().includes(q)
    );
    return (matched.length > 0 ? matched : recentList).slice(0, 6);
  }, [recentList, trimmedDraft]);
  const showSearchPopup = searchPopupOpen && trimmedDraft.length > 0 && !generating;

  const handleOpenSaved = async (carouselId: string) => {
    setError(null);
    const cached = await readCachedCarousel(carouselId);
    if (cached) {
      openCarousel(cached, activeCarousel?.carousel_id === carouselId ? activePage : 0);
      return;
    }
    try {
      const loaded = await fetchKnowledgeCarousel(carouselId);
      await cacheKnowledgeCarousel(loaded);
      openCarousel(loaded, 0);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not load saved topic.");
    }
  };

  const carouselQuizText = useMemo(
    () => (activeCarousel ? extractCarouselReadingText(activeCarousel) : ""),
    [activeCarousel]
  );

  if (viewMode === "carousel" && activeCarousel) {
    const activeTheme = resolveSlidePastelTheme(activePage, activeCarousel.subject);

    return (
      <div
        className="relative flex h-full w-full flex-col overflow-hidden transition-colors duration-300"
        style={{ backgroundColor: activeTheme.pageBg }}
      >
        {/* Magazine Carousel Top Controls */}
        <div className="flex flex-col border-b border-[#292735]/10 bg-[#FFFDF9]/95 backdrop-blur-sm shrink-0">
          <div className="flex h-12 items-center justify-between gap-3 px-4 sm:px-6">
            <button
              type="button"
              onClick={() => setViewMode("input")}
              className="inline-flex items-center gap-1.5 rounded-subtle px-2.5 py-1.5 text-xs font-medium text-[#292735] whitespace-nowrap shrink-0 transition-colors hover:bg-[#E9E1F8]/60"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>{isHome ? t.knowledge.back : t.knowledge.topics}</span>
            </button>

            <div className="flex items-center gap-2 min-w-0">
              <span
                aria-hidden="true"
                className="h-2 w-2 rounded-[3px] shrink-0 hidden sm:inline-block"
                style={{ backgroundColor: activeTheme.accent }}
              />
              <span className="truncate text-xs font-medium text-[#292735] max-w-[180px] sm:max-w-md">
                {activeCarousel.topic}
              </span>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => scrollToPage(activePage - 1)}
                disabled={activePage <= 0}
                aria-label={t.knowledge.previousPage}
                className="flex h-8 w-8 items-center justify-center rounded-subtle border border-[#292735]/12 bg-[#FAF8F3] text-[#292735] transition-colors hover:bg-[#E9E1F8] disabled:opacity-35 disabled:pointer-events-none"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <span className="font-mono tabular-nums text-xs text-[#625F6E] px-1.5 whitespace-nowrap">
                {activePage + 1} / {activeCarousel.pages.length}
              </span>
              <button
                type="button"
                onClick={() => scrollToPage(activePage + 1)}
                disabled={activePage >= activeCarousel.pages.length - 1}
                aria-label={t.knowledge.nextPage}
                className="flex h-8 w-8 items-center justify-center rounded-subtle border border-[#292735]/12 bg-[#FAF8F3] text-[#292735] transition-colors hover:bg-[#E9E1F8] disabled:opacity-35 disabled:pointer-events-none"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* 10-page interactive segment bar */}
          <div className="px-4 pb-2 sm:px-6">
            <div className="mx-auto grid max-w-4xl grid-cols-10 gap-1.5" role="tablist" aria-label="Carousel page progress">
              {activeCarousel.pages.map((p) => {
                const isCurrent = p.page_index === activePage;
                const isVisited = p.page_index <= activePage;
                const segTheme = resolveSlidePastelTheme(p.page_index, activeCarousel.subject);
                return (
                  <button
                    key={p.page_index}
                    type="button"
                    role="tab"
                    aria-selected={isCurrent}
                    aria-label={`Page ${p.page_index + 1}: ${p.page_title}`}
                    onClick={() => scrollToPage(p.page_index)}
                    className="h-1.5 rounded-full transition-colors duration-200 focus-visible:outline-offset-2"
                    style={{
                      backgroundColor: isCurrent
                        ? segTheme.accent
                        : isVisited
                        ? segTheme.cardBg
                        : "rgba(41, 39, 53, 0.1)",
                    }}
                  />
                );
              })}
            </div>
          </div>
        </div>

        {/* Horizontal Snap Pages */}
        <div
          ref={horizontalRef}
          onScroll={handleCarouselScroll}
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === "ArrowRight") {
              e.preventDefault();
              scrollToPage(activePage + 1);
            } else if (e.key === "ArrowLeft") {
              e.preventDefault();
              scrollToPage(activePage - 1);
            }
          }}
          aria-label={`Knowledge carousel: ${activeCarousel.topic}`}
          className="flex flex-1 min-h-0 w-full snap-x snap-mandatory overflow-x-auto overflow-y-hidden scroll-smooth focus:outline-none no-scrollbar"
        >
          {activeCarousel.pages.map((page, idx) => {
            const isLastFlashCard = idx === activeCarousel.pages.length - 1;
            const completedEntry =
              completedQuizzes[activeCarousel.carousel_id] ||
              completedQuizzes[`topic:${activeCarousel.topic.trim().toLowerCase()}`];
            const showAfterTenCards =
              isLastFlashCard &&
              (!dismissedQuizIds[activeCarousel.carousel_id] || Boolean(completedEntry));

            const slideTheme = resolveSlidePastelTheme(idx, activeCarousel.subject);

            return (
              <section
                key={page.page_index}
                data-page-index={page.page_index}
                className="h-full w-full shrink-0 snap-start snap-always overflow-y-auto overflow-x-hidden scroll-centered"
                style={{ backgroundColor: slideTheme.pageBg }}
              >
                <div className="flex min-h-full w-full flex-col justify-center">
                  <DynamicSlideRenderer
                    design={page.design}
                    blocks={page.blocks}
                    subjectLabel={page.pedagogical_role}
                    difficulty={translateDifficulty(activeCarousel.difficulty, activeLang)}
                    colorIndex={idx}
                    fullHeight={false}
                    metaRight={
                      <span
                        className="font-mono tabular-nums text-xs"
                        style={{ color: slideTheme.muted }}
                      >
                        {t.knowledge.pageOf(page.page_index + 1, activeCarousel.pages.length)}
                      </span>
                    }
                  />

                  {showAfterTenCards ? (
                    <QuizTransitionCard
                      topic={activeCarousel.topic}
                      subject={activeCarousel.subject}
                      completedResult={completedEntry}
                      onTakeQuiz={() => {
                        if (!completedEntry) {
                          setQuizModalOpen(true);
                        }
                      }}
                      onDismiss={() => dismissQuizPrompt(activeCarousel.carousel_id)}
                    />
                  ) : null}
                </div>
              </section>
            );
          })}
        </div>

        {quizModalOpen ? (
          <CurioQuizModal
            card={{
              content_id: activeCarousel.carousel_id,
              concept: activeCarousel.topic,
              subject: activeCarousel.subject,
              difficulty: activeCarousel.difficulty,
              related_concepts: [],
            }}
            contentText={carouselQuizText}
            backLabel={isHome ? t.quiz.backToHome : t.quiz.backToKnowledge}
            onClose={() => setQuizModalOpen(false)}
            onFinishToKnowledge={() => {
              setQuizModalOpen(false);
              setViewMode("input");
            }}
            onQuizCompleted={(attempt) => {
              markQuizCompleted(
                activeCarousel.carousel_id,
                attempt.score,
                attempt.total_questions,
                attempt.accuracy_percent
              );
              markQuizCompleted(
                `topic:${activeCarousel.topic.trim().toLowerCase()}`,
                attempt.score,
                attempt.total_questions,
                attempt.accuracy_percent
              );
            }}
          />
        ) : null}
      </div>
    );
  }

  if (isHome) {
    return (
      <div className="h-full w-full overflow-y-auto scroll-centered bg-[#FAF8F3] px-5 py-6 sm:px-8 sm:py-8 text-[#292735]">
        <div className="mx-auto max-w-6xl space-y-7 pb-10">
          {/* Top Search Bar — magnifying glass on the RIGHT; popup appears ONLY when typing */}
          <section ref={searchWrapRef} className="relative mx-auto max-w-3xl space-y-3">
            <form onSubmit={handleGenerate} className="space-y-3">
              <div className="flex w-full min-w-0 items-center gap-2 overflow-hidden rounded-[20px] border border-[#292735]/12 bg-[#FFFDF9] p-1.5 pl-4 shadow-soft transition-colors focus-within:border-[#8875B9]">
                <input
                  type="text"
                  value={topicDraft}
                  onChange={(e) => {
                    const nextVal = e.target.value;
                    setTopicDraft(nextVal);
                    setSearchPopupOpen(nextVal.trim().length > 0);
                  }}
                  onFocus={() => {
                    if (topicDraft.trim().length > 0) {
                      setSearchPopupOpen(true);
                    }
                  }}
                  placeholder={t.home.searchPlaceholder}
                  aria-label="Search any topic or question"
                  disabled={generating}
                  className="min-w-0 w-full flex-1 bg-transparent py-2.5 text-base text-[#292735] placeholder:text-[#777481] focus:outline-none disabled:opacity-60"
                />
                {trimmedDraft.length > 0 && !generating ? (
                  <button
                    type="button"
                    aria-label={t.home.clearSearch}
                    onClick={() => {
                      setTopicDraft("");
                      setSearchPopupOpen(false);
                    }}
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[#777481] transition-colors hover:bg-[#E9E1F8]/60 hover:text-[#292735]"
                  >
                    <X className="h-4 w-4" />
                  </button>
                ) : null}
                <button
                  type="submit"
                  aria-label={t.home.searchButton}
                  disabled={generating || trimmedDraft.length < 2}
                  className="flex h-11 shrink-0 items-center justify-center gap-2 rounded-[14px] bg-[#8875B9] px-4 sm:px-5 text-sm font-semibold text-[#FFFDF9] transition-colors hover:bg-[#7562A8] disabled:opacity-45"
                >
                  <span className="hidden sm:inline">
                    {generating ? t.home.loading : t.home.searchButton}
                  </span>
                  {generating ? (
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  ) : (
                    <Search className="h-4 w-4" aria-hidden="true" />
                  )}
                </button>
              </div>

              {/* Dropdown popup ONLY pops up when the user types something */}
              {showSearchPopup ? (
                <div
                  role="listbox"
                  aria-label={t.home.previousSearches}
                  className="absolute left-0 right-0 top-[62px] z-30 rounded-[18px] border border-[#292735]/12 bg-[#FFFDF9]/98 p-3 shadow-editorial backdrop-blur-md space-y-2.5 animate-curio-pop"
                >
                  <button
                    type="button"
                    onClick={() => void generateByTopic(trimmedDraft)}
                    className="flex w-full items-center justify-between gap-3 rounded-[12px] bg-[#E9E1F8]/55 px-3.5 py-2.5 text-left text-sm font-medium text-[#292735] transition-colors hover:bg-[#E9E1F8]"
                  >
                    <span className="truncate">{t.home.searchForQuery(trimmedDraft)}</span>
                    <Search className="h-4 w-4 shrink-0 text-[#6D59A2]" aria-hidden="true" />
                  </button>

                  {filteredRecent.length > 0 ? (
                    <div className="space-y-1.5 border-t border-[#292735]/10 pt-2.5">
                      <div className="px-1 text-[11px] font-semibold text-[#625F6E]">
                        {t.home.previousSearches}
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {filteredRecent.map((item) => {
                          const pastel = resolveSubjectPastel(item.subject);
                          return (
                            <button
                              key={item.carousel_id}
                              type="button"
                              disabled={generating}
                              onClick={() => {
                                setSearchPopupOpen(false);
                                void handleOpenSaved(item.carousel_id);
                              }}
                              style={{ backgroundColor: pastel.tint }}
                              className="inline-flex items-center gap-2 rounded-full border border-[#292735]/10 px-3.5 py-1.5 text-xs font-medium text-[#292735] transition-all hover:border-[#8875B9]/45 hover:-translate-y-0.5"
                            >
                              <span
                                aria-hidden="true"
                                className="h-2 w-2 rounded-full shrink-0"
                                style={{ backgroundColor: pastel.accent }}
                              />
                              <span className="max-w-[26ch] truncate">{item.topic}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ) : null}
                </div>
              ) : null}

              {generating ? (
                <div className="rounded-[14px] border border-[#292735]/10 bg-[#D9EDE2]/55 p-4 space-y-2.5">
                  <div className="flex items-center gap-2 text-xs font-medium text-[#3E6B55]">
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    <span>{t.home.buildingFlashCards}</span>
                  </div>
                  <ProgressBar value={68} max={100} accentColor="#6C9B83" label="Generation progress" />
                </div>
              ) : null}

              {error ? (
                <div className="rounded-subtle border border-[#D98F7C] bg-[#F4D9CD]/45 px-4 py-2.5 text-sm font-medium text-[#9F3A2B]">
                  {error}
                </div>
              ) : null}
            </form>
          </section>

          {/* 6 Fresh Topic Boxes */}
          <section className="space-y-5">
            {loadingFeatured && featuredTopics.length === 0 ? (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {Array.from({ length: 6 }).map((_, idx) => (
                  <div
                    key={idx}
                    className="h-44 animate-pulse rounded-[20px] border border-[#292735]/8 bg-[#FFFDF9]"
                  />
                ))}
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {featuredTopics.slice(0, 6).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    disabled={generating}
                    onClick={() => void generateByTopic(item.topicQuery)}
                    className={`group relative flex flex-col justify-between overflow-hidden rounded-[20px] border bg-gradient-to-br ${item.gradientClass} ${item.borderClass} p-5 text-left shadow-soft transition-all duration-200 hover:-translate-y-1 hover:shadow-editorial disabled:opacity-60`}
                  >
                    <div className="flex items-start justify-between gap-3 w-full">
                      <div className="min-w-0 flex-1 space-y-2">
                        <div className="text-xs font-semibold" style={{ color: item.accent }}>
                          {translateSubject(item.subject, activeLang)}
                        </div>
                        <h2 className="font-editorial text-[1.16rem] font-semibold leading-snug tracking-tight text-[#292735]">
                          {item.title}
                        </h2>
                        <p className="text-[13px] leading-relaxed text-[#292735]/80 line-clamp-3">
                          {item.excerpt}
                        </p>
                      </div>
                      <div className="self-center transition-transform duration-200 group-hover:scale-105 group-hover:-rotate-2">
                        <TopicCardIllustration kind={item.illustration} />
                      </div>
                    </div>

                    <div className="mt-4 flex items-center justify-between w-full border-t border-[#292735]/10 pt-3 text-xs font-semibold text-[#292735]">
                      <span>{t.home.openFlashCards}</span>
                      <ArrowRight className="h-3.5 w-3.5 transition-transform duration-150 group-hover:translate-x-1" />
                    </div>
                  </button>
                ))}
              </div>
            )}

            {/* Explore more button -> Discover */}
            <div className="flex justify-center pt-2">
              <Link
                href="/discover"
                className="group inline-flex items-center justify-center gap-2.5 rounded-full bg-gradient-to-r from-[#7F6BB8] to-[#8F7BC6] px-8 py-3.5 text-sm font-semibold text-[#FFFDF9] shadow-[0_8px_20px_rgba(111,91,166,0.28)] whitespace-nowrap transition-all duration-200 hover:-translate-y-0.5 hover:shadow-[0_12px_24px_rgba(111,91,166,0.34)]"
              >
                <span>{t.home.exploreMore}</span>
                <ArrowRight className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-1" />
              </Link>
            </div>
          </section>
        </div>
      </div>
    );
  }

  return (
    <div className="h-full w-full overflow-y-auto scroll-centered bg-[#FAF8F3] px-5 py-8 sm:px-8 sm:py-12">
      <div className="mx-auto max-w-3xl space-y-8 pb-8">
        <SurfaceCard className="p-6 sm:p-9 space-y-6">
          <div className="relative flex items-start justify-between gap-3 sm:items-center sm:gap-5">
            <header className="min-w-0 flex-1 space-y-2.5">
              <div className="flex items-center gap-2 text-xs font-medium text-[#4D7D65]">
                <span className="h-2 w-2 rounded-sm bg-[#6C9B83]" aria-hidden="true" />
                <span>{t.knowledge.studioLabel}</span>
              </div>
              <h1 className="font-editorial text-[clamp(1.9rem,4.4vw,2.75rem)] font-semibold leading-[1.08] tracking-tight text-[#292735]">
                {t.knowledge.title}
              </h1>
              <p className="max-w-[50ch] text-base leading-relaxed text-[#625F6E]">
                {t.knowledge.subtitle}
              </p>
            </header>
            <Link
              href="/characters"
              aria-label="View companion collection"
              className="shrink-0 -mt-1 -mr-1 sm:mt-0 sm:mr-0 rounded-2xl transition-transform duration-150 hover:scale-105 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#8875B9]"
            >
              <span className="sm:hidden">
                <CompanionMascot
                  characterId={activeCharacterId}
                  expression="thinking"
                  size={74}
                />
              </span>
              <span className="hidden sm:inline-flex">
                <CompanionMascot
                  characterId={activeCharacterId}
                  expression="thinking"
                  size={112}
                />
              </span>
            </Link>
          </div>

          <div ref={searchWrapRef} className="relative">
            <form onSubmit={handleGenerate} className="space-y-4">
              <div className="flex w-full min-w-0 items-center gap-1.5 sm:gap-2 overflow-hidden rounded-[16px] border border-[#292735]/15 bg-[#FAF8F3] p-1.5 pl-3.5 sm:pl-4 transition-colors focus-within:border-[#8875B9] focus-within:bg-[#FFFDF9]">
                <input
                  type="text"
                  value={topicDraft}
                  onChange={(e) => {
                    const nextVal = e.target.value;
                    setTopicDraft(nextVal);
                    setSearchPopupOpen(nextVal.trim().length > 0);
                  }}
                  onFocus={() => {
                    if (topicDraft.trim().length > 0) {
                      setSearchPopupOpen(true);
                    }
                  }}
                  placeholder={t.knowledge.inputPlaceholder}
                  aria-label="Topic to learn"
                  disabled={generating}
                  className="min-w-0 w-full flex-1 bg-transparent py-2 text-sm sm:text-base text-[#292735] placeholder:text-[#777481] focus:outline-none disabled:opacity-60"
                />
                {trimmedDraft.length > 0 && !generating ? (
                  <button
                    type="button"
                    aria-label={t.home.clearSearch}
                    onClick={() => {
                      setTopicDraft("");
                      setSearchPopupOpen(false);
                    }}
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[#777481] transition-colors hover:bg-[#E9E1F8]/60 hover:text-[#292735]"
                  >
                    <X className="h-4 w-4" />
                  </button>
                ) : null}
                <Button
                  type="submit"
                  size="md"
                  disabled={generating || trimmedDraft.length < 2}
                  className="rounded-[12px] px-3.5 sm:px-5 min-h-[42px] shrink-0"
                >
                  <span>{generating ? t.knowledge.composing : t.knowledge.generate}</span>
                  {generating ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Search className="h-4 w-4" />
                  )}
                </Button>
              </div>

              {showSearchPopup ? (
                <div
                  role="listbox"
                  aria-label={t.home.previousSearches}
                  className="absolute left-0 right-0 top-[62px] z-30 rounded-[16px] border border-[#292735]/12 bg-[#FFFDF9]/98 p-3 shadow-editorial backdrop-blur-md space-y-2.5 animate-curio-pop"
                >
                  <button
                    type="button"
                    onClick={() => void generateByTopic(trimmedDraft)}
                    className="flex w-full items-center justify-between gap-3 rounded-[10px] bg-[#E9E1F8]/55 px-3.5 py-2.5 text-left text-sm font-medium text-[#292735] transition-colors hover:bg-[#E9E1F8]"
                  >
                    <span className="truncate">{t.home.searchForQuery(trimmedDraft)}</span>
                    <Search className="h-4 w-4 shrink-0 text-[#6D59A2]" aria-hidden="true" />
                  </button>

                  {filteredRecent.length > 0 ? (
                    <div className="flex flex-wrap gap-2 border-t border-[#292735]/10 pt-2">
                      {filteredRecent.map((item) => {
                        const pastel = resolveSubjectPastel(item.subject);
                        return (
                          <button
                            key={item.carousel_id}
                            type="button"
                            onClick={() => {
                              setSearchPopupOpen(false);
                              void handleOpenSaved(item.carousel_id);
                            }}
                            style={{ backgroundColor: pastel.tint }}
                            className="inline-flex items-center gap-2 rounded-full border border-[#292735]/10 px-3 py-1 text-xs font-medium text-[#292735] hover:border-[#8875B9]/45"
                          >
                            <span
                              aria-hidden="true"
                              className="h-2 w-2 rounded-full"
                              style={{ backgroundColor: pastel.accent }}
                            />
                            <span className="max-w-[24ch] truncate">{item.topic}</span>
                          </button>
                        );
                      })}
                    </div>
                  ) : null}
                </div>
              ) : null}

              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs text-[#625F6E] mr-1">{t.knowledge.tryLabel}</span>
                {t.knowledge.suggestedTopics.map((suggestion) => (
                  <button
                    key={suggestion}
                    type="button"
                    disabled={generating}
                    onClick={() => setTopicDraft(suggestion)}
                    className="rounded-subtle border border-[#292735]/10 bg-[#FAF8F3] px-3 py-1.5 text-xs font-medium text-[#292735] transition-colors hover:border-[#8875B9]/50 hover:bg-[#E9E1F8]/45"
                  >
                    {suggestion}
                  </button>
                ))}
              </div>

              {generating ? (
                <div className="rounded-[14px] border border-[#292735]/10 bg-[#D9EDE2]/55 p-4 space-y-2.5">
                  <div className="flex items-center gap-2 text-xs font-medium text-[#3E6B55]">
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    <span>{t.knowledge.buildingSequence}</span>
                  </div>
                  <ProgressBar value={68} max={100} accentColor="#6C9B83" label="Generation progress" />
                </div>
              ) : null}

              {error ? (
                <div className="rounded-subtle border border-[#D98F7C] bg-[#F4D9CD]/45 px-4 py-2.5 text-sm font-medium text-[#9F3A2B]">
                  {error}
                </div>
              ) : null}
            </form>
          </div>
        </SurfaceCard>

        {(activeCarousel || recentList.length > 0) && (
          <section className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-editorial text-xl font-semibold tracking-tight text-[#292735]">
                {t.knowledge.yourGeneratedTopics}
              </h2>
              <span className="text-xs text-[#625F6E]">{t.knowledge.tenPageGuides}</span>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {activeCarousel ? (
                <button
                  type="button"
                  onClick={() => setViewMode("carousel")}
                  style={{ backgroundColor: resolveSubjectPastel(activeCarousel.subject).bg }}
                  className="group flex flex-col justify-between rounded-card border border-[#292735]/12 p-5 text-left transition-transform duration-150 hover:-translate-y-0.5 sm:col-span-2"
                >
                  <div className="flex items-center justify-between gap-3 w-full">
                    <span className="text-xs font-medium text-[#4D7D65]">
                      {t.knowledge.resumeSequence}
                    </span>
                    <span className="text-xs capitalize text-[#625F6E]">
                      {translateDifficulty(activeCarousel.difficulty, activeLang)}
                    </span>
                  </div>
                  <div className="mt-2 flex items-center justify-between gap-3 w-full">
                    <span className="font-editorial text-lg font-semibold text-[#292735]">
                      {activeCarousel.topic}
                    </span>
                    <ArrowRight className="h-4 w-4 text-[#292735] shrink-0 transition-transform group-hover:translate-x-0.5" />
                  </div>
                </button>
              ) : null}

              {recentList
                .filter((item) => item.carousel_id !== activeCarousel?.carousel_id)
                .map((item) => {
                  const pastel = resolveSubjectPastel(item.subject);
                  return (
                    <button
                      key={item.carousel_id}
                      type="button"
                      onClick={() => void handleOpenSaved(item.carousel_id)}
                      style={{ backgroundColor: pastel.tint }}
                      className="group flex flex-col justify-between rounded-card border border-[#292735]/10 p-5 text-left transition-transform duration-150 hover:-translate-y-0.5"
                    >
                      <div className="flex items-center justify-between gap-2 w-full text-xs">
                        <span className="capitalize text-[#625F6E]">
                          {translateDifficulty(item.difficulty, activeLang)}
                        </span>
                      </div>
                      <div className="mt-2.5 flex items-center justify-between gap-2 w-full">
                        <span className="font-editorial text-base font-semibold text-[#292735] line-clamp-2">
                          {item.topic}
                        </span>
                        <ArrowRight className="h-4 w-4 text-[#625F6E] shrink-0 transition-transform group-hover:translate-x-0.5 group-hover:text-[#292735]" />
                      </div>
                    </button>
                  );
                })}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
