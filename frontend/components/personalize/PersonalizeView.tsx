"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, Check, LogOut, Plus, RotateCcw, Trash2, UserCheck, X } from "lucide-react";
import {
  deleteAllUserData,
  fetchPersonalizationSummary,
  fetchPreferences,
  fetchQuizHistory,
  fetchRewards,
  initSession,
  loginAccount,
  logoutAccount,
  registerAccount,
  resetPersonalization,
  updatePreferences,
} from "@/lib/api";
import { CHARACTER_BY_ID } from "@/lib/characters";
import { resolveSubjectPastel } from "@/lib/design-tokens";
import {
  APP_LANGUAGE_OPTIONS,
  getUIText,
  translateDifficulty,
  translateLength,
  translateSubject,
} from "@/lib/i18n";
import { clearAllLocalCaches } from "@/lib/indexeddb";
import type {
  PersonalizationSummary,
  QuizHistorySummary,
  UserPreferences,
} from "@/schemas/content";
import { useAppStore } from "@/stores/useAppStore";
import { Button, ProgressBar, SurfaceCard } from "@/components/ui/DesignPrimitives";
import { CompanionMascot } from "@/components/characters/CompanionMascot";
import { CoinGlyph } from "@/components/rewards/CoinIndicator";

const SUBJECT_PRESETS = [
  "Artificial Intelligence",
  "Computer Science",
  "Mathematics",
  "Economics",
  "Psychology",
  "History",
  "Physics",
  "Biology",
  "Philosophy",
  "Business",
];

