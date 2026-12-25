"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BookOpen,
  Compass,
  Home,
  Maximize2,
  Minimize2,
  SlidersHorizontal,
} from "lucide-react";
import { initSession, type SessionAccountResult } from "@/lib/api";
import { useAppStore } from "@/stores/useAppStore";
import { useFullscreen } from "@/hooks/useFullscreen";
import { getUIText, normalizeLang } from "@/lib/i18n";
import { CuriosityMark } from "@/components/ui/CuriosityBrand";
import { LoadingScreen } from "@/components/ui/LoadingScreen";
import { OnboardingGate } from "@/components/ui/OnboardingGate";
import { CoinIndicator } from "@/components/rewards/CoinIndicator";
import { CompanionMascot } from "@/components/characters/CompanionMascot";
import { UnlockCelebrationModal } from "@/components/characters/UnlockCelebrationModal";

let _sessionInitPromise: Promise<SessionAccountResult> | null = null;

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const sessionReady = useAppStore((s) => s.sessionReady);
  const preferences = useAppStore((s) => s.preferences);
  const isAuthenticated = useAppStore((s) => s.isAuthenticated);
  const displayName = useAppStore((s) => s.displayName);
  const setSession = useAppStore((s) => s.setSession);
  const rewards = useAppStore((s) => s.rewards);
  const pendingUnlocks = useAppStore((s) => s.pendingUnlocks);
  const dismissUnlock = useAppStore((s) => s.dismissUnlock);
  const activeCharacterId = rewards?.selected_character_id || "curio";
  const [sessionError, setSessionError] = useState<string | null>(null);
  const { isFullscreen, revealExit, flashExitControl, toggleFullscreen, exitFullscreen } =
    useFullscreen();

  const activeLang = normalizeLang(preferences?.language);
  const t = getUIText(activeLang);

  const navItems = [
    { href: "/", label: t.nav.home, icon: Home },
    { href: "/discover", label: t.nav.discover, icon: Compass },
    { href: "/knowledge", label: t.nav.knowledge, icon: BookOpen },
    { href: "/personalize", label: t.nav.personalize, icon: SlidersHorizontal },
  ] as const;

  useEffect(() => {
    if (typeof document !== "undefined") {
      document.documentElement.lang = activeLang;
    }
  }, [activeLang]);

  const startSession = useCallback(() => {
    setSessionError(null);
    if (!_sessionInitPromise) {
      _sessionInitPromise = initSession().finally(() => {
        _sessionInitPromise = null;
      });
    }
    return _sessionInitPromise
      .then((res) => {
        setSession(res.user_id, res.preferences, {
          isAuthenticated: res.is_authenticated,
          email: res.email,
          displayName: res.display_name,
          rewards: res.rewards,
        });
      })
      .catch((err) => {
        setSessionError(
          err instanceof Error ? err.message : "Could not connect to Curiosity server."
        );
      });
  }, [setSession]);

  useEffect(() => {
    if (!sessionReady) {
      void startSession();
    }
  }, [sessionReady, startSession]);

  useEffect(() => {
    if (typeof window === "undefined") return;

    if ("serviceWorker" in navigator) {
      navigator.serviceWorker
        .register("/sw.js")
        .then((reg) => reg.update().catch(() => undefined))
        .catch(() => {
          // Non-fatal
        });
    }

    const maybeRecoverChunkError = (reason: unknown) => {
      const msg =
        reason instanceof Error
          ? `${reason.name}: ${reason.message}`
          : typeof reason === "string"
          ? reason
          : "";
      if (!/ChunkLoadError|Loading chunk .* failed/i.test(msg)) return;
      try {
        const key = "curiosity_chunk_reload_ts";
        const last = Number(window.sessionStorage.getItem(key) || "0");
        const now = Date.now();
        if (now - last > 15000) {
          window.sessionStorage.setItem(key, String(now));
          window.location.reload();
        }
      } catch {
        window.location.reload();
      }
    };

    const onError = (event: ErrorEvent) => {
      maybeRecoverChunkError(event.error || event.message);
    };
    const onRejection = (event: PromiseRejectionEvent) => {
      maybeRecoverChunkError(event.reason);
    };

    window.addEventListener("error", onError);
    window.addEventListener("unhandledrejection", onRejection);
    return () => {
      window.removeEventListener("error", onError);
      window.removeEventListener("unhandledrejection", onRejection);
    };
  }, []);

  // Discover opens straight to a suggested/personalized feed even before signing in or choosing topics.
  const isPublicRoute =
    pathname === "/" ||
    pathname.startsWith("/discover") ||
    pathname.startsWith("/login") ||
    pathname.startsWith("/register") ||
    pathname.startsWith("/personalize") ||
    pathname.startsWith("/knowledge") ||
    pathname.startsWith("/characters");

  const showOnboarding =
    !isPublicRoute &&
    sessionReady &&
    preferences !== null &&
    !preferences.onboarding_completed &&
    preferences.explicit_interests.length === 0;

  const isActivePath = (href: string) => {
    if (href === "/") return pathname === "/";
    return pathname === href || pathname.startsWith(`${href}/`);
  };

  return (
    <div
      className={`flex h-[100dvh] w-full flex-col overflow-hidden bg-[#FAF8F3] text-[#292735] ${
        isFullscreen ? "fixed inset-0 z-50" : ""
      }`}
      onClick={() => {
        if (isFullscreen) {
          flashExitControl();
        }
      }}
    >
      {!isFullscreen && (
        <header className="flex h-14 shrink-0 items-center justify-between gap-4 border-b border-[#292735]/10 bg-[#FFFDF9]/90 px-4 sm:px-6 lg:px-8 backdrop-blur-md md:grid md:grid-cols-[1fr_auto_1fr]">
          <Link
            href="/"
            className="flex items-center gap-2.5 text-[#292735] whitespace-nowrap shrink-0 justify-self-start focus:outline-none"
          >
            <CuriosityMark size={26} />
            <span className="font-playful text-xl font-semibold tracking-tight">
              Curiosity
            </span>
          </Link>

          <nav
            aria-label="Primary navigation"
            className="hidden md:flex items-center gap-7 justify-self-center"
          >
            {navItems.map(({ href, label }) => {
              const active = isActivePath(href);
              return (
                <Link
                  key={href}
                  href={href}
                  aria-current={active ? "page" : undefined}
                  className={`relative py-1 text-sm font-medium whitespace-nowrap shrink-0 transition-colors duration-150 ${
                    active
                      ? "text-[#292735]"
                      : "text-[#777481] hover:text-[#292735]"
                  }`}
                >
                  <span>{label}</span>
                  {active ? (
                    <span
                      aria-hidden="true"
                      className="absolute inset-x-0 -bottom-[17px] h-[2.5px] rounded-full bg-[#8875B9]"
                    />
                  ) : null}
                </Link>
              );
            })}
          </nav>

          <div className="flex items-center gap-2 shrink-0 justify-self-end">
            <CoinIndicator />

            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                toggleFullscreen();
              }}
              aria-label={t.nav.fullscreen}
              title={t.nav.fullscreen}
              className="flex h-9 w-9 items-center justify-center rounded-subtle text-[#625F6E] transition-colors hover:bg-[#E9E1F8]/60 hover:text-[#292735]"
            >
              <Maximize2 className="h-[17px] w-[17px]" strokeWidth={1.85} />
            </button>

            {isAuthenticated ? (
              <Link
                href="/personalize"
                className="inline-flex items-center gap-1.5 rounded-control border border-[#292735]/10 bg-[#E9E1F8]/70 py-1 pl-1.5 pr-3 text-xs font-medium text-[#292735] whitespace-nowrap shrink-0 transition-colors hover:bg-[#E9E1F8]"
              >
                <span className="flex h-6 w-6 shrink-0 items-center justify-center overflow-hidden rounded-full bg-[#FFFDF9]/95 ring-1 ring-[#292735]/10">
                  <CompanionMascot
                    characterId={activeCharacterId}
                    expression="happy"
                    size={22}
                    animated={false}
                  />
                </span>
                <span className="max-w-[110px] truncate">{displayName || t.nav.account}</span>
              </Link>
            ) : (
              <Link
                href="/login"
                className="inline-flex items-center justify-center rounded-control bg-[#292735] px-4 py-2 text-xs font-medium text-[#FFFDF9] whitespace-nowrap shrink-0 transition-colors hover:bg-[#3A374B]"
              >
                {t.nav.signIn}
              </Link>
            )}
          </div>
        </header>
      )}

      {isFullscreen && revealExit && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            void exitFullscreen();
          }}
          aria-label={t.nav.exitFullscreen}
          className="fixed right-4 top-4 z-50 flex items-center gap-1.5 rounded-control border border-[#292735]/15 bg-[#292735]/92 px-3.5 py-2 text-xs font-medium text-[#FFFDF9] shadow-editorial transition-opacity whitespace-nowrap"
        >
          <Minimize2 className="h-3.5 w-3.5" />
          <span>{t.nav.exitFullscreen}</span>
        </button>
      )}

      <main className="relative flex-1 min-h-0 w-full overflow-hidden">
        {!sessionReady && !isPublicRoute ? (
          <LoadingScreen
            label="Curiosity"
            title={t.loading.openingSpace}
            subtitle={t.loading.restoringSession}
            error={sessionError}
            onRetry={() => void startSession()}
          />
        ) : showOnboarding ? (
          <OnboardingGate />
        ) : (
          children
        )}
      </main>

      {!isFullscreen && (
        <nav
          aria-label="Bottom navigation"
          className="shrink-0 border-t border-[#292735]/10 bg-[#FFFDF9]/95 backdrop-blur-md pb-[env(safe-area-inset-bottom)]"
        >
          <div className="mx-auto grid h-14 max-w-2xl grid-cols-4">
            {navItems.map(({ href, label, icon: Icon }) => {
              const active = isActivePath(href);
              return (
                <Link
                  key={href}
                  href={href}
                  aria-current={active ? "page" : undefined}
                  className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium whitespace-nowrap transition-colors ${
                    active ? "text-[#292735]" : "text-[#777481] hover:text-[#292735]"
                  }`}
                >
                  <span
                    className={`flex h-7 w-12 items-center justify-center rounded-subtle transition-colors ${
                      active ? "bg-[#E9E1F8]" : "bg-transparent hover:bg-[#FAF8F3]"
                    }`}
                  >
                    <Icon
                      className="h-[17px] w-[17px]"
                      strokeWidth={active ? 2.15 : 1.75}
                    />
                  </span>
                  <span>{label}</span>
                </Link>
              );
            })}
          </div>
        </nav>
      )}

      {pendingUnlocks.length > 0 && (
        <UnlockCelebrationModal
          characterId={pendingUnlocks[0]}
          onClose={dismissUnlock}
        />
      )}
    </div>
  );
}
