"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowDown, ArrowUp, Loader2, RefreshCw } from "lucide-react";
import { ApiError, fetchFeed, generateMoreFeed } from "@/lib/api";
import { cacheDiscoverCards, readCachedDiscoverCards } from "@/lib/indexeddb";
import { getUIText, translateDifficulty, translateSubject } from "@/lib/i18n";
import { resolveSlidePastelTheme } from "@/lib/design-tokens";
import { useAppStore } from "@/stores/useAppStore";
import { useBehaviourTracker } from "@/hooks/useBehaviourTracker";
import { DynamicSlideRenderer } from "@/components/renderer/DynamicSlideRenderer";
import { Button, ProgressBar, SurfaceCard } from "@/components/ui/DesignPrimitives";

export function DiscoverFeed() {
  const sessionReady = useAppStore((s) => s.sessionReady);
  const preferences = useAppStore((s) => s.preferences);
  const cards = useAppStore((s) => s.discoverCards);
  const activeIndex = useAppStore((s) => s.discoverActiveIndex);
  const setCards = useAppStore((s) => s.setDiscoverCards);
  const appendCards = useAppStore((s) => s.appendDiscoverCards);
  const setActiveIndex = useAppStore((s) => s.setDiscoverActiveIndex);

  const [initialLoading, setInitialLoading] = useState(false);
  const [fetchingMore, setFetchingMore] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const cardElsRef = useRef<Map<string, HTMLDivElement>>(new Map());
  const abortRef = useRef<AbortController | null>(null);
  const restoredPositionRef = useRef(false);
  const initialInFlightRef = useRef(false);
  const prefetchInFlightRef = useRef(false);
  const lastPrefetchLenRef = useRef<number>(-1);

  const trackingEnabled = preferences?.personalization_enabled ?? true;
  const tracker = useBehaviourTracker(trackingEnabled);

  const activeLang = preferences?.language || "en";
  const t = getUIText(activeLang);
  const lastLoadedLangRef = useRef<string | null>(null);

  const loadInitial = useCallback(
    async (forceRefresh = false) => {
      if (!sessionReady || initialInFlightRef.current) return;
      if (!forceRefresh && useAppStore.getState().discoverCards.length > 0) {
        const existingLang = useAppStore.getState().discoverCards[0]?.language;
        if (!existingLang || existingLang === activeLang) return;
      }

      initialInFlightRef.current = true;
      lastLoadedLangRef.current = activeLang;
      setInitialLoading(true);
      setErrorMsg(null);
      const controller = new AbortController();
      abortRef.current = controller;

      try {
        const res = await fetchFeed({
          limit: 5,
          signal: controller.signal,
        });
        if (res.items.length > 0) {
          setCards(res.items);
          setActiveIndex(0);
          restoredPositionRef.current = false;
          await cacheDiscoverCards(res.items);
        }
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") return;
        // Fallback to cached cards ONLY if the live network fetch failed
        const cached = await readCachedDiscoverCards(8);
        const matchingLang = cached.filter((c) => c.language === activeLang);
        if (matchingLang.length > 0) {
          setCards(matchingLang);
        } else if (useAppStore.getState().discoverCards.length === 0) {
          setErrorMsg(
            err instanceof ApiError
              ? err.message
              : t.discover.feedUnavailable
          );
        }
      } finally {
        initialInFlightRef.current = false;
        setInitialLoading(false);
      }
    },
    [activeLang, sessionReady, setActiveIndex, setCards, t.discover.feedUnavailable]
  );

  useEffect(() => {
    const langChanged =
      lastLoadedLangRef.current !== null && lastLoadedLangRef.current !== activeLang;
    void loadInitial(langChanged);
    return () => {
      abortRef.current?.abort();
    };
  }, [activeLang, loadInitial]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container || restoredPositionRef.current || cards.length === 0) return;
    const clampedIdx = Math.min(activeIndex, cards.length - 1);
    if (clampedIdx > 0) {
      container.scrollTo({
        top: clampedIdx * container.clientHeight,
        behavior: "instant" as ScrollBehavior,
      });
    }
    restoredPositionRef.current = true;
  }, [activeIndex, cards.length]);

  const prefetchMore = useCallback(async () => {
    if (prefetchInFlightRef.current || fetchingMore || !sessionReady) return;
    const currentCards = useAppStore.getState().discoverCards;
    if (currentCards.length === 0) return;

    prefetchInFlightRef.current = true;
    lastPrefetchLenRef.current = currentCards.length;
    setFetchingMore(true);
    setErrorMsg(null);
    try {
      const res = await generateMoreFeed({
        count: 5,
        excludeIds: currentCards.map((c) => c.content_id),
        avoidHeadings: currentCards.slice(-20).map((c) => c.concept),
      });
      if (res.items.length > 0) {
        appendCards(res.items);
        await cacheDiscoverCards(res.items);
      }
    } catch (err) {
      setErrorMsg(
        err instanceof ApiError
          ? err.message
          : t.discover.feedUnavailable
      );
    } finally {
      prefetchInFlightRef.current = false;
      setFetchingMore(false);
    }
  }, [appendCards, fetchingMore, sessionReady, t.discover.feedUnavailable]);

  useEffect(() => {
    if (
      cards.length > 0 &&
      activeIndex >= cards.length - 1 &&
      lastPrefetchLenRef.current !== cards.length &&
      !fetchingMore &&
      !errorMsg
    ) {
      void prefetchMore();
    }
  }, [activeIndex, cards.length, errorMsg, fetchingMore, prefetchMore]);

  useEffect(() => {
    const initialCard = cards[activeIndex];
    if (initialCard) {
      tracker.setActiveCard(initialCard);
    }
  }, [activeIndex, cards, tracker]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container || cards.length === 0) return;

    const observer = new IntersectionObserver(
      (entries) => {
        let bestEntry: IntersectionObserverEntry | null = null;
        for (const entry of entries) {
          if (entry.isIntersecting && entry.intersectionRatio >= 0.35) {
            if (!bestEntry || entry.intersectionRatio > bestEntry.intersectionRatio) {
              bestEntry = entry;
            }
          }
        }
        if (!bestEntry) return;
        const idxAttr = bestEntry.target.getAttribute("data-card-index");
        if (idxAttr === null) return;
        const idx = Number(idxAttr);
        setActiveIndex(idx);
        const activeCard = cards[idx];
        if (activeCard) {
          tracker.setActiveCard(activeCard);
        }
      },
      { root: container, threshold: [0.25, 0.4, 0.65] }
    );

    cards.forEach((c) => {
      const el = cardElsRef.current.get(c.content_id);
      if (el) observer.observe(el);
    });

    return () => observer.disconnect();
  }, [cards, setActiveIndex, tracker]);

  const activeCard = cards[activeIndex];

  const scrollCardBy = (direction: -1 | 1) => {
    const container = containerRef.current;
    if (!container) return;
    container.scrollBy({
      top: direction * container.clientHeight,
      behavior: "smooth",
    });
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === "PageDown") {
      e.preventDefault();
      scrollCardBy(1);
    } else if (e.key === "PageUp") {
      e.preventDefault();
      scrollCardBy(-1);
    }
  };

  if (initialLoading && cards.length === 0) {
    return (
      <div className="flex h-full w-full items-center justify-center bg-[#FAF8F3] px-5">
        <SurfaceCard className="w-full max-w-lg p-7 space-y-5">
          <div className="flex items-center gap-2.5 text-xs font-medium text-[#6D59A2]">
            <Loader2 className="h-4 w-4 animate-spin" />
            <span>{t.discover.curatingFive}</span>
          </div>
          <h2 className="font-editorial text-2xl font-semibold tracking-tight text-[#292735]">
            {t.discover.preparingTitle}
          </h2>
          <p className="text-sm leading-relaxed text-[#625F6E]">
            {t.discover.preparingSubtitle}
          </p>
          <div className="space-y-2.5 animate-pulse pt-1">
            <div className="h-3.5 w-5/6 rounded-md bg-[#E9E1F8]" />
            <div className="h-3.5 w-full rounded-md bg-[#F7E9B5]/80" />
            <div className="h-3.5 w-2/3 rounded-md bg-[#D9EDE2]" />
          </div>
        </SurfaceCard>
      </div>
    );
  }

  if (errorMsg && cards.length === 0) {
    return (
      <div className="flex h-full w-full items-center justify-center bg-[#FAF8F3] px-5">
        <SurfaceCard className="max-w-md p-7 space-y-4">
          <div className="text-xs font-medium text-[#9F3A2B]">{t.discover.feedUnavailable}</div>
          <p className="text-base leading-relaxed text-[#292735]">{errorMsg}</p>
          <Button type="button" onClick={() => void loadInitial()}>
            <RefreshCw className="h-4 w-4" />
            <span>{t.discover.retry}</span>
          </Button>
        </SurfaceCard>
      </div>
    );
  }

  if (!initialLoading && cards.length === 0) {
    return (
      <div className="flex h-full w-full items-center justify-center bg-[#FAF8F3] px-5">
        <SurfaceCard className="max-w-md p-7 space-y-4">
          <div className="text-xs font-medium text-[#6D59A2]">{t.discover.nothingQueued}</div>
          <h2 className="font-editorial text-2xl font-semibold text-[#292735]">
            {t.discover.readyTitle}
          </h2>
          <p className="text-sm leading-relaxed text-[#625F6E]">
            {t.discover.readySubtitle}
          </p>
          <Button type="button" onClick={() => void loadInitial()}>
            <RefreshCw className="h-4 w-4" />
            <span>{t.discover.loadDiscover}</span>
          </Button>
        </SurfaceCard>
      </div>
    );
  }

  const activeTheme = resolveSlidePastelTheme(activeIndex, activeCard?.subject);
  const progressPercent =
    cards.length > 1 ? ((activeIndex + 1) / cards.length) * 100 : 100;

  return (
    <div
      className="relative h-full w-full overflow-hidden transition-colors duration-300"
      style={{ backgroundColor: activeTheme.pageBg }}
    >
      {/* Subtle top reading stream progress bar (no numeric counters) */}
      <div className="pointer-events-none absolute inset-x-0 top-0 z-20 px-4 pt-2 sm:px-8">
        <div className="mx-auto max-w-4xl">
          <ProgressBar
            value={progressPercent}
            max={100}
            accentColor={activeTheme.accent}
            trackColor="rgba(41, 39, 53, 0.1)"
            label="Discover feed scroll progress"
            className="h-1"
          />
        </div>
      </div>

      {/* Subtle desktop vertical navigation buttons */}
      <div className="pointer-events-none fixed bottom-20 right-5 z-20 hidden md:flex flex-col gap-2">
        <button
          type="button"
          onClick={() => scrollCardBy(-1)}
          disabled={activeIndex <= 0}
          aria-label={t.discover.previousConcept}
          className="pointer-events-auto flex h-10 w-10 items-center justify-center rounded-control border border-[#292735]/12 bg-[#FFFDF9]/95 text-[#292735] shadow-soft backdrop-blur-sm transition-all hover:bg-[#E9E1F8] disabled:opacity-35 disabled:pointer-events-none"
        >
          <ArrowUp className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={() => scrollCardBy(1)}
          aria-label={t.discover.nextConcept}
          className="pointer-events-auto flex h-10 w-10 items-center justify-center rounded-control border border-[#292735]/12 bg-[#FFFDF9]/95 text-[#292735] shadow-soft backdrop-blur-sm transition-all hover:bg-[#E9E1F8]"
        >
          <ArrowDown className="h-4 w-4" />
        </button>
      </div>

      <div
        ref={containerRef}
        tabIndex={0}
        onKeyDown={handleKeyDown}
        aria-label="Discover personalized knowledge feed"
        className="h-full w-full snap-y snap-mandatory overflow-y-auto overflow-x-hidden overscroll-y-contain scroll-smooth no-scrollbar focus:outline-none"
      >
        {cards.map((card, idx) => {
          const cardTheme = resolveSlidePastelTheme(idx, card.subject);
          const shouldMountRich = Math.abs(idx - activeIndex) <= 2;

          return (
            <section
              key={card.content_id}
              data-card-index={idx}
              data-content-id={card.content_id}
              ref={(el) => {
                if (el) {
                  cardElsRef.current.set(card.content_id, el as HTMLDivElement);
                } else {
                  cardElsRef.current.delete(card.content_id);
                }
              }}
              onScroll={(e) => {
                const target = e.currentTarget;
                const scrollable = target.scrollHeight - target.clientHeight;
                const ratio = scrollable > 20 ? target.scrollTop / scrollable : 1;
                tracker.reportScrollDepth(card.content_id, ratio);
              }}
              className="h-full w-full shrink-0 snap-start snap-always overflow-y-auto overflow-x-hidden no-scrollbar"
              style={{ backgroundColor: cardTheme.pageBg }}
            >
              {shouldMountRich ? (
                <div className="flex min-h-full w-full flex-col justify-center">
                  <DynamicSlideRenderer
                    design={card.design}
                    blocks={card.blocks}
                    subjectLabel={translateSubject(card.subject, activeLang)}
                    difficulty={translateDifficulty(card.difficulty, activeLang)}
                    colorIndex={idx}
                    fullHeight={false}
                    metaRight={
                      <span
                        className="font-mono tabular-nums text-xs"
                        style={{ color: cardTheme.muted }}
                      >
                        {t.discover.minRead(Math.max(1, Math.round(card.estimated_read_seconds / 60)))}
                      </span>
                    }
                    footer={
                      card.related_concepts.filter(
                        (rel) => rel.toLowerCase() !== card.subject.toLowerCase()
                      ).length > 0 ? (
                        <div
                          className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs"
                          style={{ color: cardTheme.muted }}
                        >
                          <span className="font-semibold text-[#232030]">{t.discover.connectedIdeas}</span>
                          {card.related_concepts
                            .filter((rel) => rel.toLowerCase() !== card.subject.toLowerCase())
                            .slice(0, 4)
                            .map((rel, rIdx, arr) => (
                              <React.Fragment key={rel}>
                                <Link
                                  href={`/knowledge?topic=${encodeURIComponent(rel)}`}
                                  className="font-semibold hover:text-[#232030] underline underline-offset-4"
                                  style={{
                                    color: cardTheme.accentText,
                                    textDecorationColor: cardTheme.accent,
                                  }}
                                >
                                  {rel}
                                </Link>
                                {rIdx < arr.length - 1 ? (
                                  <span aria-hidden="true" style={{ color: cardTheme.muted }}>
                                    ·
                                  </span>
                                ) : null}
                              </React.Fragment>
                            ))}
                        </div>
                      ) : undefined
                    }
                  />
                </div>
              ) : (
                <div className="mx-auto max-w-4xl px-6 py-12">
                  <h2 className="font-editorial text-2xl font-semibold text-[#292735]">
                    {card.concept}
                  </h2>
                </div>
              )}

              {idx === cards.length - 1 && (fetchingMore || errorMsg) ? (
                <div className="mx-auto max-w-4xl px-5 pb-6 sm:px-8 text-[#625F6E]">
                  {fetchingMore ? (
                    <div className="inline-flex items-center gap-2 text-xs font-medium text-[#6D59A2]">
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      <span>{t.discover.loadingMore}</span>
                    </div>
                  ) : errorMsg ? (
                    <div className="flex items-center justify-between gap-4 rounded-control border border-[#292735]/12 bg-[#FFFDF9] px-4 py-3">
                      <span className="text-xs text-[#9F3A2B]">{errorMsg}</span>
                      <Button
                        type="button"
                        size="sm"
                        variant="secondary"
                        onClick={() => {
                          setErrorMsg(null);
                          void prefetchMore();
                        }}
                      >
                        <RefreshCw className="h-3.5 w-3.5" />
                        <span>{t.discover.retry}</span>
                      </Button>
                    </div>
                  ) : null}
                </div>
              ) : null}
            </section>
          );
        })}

        {fetchingMore ? (
          <section className="flex h-full w-full shrink-0 snap-start snap-always items-center justify-center bg-[#FAF8F3] px-5">
            <SurfaceCard className="w-full max-w-md p-7 space-y-4">
              <div className="flex items-center gap-2 text-xs font-medium text-[#6D59A2]">
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>{t.discover.curatingNextFive}</span>
              </div>
              <div className="space-y-2.5 animate-pulse">
                <div className="h-4 w-3/4 rounded-md bg-[#E9E1F8]" />
                <div className="h-3.5 w-full rounded-md bg-[#F7E9B5]/80" />
                <div className="h-3.5 w-5/6 rounded-md bg-[#D9EDE2]" />
              </div>
            </SurfaceCard>
          </section>
        ) : null}
      </div>
    </div>
  );
}

