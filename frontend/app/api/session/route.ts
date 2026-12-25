import { NextRequest, NextResponse } from "next/server";
import { maybeProxyToPythonBackend } from "@/lib/server/python-proxy";
import {
  getOptionalSessionUserId,
  issueSessionCookie,
  newAnonymousUserId,
} from "@/lib/server/session";
import { buildRewardsSummary } from "@/lib/server/rewards";
import { getOrCreatePreferences, getStore, upsertUser } from "@/lib/server/store";

export async function POST(request: NextRequest) {
  const proxied = await maybeProxyToPythonBackend(request);
  if (proxied) return proxied;

  let body: { initial_interests?: unknown; language?: unknown } = {};
  try {
    const text = await request.text();
    if (text.trim()) {
      body = JSON.parse(text) as { initial_interests?: unknown; language?: unknown };
    }
  } catch {
    body = {};
  }

  const existingUserId = getOptionalSessionUserId(request);
  const isNew = existingUserId === null;
  const userId = existingUserId || newAnonymousUserId();
  const userDoc = upsertUser(userId);
  let prefs = getOrCreatePreferences(userId);

  if (Array.isArray(body.initial_interests) && body.initial_interests.length > 0) {
    const cleaned = Array.from(
      new Set(
        body.initial_interests
          .map((x) => String(x || "").trim().replace(/\s+/g, " ").slice(0, 60))
          .filter((x) => x.length >= 2)
      )
    ).slice(0, 20);
    const lang =
      typeof body.language === "string" && body.language.trim().length >= 2
        ? body.language.trim().toLowerCase().slice(0, 10)
        : prefs.language;
    prefs = {
      ...prefs,
      explicit_interests: cleaned,
      language: lang,
      onboarding_completed: true,
    };
    getStore().preferences.set(userId, prefs);
  }

  const res = NextResponse.json({
    user_id: userId,
    is_new: isNew,
    is_authenticated: userDoc.is_authenticated,
    email: userDoc.email,
    display_name: userDoc.display_name,
    preferences: prefs,
    rewards: buildRewardsSummary(userId),
  });
  issueSessionCookie(res, userId, request);
  return res;
}
