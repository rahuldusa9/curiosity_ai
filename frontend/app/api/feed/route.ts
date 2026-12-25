import { NextRequest, NextResponse } from "next/server";
import { maybeProxyToPythonBackend } from "@/lib/server/python-proxy";
import { generateDiscoverCards } from "@/lib/server/content-generator";
import { getOptionalSessionUserId, issueSessionCookie, newAnonymousUserId } from "@/lib/server/session";
import { getOrCreatePreferences, getOrCreateProfile, upsertUser } from "@/lib/server/store";

export async function GET(request: NextRequest) {
  const proxied = await maybeProxyToPythonBackend(request);
  if (proxied) return proxied;

  const existingUserId = getOptionalSessionUserId(request);
  const userId = existingUserId || newAnonymousUserId();
  upsertUser(userId);
  const prefs = getOrCreatePreferences(userId);
  const profile = getOrCreateProfile(userId);

  const search = request.nextUrl.searchParams;
  const rawLimit = Number(search.get("limit") ?? 5);
  const limit = Number.isFinite(rawLimit) ? Math.min(5, Math.max(1, Math.round(rawLimit))) : 5;
  const exclude = (search.get("exclude") || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, 80);
  const avoid = (search.get("avoid") || "")
    .split("||")
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(-20);

  const cards = await generateDiscoverCards({
    preferences: prefs,
    profile,
    limit,
    excludeContentIds: exclude,
    avoidHeadings: avoid,
  });

  if (cards.length > 0) {
    profile.recent_headings = [...profile.recent_headings, ...cards.map((c) => c.concept)].slice(-80);
  }

  const res = NextResponse.json(
    {
      items: cards,
      next_cursor: cards.length > 0 ? cards[cards.length - 1].content_id : null,
      has_more: true,
      generated_count: cards.length,
      reused_count: 0,
    },
    {
      headers: {
        "Cache-Control": "no-store, no-cache, must-revalidate",
      },
    }
  );
  if (!existingUserId) {
    issueSessionCookie(res, userId, request);
  }
  return res;
}
