import { NextRequest, NextResponse } from "next/server";
import { maybeProxyToPythonBackend } from "@/lib/server/python-proxy";
import { generateDiscoverCards } from "@/lib/server/content-generator";
import { getOptionalSessionUserId, issueSessionCookie, newAnonymousUserId } from "@/lib/server/session";
import { getOrCreatePreferences, getOrCreateProfile, upsertUser } from "@/lib/server/store";

export async function POST(request: NextRequest) {
  const proxied = await maybeProxyToPythonBackend(request);
  if (proxied) return proxied;

  const existingUserId = getOptionalSessionUserId(request);
  const userId = existingUserId || newAnonymousUserId();
  upsertUser(userId);
  const prefs = getOrCreatePreferences(userId);
  const profile = getOrCreateProfile(userId);

  let body: {
    count?: number;
    exclude_content_ids?: string[];
    avoid_headings?: string[];
  } = {};
  try {
    body = (await request.json()) as {
      count?: number;
      exclude_content_ids?: string[];
      avoid_headings?: string[];
    };
  } catch {
    body = {};
  }

  const count = Number.isFinite(body.count) ? Math.min(5, Math.max(1, Number(body.count))) : 5;
  const excludeIds = Array.isArray(body.exclude_content_ids)
    ? body.exclude_content_ids.slice(0, 80).map(String)
    : [];
  const avoidHeadings = Array.isArray(body.avoid_headings)
    ? body.avoid_headings.slice(-20).map(String)
    : [];

  const cards = await generateDiscoverCards({
    preferences: prefs,
    profile,
    limit: count,
    excludeContentIds: excludeIds,
    avoidHeadings,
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
