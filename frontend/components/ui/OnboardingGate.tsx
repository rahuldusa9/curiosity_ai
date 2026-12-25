"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, Check, Plus } from "lucide-react";
import { fetchSubjects, initSession, loginAccount } from "@/lib/api";
import { resolveSubjectPastel } from "@/lib/design-tokens";
import { clearAllLocalCaches } from "@/lib/indexeddb";
import { Button, SurfaceCard } from "@/components/ui/DesignPrimitives";
import { useAppStore } from "@/stores/useAppStore";

const FALLBACK_SUBJECT_OPTIONS = [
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

export function OnboardingGate() {
  const setSession = useAppStore((s) => s.setSession);
  const switchAccountSession = useAppStore((s) => s.switchAccountSession);
  const [subjects, setSubjects] = useState<string[]>(FALLBACK_SUBJECT_OPTIONS);
  const [selected, setSelected] = useState<string[]>([]);
  const [customInput, setCustomInput] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showSignIn, setShowSignIn] = useState(false);
  const [loginEmail, setLoginEmail] = useState("");
  const [loginPassword, setLoginPassword] = useState("");

  useEffect(() => {
    fetchSubjects()
      .then((list) => {
        if (list.length > 0) setSubjects(list);
      })
      .catch(() => {
        // Keep default options
      });
  }, []);

  const toggle = (subject: string) => {
    setSelected((prev) =>
      prev.includes(subject) ? prev.filter((x) => x !== subject) : [...prev, subject]
    );
  };

  const addCustom = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = customInput.trim();
    if (trimmed.length < 2) return;
    if (!subjects.includes(trimmed)) {
      setSubjects((prev) => [...prev, trimmed]);
    }
    if (!selected.includes(trimmed)) {
      setSelected((prev) => [...prev, trimmed]);
    }
    setCustomInput("");
  };

  const handleStart = async () => {
    if (selected.length === 0) {
      setError("Select at least one subject to start exploring.");
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const res = await initSession({ initial_interests: selected, language: "en" });
      setSession(res.user_id, res.preferences, {
        isAuthenticated: res.is_authenticated,
        email: res.email,
        displayName: res.display_name,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save your interests.");
      setSubmitting(false);
    }
  };

  const handleReturningLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const res = await loginAccount({ email: loginEmail, password: loginPassword });
      await clearAllLocalCaches();
      switchAccountSession(res.user_id, res.preferences, {
        isAuthenticated: res.is_authenticated,
        email: res.email,
        displayName: res.display_name,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Sign in failed.");
      setSubmitting(false);
    }
  };

  if (showSignIn) {
    return (
      <div className="h-full w-full overflow-y-auto bg-[#FAF8F3] px-5 py-10 sm:px-8 sm:py-16">
        <div className="mx-auto max-w-md">
          <SurfaceCard className="p-6 sm:p-8 space-y-6">
            <header className="space-y-2 border-b border-[#292735]/10 pb-5">
              <div className="text-xs font-medium text-[#6D59A2]">Returning reader</div>
              <h1 className="font-editorial text-3xl font-semibold tracking-tight text-[#292735]">
                Sign in to Curiosity
              </h1>
              <p className="text-sm leading-relaxed text-[#625F6E]">
                Restore your saved interests, learned recommendation profile, and topics.
              </p>
            </header>

            <form onSubmit={handleReturningLogin} className="space-y-4">
              <input
                type="email"
                required
                value={loginEmail}
                onChange={(e) => setLoginEmail(e.target.value)}
                placeholder="Email address"
                aria-label="Email address"
                className="w-full rounded-control border border-[#292735]/15 bg-[#FAF8F3] px-4 py-2.5 text-sm text-[#292735] placeholder:text-[#777481] focus:border-[#8875B9] focus:bg-[#FFFDF9] focus:outline-none"
              />
              <input
                type="password"
                required
                value={loginPassword}
                onChange={(e) => setLoginPassword(e.target.value)}
                placeholder="Password"
                aria-label="Password"
                className="w-full rounded-control border border-[#292735]/15 bg-[#FAF8F3] px-4 py-2.5 text-sm text-[#292735] placeholder:text-[#777481] focus:border-[#8875B9] focus:bg-[#FFFDF9] focus:outline-none"
              />
              {error ? <p className="text-sm font-medium text-[#9F3A2B]">{error}</p> : null}
              <div className="flex items-center justify-between gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setError(null);
                    setShowSignIn(false);
                  }}
                  className="text-sm font-medium text-[#625F6E] underline underline-offset-4 hover:text-[#292735]"
                >
                  Back to interests
                </button>
                <Button type="submit" disabled={submitting}>
                  {submitting ? "Signing in..." : "Sign in"}
                </Button>
              </div>
            </form>
          </SurfaceCard>
        </div>
      </div>
    );
  }

  return (
    <div className="h-full w-full overflow-y-auto bg-[#FAF8F3] px-5 py-8 sm:px-8 sm:py-12">
      <div className="mx-auto max-w-2xl">
        <SurfaceCard className="p-6 sm:p-9 space-y-7">
          <header className="space-y-3 border-b border-[#292735]/10 pb-6">
            <div className="flex items-center justify-between gap-4">
              <div className="flex items-center gap-2 text-xs font-medium text-[#6D59A2]">
                <span className="h-2 w-2 rounded-sm bg-[#8875B9]" aria-hidden="true" />
                <span>Personalize your edition</span>
              </div>
              <div className="flex items-center gap-4">
                <Link
                  href="/register"
                  className="text-xs font-medium text-[#625F6E] hover:text-[#292735] whitespace-nowrap"
                >
                  Create account
                </Link>
                <button
                  type="button"
                  onClick={() => {
                    setError(null);
                    setShowSignIn(true);
                  }}
                  className="text-xs font-medium text-[#292735] underline underline-offset-4 hover:opacity-75 whitespace-nowrap"
                >
                  Sign in
                </button>
              </div>
            </div>
            <h1 className="font-editorial text-[clamp(1.85rem,4vw,2.65rem)] font-semibold leading-[1.12] tracking-tight text-[#292735]">
              What sparks your curiosity?
            </h1>
            <p className="max-w-[54ch] text-base leading-relaxed text-[#625F6E]">
              Choose a few subjects you genuinely want to understand. Curiosity adapts to what you
              linger on and keeps your feed intellectually rewarding.
            </p>
          </header>

          <div className="flex flex-wrap gap-2.5">
            {subjects.map((subject) => {
              const active = selected.includes(subject);
              const pastel = resolveSubjectPastel(subject);
              return (
                <button
                  key={subject}
                  type="button"
                  onClick={() => toggle(subject)}
                  aria-pressed={active}
                  style={
                    active
                      ? { backgroundColor: pastel.bg, borderColor: pastel.accent }
                      : undefined
                  }
                  className={`inline-flex items-center gap-2 rounded-control border px-4 py-2.5 text-sm font-medium transition-all duration-150 ${
                    active
                      ? "text-[#292735] shadow-soft"
                      : "border-[#292735]/12 bg-[#FAF8F3] text-[#292735] hover:border-[#292735]/30 hover:bg-[#FFFDF9]"
                  }`}
                >
                  <span
                    aria-hidden="true"
                    className="h-2 w-2 rounded-[3px]"
                    style={{ backgroundColor: pastel.accent }}
                  />
                  <span>{subject}</span>
                  {active ? <Check className="h-3.5 w-3.5 text-[#292735]" /> : null}
                </button>
              );
            })}
          </div>

          <form onSubmit={addCustom} className="flex gap-2.5">
            <input
              type="text"
              value={customInput}
              onChange={(e) => setCustomInput(e.target.value)}
              placeholder="Add a custom subject (e.g. Monetary History)"
              aria-label="Add custom interest"
              className="flex-1 rounded-control border border-[#292735]/14 bg-[#FAF8F3] px-4 py-2.5 text-sm text-[#292735] placeholder:text-[#777481] focus:border-[#8875B9] focus:bg-[#FFFDF9] focus:outline-none"
            />
            <Button type="submit" variant="secondary">
              <Plus className="h-4 w-4" />
              <span>Add</span>
            </Button>
          </form>

          {error ? <p className="text-sm font-medium text-[#9F3A2B]">{error}</p> : null}

          <div className="flex items-center justify-between border-t border-[#292735]/10 pt-5">
            <span className="font-mono text-xs tabular-nums text-[#625F6E]">
              {selected.length} selected
            </span>
            <Button
              type="button"
              size="lg"
              disabled={submitting || selected.length === 0}
              onClick={handleStart}
            >
              <span>{submitting ? "Preparing feed..." : "Enter Discover"}</span>
              <ArrowRight className="h-4 w-4" />
            </Button>
          </div>
        </SurfaceCard>
      </div>
    </div>
  );
}