export function PersonalizeView() {
  const sessionReady = useAppStore((s) => s.sessionReady);
  const isAuthenticated = useAppStore((s) => s.isAuthenticated);
  const userEmail = useAppStore((s) => s.userEmail);
  const displayName = useAppStore((s) => s.displayName);
  const storePrefs = useAppStore((s) => s.preferences);
  const setStorePrefs = useAppStore((s) => s.setPreferences);
  const setDiscoverCards = useAppStore((s) => s.setDiscoverCards);
  const resetClientState = useAppStore((s) => s.resetClientState);
  const setSession = useAppStore((s) => s.setSession);
  const switchAccountSession = useAppStore((s) => s.switchAccountSession);
  const rewards = useAppStore((s) => s.rewards);
  const setRewards = useAppStore((s) => s.setRewards);

  const [prefs, setPrefs] = useState<UserPreferences | null>(storePrefs);
  const [summary, setSummary] = useState<PersonalizationSummary | null>(null);
  const [quizHistory, setQuizHistory] = useState<QuizHistorySummary | null>(null);
  const [customInterest, setCustomInterest] = useState("");
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const [authMode, setAuthMode] = useState<"login" | "register">("login");
  const [authEmail, setAuthEmail] = useState("");
  const [authPassword, setAuthPassword] = useState("");
  const [authDisplayName, setAuthDisplayName] = useState("");

  const activeLang = prefs?.language || storePrefs?.language || "en";
  const t = getUIText(activeLang);

  const loadData = useCallback(async () => {
    if (!sessionReady) return;
    try {
      const [p, s, q, r] = await Promise.all([
        fetchPreferences(),
        fetchPersonalizationSummary(),
        fetchQuizHistory().catch(() => null),
        fetchRewards().catch(() => null),
      ]);
      setPrefs(p);
      setStorePrefs(p);
      setSummary(s);
      if (q) setQuizHistory(q);
      if (r) setRewards(r);
    } catch {
      // Retain existing store state
    }
  }, [sessionReady, setStorePrefs, setRewards]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  useEffect(() => {
    if (!sessionReady) return;
    const onFocus = () => {
      void loadData();
    };
    const onVisibility = () => {
      if (!document.hidden) {
        void loadData();
      }
    };
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [loadData, sessionReady]);

  const setDiscoverActiveIndex = useAppStore((s) => s.setDiscoverActiveIndex);

  const applyPatch = async (patch: Record<string, unknown>, message?: string) => {
    setBusy(true);
    setStatusMessage(null);
    const languageChanged =
      typeof patch.language === "string" && patch.language !== prefs?.language;
    const interestChanged =
      "add_interest" in patch ||
      "remove_interest" in patch ||
      "explicit_interests" in patch;

    try {
      const updated = await updatePreferences(patch);
      setPrefs(updated);
      setStorePrefs(updated);

      if (languageChanged) {
        await clearAllLocalCaches();
        setDiscoverCards([]);
        setDiscoverActiveIndex(0);
      }

      if (interestChanged) {
        setDiscoverCards([]);
        setDiscoverActiveIndex(0);
        const refreshed = await fetchPersonalizationSummary().catch(() => null);
        if (refreshed) setSummary(refreshed);
      }

      if (message) setStatusMessage(message);
    } catch (err) {
      setStatusMessage(err instanceof Error ? err.message : "Could not update preferences.");
    } finally {
      setBusy(false);
    }
  };

  const handleAddInterest = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = customInterest.trim();
    if (clean.length < 2) return;
    setCustomInterest("");
    await applyPatch({ add_interest: clean }, t.personalize.addedMsg(clean));
  };

  const handleRemoveInterest = async (interest: string) => {
    await applyPatch({ remove_interest: interest }, t.personalize.removedMsg(interest));
  };

  const handleToggleTopic = async (subject: string) => {
    const exists = prefs?.explicit_interests.some(
      (item) => item.toLowerCase() === subject.toLowerCase()
    );
    const display = translateSubject(subject, activeLang);
    if (exists) {
      await applyPatch({ remove_interest: subject }, t.personalize.removedMsg(display));
    } else {
      await applyPatch({ add_interest: subject }, t.personalize.addedMsg(display));
    }
  };

  const handleSubjectWeight = async (
    subject: string,
    direction: "more" | "neutral" | "less"
  ) => {
    await applyPatch({ subject_feedback: [subject, direction] });
  };

  const handleResetLearned = async () => {
    setBusy(true);
    setStatusMessage(null);
    try {
      await resetPersonalization();
      const s = await fetchPersonalizationSummary();
      setSummary(s);
      setStatusMessage(t.personalize.resetDoneMsg);
    } catch {
      setStatusMessage("Failed to reset learned interests.");
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteAll = async () => {
    setBusy(true);
    setStatusMessage(null);
    try {
      await deleteAllUserData();
      await clearAllLocalCaches();
      resetClientState();
      const fresh = await initSession();
      setSession(fresh.user_id, fresh.preferences, {
        isAuthenticated: fresh.is_authenticated,
        email: fresh.email,
        displayName: fresh.display_name,
        rewards: fresh.rewards,
      });
      setPrefs(fresh.preferences);
      setSummary(null);
      setQuizHistory(null);
      setDiscoverCards([]);
      setStatusMessage(t.personalize.deleteDoneMsg);
    } catch {
      setStatusMessage("Could not delete stored user data.");
    } finally {
      setBusy(false);
    }
  };

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setStatusMessage(null);
    try {
      const res =
        authMode === "register"
          ? await registerAccount({
              email: authEmail,
              password: authPassword,
              display_name: authDisplayName,
            })
          : await loginAccount({
              email: authEmail,
              password: authPassword,
            });
      await clearAllLocalCaches();
      switchAccountSession(res.user_id, res.preferences, {
        isAuthenticated: res.is_authenticated,
        email: res.email,
        displayName: res.display_name,
        rewards: res.rewards,
      });
      setPrefs(res.preferences);
      const [updatedSummary, updatedQuizHistory] = await Promise.all([
        fetchPersonalizationSummary(),
        fetchQuizHistory().catch(() => null),
      ]);
      setSummary(updatedSummary);
      setQuizHistory(updatedQuizHistory);
      setAuthPassword("");
      setStatusMessage(
        authMode === "register"
          ? "Account created. Your personal recommendation profile is now saved to your account."
          : `Signed in as ${res.display_name || res.email}. Your personal feed and learned profile are loaded.`
      );
    } catch (err) {
      setStatusMessage(err instanceof Error ? err.message : "Authentication failed.");
    } finally {
      setBusy(false);
    }
  };

  const handleLogout = async () => {
    setBusy(true);
    setStatusMessage(null);
    try {
      const res = await logoutAccount();
      await clearAllLocalCaches();
      switchAccountSession(res.user_id, res.preferences, {
        isAuthenticated: false,
        email: null,
        displayName: null,
        rewards: res.rewards,
      });
      setPrefs(res.preferences);
      setSummary(null);
      setQuizHistory(null);
      setStatusMessage("Signed out. Switched to a fresh anonymous session.");
    } catch {
      setStatusMessage("Could not sign out.");
    } finally {
      setBusy(false);
    }
  };

  if (!prefs) {
    return (
      <div className="flex h-full items-center justify-center bg-[#FAF8F3]">
        <p className="text-sm font-medium text-[#625F6E]">{t.loading.loadingPreferences}</p>
      </div>
    );
  }

  return (
    <div className="scroll-centered h-full w-full overflow-y-auto bg-[#FAF8F3] px-5 py-8 sm:px-8 sm:py-10">
      <div className="mx-auto max-w-4xl space-y-7 pb-10">
        <header className="flex items-start justify-between gap-4 border-b border-[#292735]/10 pb-5 sm:items-center">
          <div className="min-w-0 flex-1 space-y-2">
            <div className="flex items-center gap-2 text-xs font-medium text-[#6D59A2]">
              <span className="h-2 w-2 rounded-sm bg-[#8875B9]" aria-hidden="true" />
              <span>{t.personalize.readingProfile}</span>
            </div>
            <h1 className="font-editorial text-3xl sm:text-[2.2rem] font-semibold tracking-tight text-[#292735]">
              {t.personalize.title}
            </h1>
            <p className="text-sm sm:text-base leading-relaxed text-[#625F6E]">
              {t.personalize.subtitle}
            </p>
          </div>
          <Link
            href="/characters"
            aria-label="View companion collection"
            className="shrink-0 rounded-2xl transition-transform duration-150 hover:scale-105 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#8875B9]"
          >
            <span className="sm:hidden">
              <CompanionMascot
                characterId={rewards?.selected_character_id || "curio"}
                expression="happy"
                size={68}
              />
            </span>
            <span className="hidden sm:inline-flex">
              <CompanionMascot
                characterId={rewards?.selected_character_id || "curio"}
                expression="happy"
                size={92}
              />
            </span>
          </Link>
        </header>

        {statusMessage ? (
          <div className="rounded-control border border-[#6C9B83] bg-[#D9EDE2]/65 px-4 py-3 text-sm font-medium text-[#292735]">
            {statusMessage}
          </div>
        ) : null}

        {/* Account & Profile Sync */}
        <SurfaceCard className="p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-1">
              <h2 className="font-editorial text-xl font-semibold text-[#292735]">
                {t.personalize.accountTitle}
              </h2>
              <p className="text-xs leading-relaxed text-[#625F6E]">
                {isAuthenticated
                  ? t.personalize.accountSignedInDesc
                  : t.personalize.accountSignedOutDesc}
              </p>
            </div>
            {isAuthenticated ? (
              <Button
                type="button"
                size="sm"
                variant="secondary"
                disabled={busy}
                onClick={() => void handleLogout()}
              >
                <LogOut className="h-3.5 w-3.5" />
                <span>{t.personalize.signOut}</span>
              </Button>
            ) : (
              <div className="flex items-center gap-3 text-xs font-medium">
                <Link href="/login" className="text-[#6D59A2] hover:text-[#292735]">
                  {t.personalize.fullLogin}
                </Link>
                <span aria-hidden="true" className="text-[#777481]">
                  ·
                </span>
                <Link href="/register" className="text-[#6D59A2] hover:text-[#292735]">
                  {t.personalize.registrationPage}
                </Link>
              </div>
            )}
          </div>

          {isAuthenticated ? (
            <div className="flex items-center gap-3 border-t border-[#292735]/10 pt-3.5 text-sm">
              <div className="flex h-9 w-9 items-center justify-center rounded-subtle bg-[#D9EDE2]">
                <UserCheck className="h-4 w-4 text-[#3E6B55]" />
              </div>
              <div>
                <div className="font-semibold text-[#292735]">{displayName}</div>
                <div className="font-mono text-xs text-[#625F6E]">{userEmail}</div>
              </div>
            </div>
          ) : (
            <div className="space-y-4 border-t border-[#292735]/10 pt-4">
              <div className="inline-flex rounded-control bg-[#FAF8F3] p-1 border border-[#292735]/10">
                <button
                  type="button"
                  onClick={() => setAuthMode("login")}
                  className={`rounded-subtle px-3.5 py-1.5 text-xs font-medium transition-colors ${
                    authMode === "login"
                      ? "bg-[#FFFDF9] text-[#292735] shadow-soft"
                      : "text-[#625F6E] hover:text-[#292735]"
                  }`}
                >
                  {t.personalize.signIn}
                </button>
                <button
                  type="button"
                  onClick={() => setAuthMode("register")}
                  className={`rounded-subtle px-3.5 py-1.5 text-xs font-medium transition-colors ${
                    authMode === "register"
                      ? "bg-[#FFFDF9] text-[#292735] shadow-soft"
                      : "text-[#625F6E] hover:text-[#292735]"
                  }`}
                >
                  {t.personalize.createAccount}
                </button>
              </div>

              <form onSubmit={handleAuthSubmit} className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {authMode === "register" ? (
                  <input
                    type="text"
                    required
                    minLength={2}
                    value={authDisplayName}
                    onChange={(e) => setAuthDisplayName(e.target.value)}
                    placeholder={t.personalize.yourName}
                    aria-label={t.personalize.yourName}
                    className="rounded-control border border-[#292735]/15 bg-[#FAF8F3] px-3.5 py-2.5 text-sm text-[#292735] placeholder:text-[#777481] focus:border-[#8875B9] focus:bg-[#FFFDF9] focus:outline-none sm:col-span-2"
                  />
                ) : null}
                <input
                  type="email"
                  required
                  value={authEmail}
                  onChange={(e) => setAuthEmail(e.target.value)}
                  placeholder={t.personalize.emailAddress}
                  aria-label="Account email"
                  className="rounded-control border border-[#292735]/15 bg-[#FAF8F3] px-3.5 py-2.5 text-sm text-[#292735] placeholder:text-[#777481] focus:border-[#8875B9] focus:bg-[#FFFDF9] focus:outline-none"
                />
                <input
                  type="password"
                  required
                  minLength={authMode === "register" ? 8 : 1}
                  value={authPassword}
                  onChange={(e) => setAuthPassword(e.target.value)}
                  placeholder={
                    authMode === "register" ? t.personalize.passwordHint : t.personalize.password
                  }
                  aria-label="Account password"
                  className="rounded-control border border-[#292735]/15 bg-[#FAF8F3] px-3.5 py-2.5 text-sm text-[#292735] placeholder:text-[#777481] focus:border-[#8875B9] focus:bg-[#FFFDF9] focus:outline-none"
                />
                <div className="sm:col-span-2">
                  <Button type="submit" disabled={busy}>
                    {busy
                      ? t.personalize.pleaseWait
                      : authMode === "register"
                      ? t.personalize.saveAndRegister
                      : t.personalize.signIn}
                  </Button>
                </div>
              </form>
            </div>
          )}
        </SurfaceCard>

        {/* Explicit Interests */}
        <SurfaceCard className="p-5 sm:p-6 space-y-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-1">
              <h2 className="font-editorial text-xl font-semibold text-[#292735]">
                {t.personalize.explicitTitle}
              </h2>
              <p className="text-xs text-[#625F6E]">
                {t.personalize.explicitSubtitle}
              </p>
            </div>
            {prefs.explicit_interests.length > 0 ? (
              <Link
                href="/discover"
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#6D59A2] hover:text-[#292735] whitespace-nowrap"
              >
                <span>{t.personalize.openDiscoverFeed}</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            ) : null}
          </div>

          {/* Clickable core topic choices */}
          <div className="space-y-2">
            <div className="text-xs font-semibold text-[#625F6E]">{t.personalize.chooseTopics}</div>
            <div className="flex flex-wrap gap-2">
              {SUBJECT_PRESETS.map((subject) => {
                const selected = prefs.explicit_interests.some(
                  (item) => item.toLowerCase() === subject.toLowerCase()
                );
                const pastel = resolveSubjectPastel(subject);
                return (
                  <button
                    key={subject}
                    type="button"
                    disabled={busy}
                    aria-pressed={selected}
                    onClick={() => void handleToggleTopic(subject)}
                    style={
                      selected
                        ? { backgroundColor: pastel.bg, borderColor: pastel.accent }
                        : undefined
                    }
                    className={`inline-flex items-center gap-2 rounded-control border px-3.5 py-2 text-xs font-medium transition-all duration-150 ${
                      selected
                        ? "text-[#292735] shadow-soft"
                        : "border-[#292735]/12 bg-[#FAF8F3] text-[#292735] hover:border-[#292735]/30 hover:bg-[#FFFDF9]"
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      className="h-2 w-2 rounded-[3px] shrink-0"
                      style={{ backgroundColor: pastel.accent }}
                    />
                    <span>{translateSubject(subject, activeLang)}</span>
                    {selected ? <Check className="h-3.5 w-3.5 text-[#292735]" /> : null}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Active selected tags (including custom added topics) */}
          <div className="space-y-2 border-t border-[#292735]/10 pt-4">
            <div className="text-xs font-semibold text-[#625F6E]">
              {t.personalize.selectedInterests(prefs.explicit_interests.length)}
            </div>
            <div className="flex flex-wrap gap-2">
              {prefs.explicit_interests.length === 0 ? (
                <span className="text-sm text-[#625F6E]">
                  {t.personalize.emptyInterestsHint}
                </span>
              ) : (
                prefs.explicit_interests.map((item) => {
                  const pastel = resolveSubjectPastel(item);
                  const display = translateSubject(item, activeLang);
                  return (
                    <span
                      key={item}
                      style={{ backgroundColor: pastel.bg }}
                      className="inline-flex items-center gap-2 rounded-control border border-[#292735]/10 px-3.5 py-1.5 text-xs font-medium text-[#292735]"
                    >
                      <span>{display}</span>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleRemoveInterest(item)}
                        aria-label={`Remove ${item}`}
                        className="rounded-md p-0.5 text-[#292735]/70 hover:bg-[#292735]/10 hover:text-[#292735]"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </span>
                  );
                })
              )}
            </div>
          </div>

          <form onSubmit={handleAddInterest} className="flex w-full min-w-0 items-center gap-2">
            <input
              type="text"
              value={customInterest}
              onChange={(e) => setCustomInterest(e.target.value)}
              placeholder={t.personalize.customPlaceholder}
              aria-label="Custom interest"
              className="min-w-0 flex-1 w-full rounded-control border border-[#292735]/15 bg-[#FAF8F3] px-3.5 py-2.5 text-sm text-[#292735] placeholder:text-[#777481] focus:border-[#8875B9] focus:bg-[#FFFDF9] focus:outline-none"
            />
            <Button
              type="submit"
              variant="secondary"
              disabled={busy || customInterest.trim().length < 2}
              className="px-3.5 sm:px-5"
            >
              <Plus className="h-4 w-4" />
              <span>{t.personalize.add}</span>
            </Button>
          </form>
        </SurfaceCard>

        {/* Subject Frequency */}
        <SurfaceCard className="p-5 sm:p-6 space-y-4">
          <div className="space-y-1">
            <h2 className="font-editorial text-xl font-semibold text-[#292735]">
              {t.personalize.frequencyTitle}
            </h2>
            <p className="text-xs text-[#625F6E]">
              {t.personalize.frequencySubtitle}
            </p>
          </div>
          <div className="divide-y divide-[#292735]/10 border-y border-[#292735]/10">
            {SUBJECT_PRESETS.map((subject) => {
              const weight = prefs.subject_weights[subject] ?? 1.0;
              const mode = weight > 1.1 ? "more" : weight < 0.8 ? "less" : "neutral";
              const pastel = resolveSubjectPastel(subject);
              return (
                <div
                  key={subject}
                  className="flex flex-col items-start gap-2.5 py-3 text-sm"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      aria-hidden="true"
                      className="h-2.5 w-2.5 rounded-[3px] shrink-0"
                      style={{ backgroundColor: pastel.accent }}
                    />
                    <span className="font-medium text-[#292735]">
                      {translateSubject(subject, activeLang)}
                    </span>
                  </div>
                  <div className="inline-flex max-w-full rounded-control border border-[#292735]/10 bg-[#FAF8F3] p-0.5">
                    {(["less", "neutral", "more"] as const).map((opt) => (
                      <button
                        key={opt}
                        type="button"
                        disabled={busy}
                        onClick={() => void handleSubjectWeight(subject, opt)}
                        className={`rounded-subtle px-3 py-1.5 text-xs font-medium capitalize transition-colors whitespace-nowrap ${
                          mode === opt
                            ? "bg-[#292735] text-[#FFFDF9]"
                            : "text-[#625F6E] hover:text-[#292735]"
                        }`}
                      >
                        {t.personalize[opt]}
                      </button>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </SurfaceCard>

        {/* Explanation Style */}
        <SurfaceCard className="p-5 sm:p-6">
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-3">
            <div className="space-y-2.5">
              <label className="block text-xs font-semibold text-[#625F6E]">
                {t.personalize.complexity}
              </label>
              <div className="flex flex-col gap-1.5">
                {(["beginner", "intermediate", "advanced"] as const).map((level) => (
                  <button
                    key={level}
                    type="button"
                    disabled={busy}
                    onClick={() => void applyPatch({ complexity: level })}
                    className={`rounded-control border px-3.5 py-2.5 text-left text-sm font-medium capitalize transition-colors ${
                      prefs.complexity === level
                        ? "border-[#8875B9] bg-[#E9E1F8] text-[#292735]"
                        : "border-[#292735]/12 bg-[#FAF8F3] text-[#292735] hover:bg-[#FFFDF9]"
                    }`}
                  >
                    {translateDifficulty(level, activeLang)}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2.5">
              <label className="block text-xs font-semibold text-[#625F6E]">
                {t.personalize.explanationLength}
              </label>
              <div className="flex flex-col gap-1.5">
                {(["concise", "balanced", "deep"] as const).map((len) => (
                  <button
                    key={len}
                    type="button"
                    disabled={busy}
                    onClick={() => void applyPatch({ preferred_length: len })}
                    className={`rounded-control border px-3.5 py-2.5 text-left text-sm font-medium capitalize transition-colors ${
                      prefs.preferred_length === len
                        ? "border-[#6C9B83] bg-[#D9EDE2] text-[#292735]"
                        : "border-[#292735]/12 bg-[#FAF8F3] text-[#292735] hover:bg-[#FFFDF9]"
                    }`}
                  >
                    {translateLength(len, activeLang)}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2.5">
              <label
                htmlFor="language-select"
                className="block text-xs font-semibold text-[#625F6E]"
              >
                {t.personalize.language}
              </label>
              <select
                id="language-select"
                value={prefs.language}
                disabled={busy}
                onChange={(e) => {
                  const nextLang = e.target.value;
                  const nextText = getUIText(nextLang);
                  const langOpt = APP_LANGUAGE_OPTIONS.find((l) => l.code === nextLang);
                  const label = langOpt
                    ? langOpt.code === "en"
                      ? langOpt.label
                      : `${langOpt.nativeLabel} (${langOpt.label})`
                    : nextLang;
                  void applyPatch(
                    { language: nextLang },
                    nextText.personalize.langSwitchedMsg(label)
                  );
                }}
                className="w-full rounded-control border border-[#292735]/15 bg-[#FAF8F3] px-3.5 py-2.5 text-sm text-[#292735] focus:border-[#8875B9] focus:bg-[#FFFDF9] focus:outline-none"
              >
                {APP_LANGUAGE_OPTIONS.map((lang) => (
                  <option key={lang.code} value={lang.code}>
                    {lang.code === "en" ? lang.label : `${lang.nativeLabel} (${lang.label})`}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </SurfaceCard>

        {/* Automatically Learned Interests */}
        <SurfaceCard className="p-5 sm:p-6 space-y-4">
          <div className="flex flex-col items-start gap-1">
            <h2 className="font-editorial text-xl font-semibold text-[#292735]">
              {t.personalize.learnedTitle}
            </h2>
            <span className="font-mono tabular-nums text-xs text-[#625F6E]">
              {t.personalize.recordedEvents(summary?.interaction_count ?? 0)}
            </span>
          </div>

          {!summary || summary.learned_topics.length === 0 ? (
            <p className="text-sm leading-relaxed text-[#625F6E]">
              {t.personalize.noSignalsYet}
            </p>
          ) : (
            <div className="space-y-3">
              {summary.learned_topics.map((item) => {
                const pastel = resolveSubjectPastel(item.topic);
                const strengthPct = Math.max(8, Math.min(100, Math.round((item.score + 0.25) * 80)));
                const isNegative = item.score < 0;
                const displayTopic = translateSubject(item.topic, activeLang);
                return (
                  <div
                    key={item.topic}
                    className="rounded-[14px] border border-[#292735]/10 bg-[#FAF8F3] p-4 space-y-2"
                  >
                    <div className="flex flex-col items-start gap-1 text-sm">
                      <div className="flex flex-wrap items-center gap-2 min-w-0">
                        <span
                          aria-hidden="true"
                          className="h-2.5 w-2.5 rounded-[3px] shrink-0"
                          style={{ backgroundColor: pastel.accent }}
                        />
                        <span className="font-semibold text-[#292735]">{displayTopic}</span>
                        {item.is_explicit ? (
                          <span className="text-[11px] font-medium text-[#6D59A2]">
                            {t.personalize.explicitTag}
                          </span>
                        ) : null}
                      </div>
                      <span
                        className={`font-mono tabular-nums text-xs font-semibold ${
                          isNegative ? "text-[#9E5543]" : "text-[#4D7D65]"
                        }`}
                      >
                        {t.personalize.signalLabel}{" "}
                        {item.score >= 0 ? `+${item.score.toFixed(2)}` : item.score.toFixed(2)}
                      </span>
                    </div>
                    <ProgressBar
                      value={strengthPct}
                      max={100}
                      accentColor={pastel.accent}
                      label={`${displayTopic} signal strength`}
                    />
                    <div className="font-mono tabular-nums text-xs text-[#625F6E]">
                      {t.personalize.interactionsMeta(
                        item.interaction_count,
                        Math.round(item.total_active_seconds)
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </SurfaceCard>

        {/* Companions & Coins Collection Link */}
        <SurfaceCard className="p-5 sm:p-6">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-4 min-w-0">
              <CompanionMascot
                characterId={rewards?.selected_character_id || "curio"}
                expression="happy"
                size={68}
                animated={false}
              />
              <div className="min-w-0 space-y-1">
                <h2 className="font-editorial text-xl font-semibold text-[#292735]">
                  Companions &amp; Coins
                </h2>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#625F6E]">
                  <span className="inline-flex items-center gap-1 font-mono tabular-nums font-semibold text-[#5E460D]">
                    <CoinGlyph className="h-3.5 w-3.5" />
                    {rewards?.coin_balance ?? 0} coins
                  </span>
                  <span>
                    Active:{" "}
                    <strong className="text-[#292735]">
                      {CHARACTER_BY_ID[rewards?.selected_character_id || "curio"].name}
                    </strong>
                  </span>
                  <span className="font-mono tabular-nums">
                    {rewards?.unlocked_character_ids.length ?? 1}/6 unlocked
                  </span>
                </div>
              </div>
            </div>
            <Link
              href="/characters"
              className="inline-flex items-center justify-center gap-2 rounded-control border border-[#292735]/12 bg-[#FAF8F3] px-4 py-2 text-xs font-semibold text-[#292735] whitespace-nowrap shrink-0 transition-colors hover:bg-[#E9E1F8]/65"
            >
              <span>View collection</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </SurfaceCard>

        {/* Quick Quiz Recall History */}
        <SurfaceCard className="p-5 sm:p-6 space-y-4">
          <div className="flex flex-col items-start gap-1">
            <h2 className="font-editorial text-xl font-semibold text-[#292735]">
              {t.personalize.quizRecallTitle}
            </h2>
            <span className="font-mono tabular-nums text-xs text-[#625F6E]">
              {t.personalize.completedCount(quizHistory?.total_attempts ?? 0)}
              {quizHistory && quizHistory.total_attempts > 0
                ? t.personalize.avgAccuracy(quizHistory.average_accuracy)
                : ""}
            </span>
          </div>

          {!quizHistory || quizHistory.recent_attempts.length === 0 ? (
            <p className="text-sm leading-relaxed text-[#625F6E]">
              {t.personalize.noQuizYet}
            </p>
          ) : (
            <div className="space-y-2.5">
              {quizHistory.recent_attempts.slice(0, 6).map((attempt) => {
                const pastel = resolveSubjectPastel(attempt.subject);
                return (
                  <div
                    key={attempt.attempt_id}
                    className="flex flex-col items-start gap-1.5 rounded-[14px] border border-[#292735]/10 bg-[#FAF8F3] px-4 py-3 text-sm"
                  >
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <div className="flex items-center gap-2 text-xs text-[#625F6E]">
                        <span
                          aria-hidden="true"
                          className="h-2 w-2 rounded-[3px] shrink-0"
                          style={{ backgroundColor: pastel.accent }}
                        />
                        <span className="font-medium text-[#292735]">
                          {translateSubject(attempt.subject, activeLang)}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{t.personalize.completedLabel}</span>
                      </div>
                      <div className="truncate font-medium text-[#292735]">{attempt.topic}</div>
                    </div>
                    <div className="font-mono tabular-nums text-xs font-semibold text-[#4D7D65] shrink-0">
                      {attempt.score}/{attempt.total_questions} · {attempt.accuracy_percent}%
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </SurfaceCard>

        {/* Privacy & Data Controls */}
        <SurfaceCard className="p-5 sm:p-6 space-y-4">
          <h2 className="font-editorial text-xl font-semibold text-[#292735]">
            {t.personalize.privacyTitle}
          </h2>

          <label className="flex items-center justify-between gap-4 rounded-[14px] border border-[#292735]/10 bg-[#FAF8F3] p-4 cursor-pointer">
            <div className="space-y-0.5">
              <div className="text-sm font-semibold text-[#292735]">
                {t.personalize.behaviouralTitle}
              </div>
              <div className="text-xs leading-relaxed text-[#625F6E]">
                {t.personalize.behaviouralDesc}
              </div>
            </div>
            <input
              type="checkbox"
              checked={prefs.personalization_enabled}
              disabled={busy}
              onChange={(e) =>
                void applyPatch({ personalization_enabled: e.target.checked })
              }
              className="h-5 w-5 rounded accent-[#8875B9]"
            />
          </label>

          <div className="flex flex-wrap gap-3 pt-1">
            <Button
              type="button"
              variant="secondary"
              disabled={busy}
              onClick={() => void handleResetLearned()}
            >
              <RotateCcw className="h-4 w-4" />
              <span>{t.personalize.resetLearned}</span>
            </Button>

            <Button
              type="button"
              variant="danger"
              disabled={busy}
              onClick={() => void handleDeleteAll()}
            >
              <Trash2 className="h-4 w-4" />
              <span>{t.personalize.deleteAll}</span>
            </Button>
          </div>
        </SurfaceCard>
      </div>
    </div>
  );
}
