import { NextRequest, NextResponse } from "next/server";
import { maybeProxyToPythonBackend } from "@/lib/server/python-proxy";
import { getOptionalSessionUserId, issueSessionCookie, newAnonymousUserId } from "@/lib/server/session";
import { getOrCreatePreferences, getStore, upsertUser } from "@/lib/server/store";

function normalizeInterest(value: string): string {
  return value.trim().replace(/\s+/g, " ").slice(0, 60);
}

export async function GET(request: NextRequest) {
  const proxied = await maybeProxyToPythonBackend(request);
  if (proxied) return proxied;

  const existingUserId = getOptionalSessionUserId(request);
  const userId = existingUserId || newAnonymousUserId();
  upsertUser(userId);
  const prefs = getOrCreatePreferences(userId);

  const res = NextResponse.json(prefs);
  if (!existingUserId) {
    issueSessionCookie(res, userId, request);
  }
  return res;
}

export async function PATCH(request: NextRequest) {
  const proxied = await maybeProxyToPythonBackend(request);
  if (proxied) return proxied;

  const existingUserId = getOptionalSessionUserId(request);
  const userId = existingUserId || newAnonymousUserId();
  upsertUser(userId);
  const current = getOrCreatePreferences(userId);
  const next = {
    ...current,
    explicit_interests: [...current.explicit_interests],
    excluded_subjects: [...current.excluded_subjects],
    subject_weights: { ...current.subject_weights },
  };

  let body: Record<string, unknown> = {};
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ detail: "Invalid preferences payload." }, { status: 400 });
  }

  if (Array.isArray(body.explicit_interests)) {
    const seen = new Set<string>();
    const deduped: string[] = [];
    for (const raw of body.explicit_interests) {
      const norm = normalizeInterest(String(raw || ""));
      if (norm.length < 2) continue;
      const lower = norm.toLowerCase();
      if (!seen.has(lower)) {
        seen.add(lower);
        deduped.push(norm);
      }
    }
    next.explicit_interests = deduped;
  }
  if (typeof body.add_interest === "string" && body.add_interest.trim().length >= 2) {
    const norm = normalizeInterest(body.add_interest);
    if (
      norm &&
      !next.explicit_interests.some((s) => s.toLowerCase() === norm.toLowerCase())
    ) {
      next.explicit_interests.push(norm);
    }
    next.excluded_subjects = next.excluded_subjects.filter(
      (s) => s.toLowerCase() !== norm.toLowerCase()
    );
  }
  if (typeof body.remove_interest === "string" && body.remove_interest.trim().length >= 2) {
    const lower = body.remove_interest.trim().toLowerCase();
    next.explicit_interests = next.explicit_interests.filter((s) => s.toLowerCase() !== lower);
  }
  if (Array.isArray(body.excluded_subjects)) {
    next.excluded_subjects = Array.from(
      new Set(body.excluded_subjects.map((x) => normalizeInterest(String(x || ""))).filter(Boolean))
    );
  }
  if (body.subject_weights && typeof body.subject_weights === "object") {
    const weights: Record<string, number> = {};
    for (const [k, v] of Object.entries(body.subject_weights as Record<string, unknown>)) {
      const num = Number(v);
      if (Number.isFinite(num)) {
        weights[normalizeInterest(k)] = Math.max(0.3, Math.min(1.8, num));
      }
    }
    next.subject_weights = weights;
  }
  if (Array.isArray(body.subject_feedback) && body.subject_feedback.length === 2) {
    const cleanSubj = normalizeInterest(String(body.subject_feedback[0] || ""));
    const direction = String(body.subject_feedback[1] || "");
    if (cleanSubj) {
      if (direction === "more") {
        next.subject_weights[cleanSubj] = 1.35;
        next.excluded_subjects = next.excluded_subjects.filter(
          (s) => s.toLowerCase() !== cleanSubj.toLowerCase()
        );
      } else if (direction === "less") {
        next.subject_weights[cleanSubj] = 0.5;
      } else {
        delete next.subject_weights[cleanSubj];
      }
    }
  }
  if (
    body.complexity === "beginner" ||
    body.complexity === "intermediate" ||
    body.complexity === "advanced"
  ) {
    next.complexity = body.complexity;
  }
  if (
    body.preferred_length === "concise" ||
    body.preferred_length === "balanced" ||
    body.preferred_length === "deep"
  ) {
    next.preferred_length = body.preferred_length;
  }
  if (typeof body.language === "string" && body.language.trim().length >= 2) {
    const candidate = body.language.trim().toLowerCase().slice(0, 2);
    const allowed = new Set(["en", "es", "fr", "de", "hi", "ja"]);
    next.language = allowed.has(candidate) ? candidate : "en";
  }
  if (typeof body.personalization_enabled === "boolean") {
    next.personalization_enabled = body.personalization_enabled;
  }
  if (typeof body.onboarding_completed === "boolean") {
    next.onboarding_completed = body.onboarding_completed;
  } else if (next.explicit_interests.length > 0) {
    next.onboarding_completed = true;
  }

  getStore().preferences.set(userId, next);
  const res = NextResponse.json(next);
  if (!existingUserId) {
    issueSessionCookie(res, userId, request);
  }
  return res;
}
