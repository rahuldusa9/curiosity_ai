"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, CheckCircle2 } from "lucide-react";
import { loginAccount, registerAccount } from "@/lib/api";
import { clearAllLocalCaches } from "@/lib/indexeddb";
import { CuriosityMark } from "@/components/ui/CuriosityBrand";
import { Button, SurfaceCard } from "@/components/ui/DesignPrimitives";
import { useAppStore } from "@/stores/useAppStore";

export function AuthView({ mode }: { mode: "login" | "register" }) {
  const router = useRouter();
  const switchAccountSession = useAppStore((s) => s.switchAccountSession);

  const [displayName, setDisplayName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isRegister = mode === "register";

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const res = isRegister
        ? await registerAccount({
            email,
            password,
            display_name: displayName,
          })
        : await loginAccount({ email, password });

      await clearAllLocalCaches();
      switchAccountSession(res.user_id, res.preferences, {
        isAuthenticated: res.is_authenticated,
        email: res.email,
        displayName: res.display_name,
      });

      if (res.preferences.onboarding_completed) {
        router.push("/discover");
      } else {
        router.push("/personalize");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Authentication failed.");
      setSubmitting(false);
    }
  };

  return (
    <div className="h-full w-full overflow-y-auto bg-[#FAF8F3] px-5 py-8 sm:px-8 sm:py-12">
      <div className="mx-auto grid max-w-4xl grid-cols-1 gap-6 lg:grid-cols-12 items-stretch">
        <div className="lg:col-span-5 flex flex-col justify-between rounded-card border border-[#292735]/10 bg-[#E9E1F8]/65 p-6 sm:p-8">
          <div className="space-y-4">
            <CuriosityMark size={30} />
            <div className="text-xs font-medium text-[#5B4A8B]">
              {isRegister ? "New reader profile" : "Welcome back"}
            </div>
            <h2 className="font-editorial text-2xl sm:text-3xl font-semibold leading-tight tracking-tight text-[#292735]">
              {isRegister
                ? "Keep your learning trail yours."
                : "Pick up right where your curiosity paused."}
            </h2>
            <p className="text-sm leading-relaxed text-[#292735]/80">
              Your interests, subject weights, reading depth, and saved ten-page guides remain
              isolated to your personal profile.
            </p>
          </div>

          <ul className="mt-8 space-y-2.5 border-t border-[#292735]/10 pt-5 text-xs text-[#292735]">
            <li className="flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 text-[#4D7D65] shrink-0" />
              <span>Preserve your current anonymous reading history on signup</span>
            </li>
            <li className="flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 text-[#4D7D65] shrink-0" />
              <span>Full visibility &amp; reset controls in Personalize</span>
            </li>
          </ul>
        </div>

        <SurfaceCard className="lg:col-span-7 p-6 sm:p-8 flex flex-col justify-center">
          <div className="space-y-6">
            <header className="space-y-1.5 border-b border-[#292735]/10 pb-4">
              <h1 className="font-editorial text-2xl sm:text-3xl font-semibold tracking-tight text-[#292735]">
                {isRegister ? "Create your account" : "Sign in to Curiosity"}
              </h1>
              <p className="text-sm text-[#625F6E]">
                {isRegister
                  ? "Save your preferences and learned recommendations."
                  : "Enter your email and password to load your reading profile."}
              </p>
            </header>

            <form onSubmit={handleSubmit} className="space-y-4">
              {isRegister ? (
                <div className="space-y-1.5">
                  <label
                    htmlFor="auth-display-name"
                    className="block text-xs font-medium text-[#292735]"
                  >
                    Display name
                  </label>
                  <input
                    id="auth-display-name"
                    type="text"
                    required
                    minLength={2}
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="Your name"
                    className="w-full rounded-control border border-[#292735]/15 bg-[#FAF8F3] px-4 py-2.5 text-sm text-[#292735] placeholder:text-[#777481] focus:border-[#8875B9] focus:bg-[#FFFDF9] focus:outline-none"
                  />
                </div>
              ) : null}

              <div className="space-y-1.5">
                <label
                  htmlFor="auth-email"
                  className="block text-xs font-medium text-[#292735]"
                >
                  Email address
                </label>
                <input
                  id="auth-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full rounded-control border border-[#292735]/15 bg-[#FAF8F3] px-4 py-2.5 text-sm text-[#292735] placeholder:text-[#777481] focus:border-[#8875B9] focus:bg-[#FFFDF9] focus:outline-none"
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="auth-password"
                  className="block text-xs font-medium text-[#292735]"
                >
                  Password
                </label>
                <input
                  id="auth-password"
                  type="password"
                  required
                  minLength={isRegister ? 8 : 1}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={isRegister ? "At least 8 characters" : "Enter your password"}
                  className="w-full rounded-control border border-[#292735]/15 bg-[#FAF8F3] px-4 py-2.5 text-sm text-[#292735] placeholder:text-[#777481] focus:border-[#8875B9] focus:bg-[#FFFDF9] focus:outline-none"
                />
              </div>

              {error ? (
                <div className="rounded-subtle border border-[#D98F7C] bg-[#F4D9CD]/40 px-3.5 py-2.5 text-sm font-medium text-[#9F3A2B]">
                  {error}
                </div>
              ) : null}

              <div className="pt-2 flex flex-wrap items-center justify-between gap-3">
                <Button type="submit" size="lg" disabled={submitting} className="w-full sm:w-auto">
                  <span>
                    {submitting
                      ? "Please wait..."
                      : isRegister
                      ? "Create account"
                      : "Sign in"}
                  </span>
                  <ArrowRight className="h-4 w-4" />
                </Button>

                <div className="text-xs text-[#625F6E]">
                  {isRegister ? (
                    <>
                      Already have an account?{" "}
                      <Link
                        href="/login"
                        className="font-medium text-[#292735] underline underline-offset-4"
                      >
                        Sign in
                      </Link>
                    </>
                  ) : (
                    <>
                      New to Curiosity?{" "}
                      <Link
                        href="/register"
                        className="font-medium text-[#292735] underline underline-offset-4"
                      >
                        Create account
                      </Link>
                    </>
                  )}
                </div>
              </div>
            </form>
          </div>
        </SurfaceCard>
      </div>
    </div>
  );
}
