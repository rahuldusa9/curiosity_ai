import { NextRequest, NextResponse } from "next/server";
import { maybeProxyToPythonBackend } from "@/lib/server/python-proxy";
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

  const explicitLowerSet = new Set(
    prefs.explicit_interests.map((item) => item.trim().toLowerCase()).filter(Boolean)
  );
  const mergedMap = new Map<
    string,
    {
      topic: string;
      score: number;
      interaction_count: number;
      total_active_seconds: number;
      is_explicit: boolean;
    }
  >();

  for (const [topic, stat] of Object.entries(profile.topic_stats)) {
    if (stat.interaction_count <= 0) continue;
    const key = topic.trim().toLowerCase();
    mergedMap.set(key, {
      topic,
      score: Number(stat.score.toFixed(3)),
      interaction_count: stat.interaction_count,
      total_active_seconds: Number(stat.total_active_seconds.toFixed(1)),
      is_explicit: explicitLowerSet.has(key),
    });
  }

  for (const explicitTopic of prefs.explicit_interests) {
    const clean = explicitTopic.trim();
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (mergedMap.has(key)) {
      const existing = mergedMap.get(key)!;
      existing.is_explicit = true;
    } else {
      mergedMap.set(key, {
        topic: clean,
        score: 0,
        interaction_count: 0,
        total_active_seconds: 0,
        is_explicit: true,
      });
    }
  }

  const learned = Array.from(mergedMap.values()).sort(
    (a, b) =>
      b.interaction_count - a.interaction_count ||
      b.score - a.score ||
      Number(b.is_explicit) - Number(a.is_explicit) ||
      a.topic.localeCompare(b.topic)
  );

  const res = NextResponse.json({
    personalization_enabled: prefs.personalization_enabled,
    interaction_count: profile.interaction_count,
    learned_topics: learned,
    recent_concepts: profile.recent_concepts.slice(-10),
    short_term_active: profile.short_term_active,
    long_term_active: profile.long_term_active,
    last_updated_at: profile.last_interaction_at,
  });
  if (!existingUserId) {
    issueSessionCookie(res, userId, request);
  }
  return res;
}
