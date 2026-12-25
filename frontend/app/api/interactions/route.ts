import { NextRequest, NextResponse } from "next/server";
import { maybeProxyToPythonBackend } from "@/lib/server/python-proxy";
import { applyEventsToProfile, type RawInteractionInput } from "@/lib/server/ml";
import { getOptionalSessionUserId, issueSessionCookie, newAnonymousUserId } from "@/lib/server/session";
import {
  getOrCreatePreferences,
  getOrCreateProfile,
  getStore,
  upsertUser,
} from "@/lib/server/store";

export async function POST(request: NextRequest) {
  const proxied = await maybeProxyToPythonBackend(request);
  if (proxied) return proxied;

  const existingUserId = getOptionalSessionUserId(request);
  const userId = existingUserId || newAnonymousUserId();
  upsertUser(userId);
  const prefs = getOrCreatePreferences(userId);

  if (!prefs.personalization_enabled) {
    const res = NextResponse.json({
      accepted: 0,
      duplicates_ignored: 0,
      profile_updated: false,
    });
    if (!existingUserId) issueSessionCookie(res, userId, request);
    return res;
  }

  let body: { events?: RawInteractionInput[] } = {};
  try {
    body = (await request.json()) as { events?: RawInteractionInput[] };
  } catch {
    return NextResponse.json({ detail: "Invalid interaction payload." }, { status: 400 });
  }

  const events = Array.isArray(body.events) ? body.events.slice(0, 50) : [];
  if (events.length === 0) {
    return NextResponse.json({ detail: "No events supplied." }, { status: 422 });
  }

  const store = getStore();
  let seen = store.seenEventIds.get(userId);
  if (!seen) {
    seen = new Set<string>();
    store.seenEventIds.set(userId, seen);
  }

  const freshEvents: RawInteractionInput[] = [];
  let duplicates = 0;
  for (const ev of events) {
    if (!ev || !ev.event_id) continue;
    if (seen.has(ev.event_id)) {
      duplicates += 1;
      continue;
    }
    seen.add(ev.event_id);
    freshEvents.push(ev);
  }

  if (freshEvents.length === 0) {
    const res = NextResponse.json({
      accepted: 0,
      duplicates_ignored: duplicates,
      profile_updated: false,
    });
    if (!existingUserId) issueSessionCookie(res, userId, request);
    return res;
  }

  const currentProfile = getOrCreateProfile(userId);
  const updatedProfile = applyEventsToProfile(currentProfile, freshEvents);
  store.profiles.set(userId, updatedProfile);

  const res = NextResponse.json({
    accepted: freshEvents.length,
    duplicates_ignored: duplicates,
    profile_updated: true,
  });
  if (!existingUserId) {
    issueSessionCookie(res, userId, request);
  }
  return res;
}
