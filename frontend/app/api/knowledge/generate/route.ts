import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { maybeProxyToPythonBackend } from "@/lib/server/python-proxy";
import { generateCarouselForTopic } from "@/lib/server/content-generator";
import {
  KnowledgeNotFoundError,
  KnowledgeSourceError,
} from "@/lib/server/knowledge-facts";
import {
  getOptionalSessionUserId,
  issueSessionCookie,
  newAnonymousUserId,
} from "@/lib/server/session";
import {
  getOrCreatePreferences,
  getOrCreateProfile,
  getStore,
  upsertUser,
} from "@/lib/server/store";

export async function POST(request: NextRequest) {
  const proxied = await maybeProxyToPythonBackend(request);
  if (proxied) return proxied;

  let body: { topic?: string } = {};
  try {
    body = (await request.json()) as { topic?: string };
  } catch {
    return NextResponse.json({ detail: "Invalid request payload." }, { status: 400 });
  }

  const cleanTopic = String(body.topic || "")
    .replace(/[\x00-\x1f\x7f]+/g, " ")
    .replace(/[<>]/g, "")
    .trim()
    .slice(0, 200);
  if (cleanTopic.length < 2) {
    return NextResponse.json(
      { detail: "Please enter a meaningful educational topic." },
      { status: 422 }
    );
  }

  const existingUserId = getOptionalSessionUserId(request);
  const userId = existingUserId || newAnonymousUserId();
  upsertUser(userId);
  const prefs = getOrCreatePreferences(userId);
  const profile = getOrCreateProfile(userId);
  const store = getStore();

  const cacheKey = crypto
    .createHash("sha256")
    .update(
      `v3|${cleanTopic.toLowerCase()}|${prefs.complexity}|${prefs.preferred_length}|${prefs.language}|${prefs.explicit_interests.slice(0, 6).join(",").toLowerCase()}`
    )
    .digest("hex")
    .slice(0, 24);

  let carousel = store.carouselCache.get(cacheKey);
  if (carousel) {
    carousel = {
      ...carousel,
      carousel_id: `car_${crypto.randomBytes(7).toString("hex")}`,
    };
  } else {
    try {
      carousel = await generateCarouselForTopic({
        topic: cleanTopic,
        difficulty: prefs.complexity,
        preferredLength: prefs.preferred_length,
        language: prefs.language,
        explicitInterests: prefs.explicit_interests,
      });
      store.carouselCache.set(cacheKey, carousel);
    } catch (err) {
      if (err instanceof KnowledgeNotFoundError) {
        const res = NextResponse.json({ detail: err.message }, { status: 404 });
        if (!existingUserId) issueSessionCookie(res, userId, request);
        return res;
      }
      if (err instanceof KnowledgeSourceError) {
        const res = NextResponse.json({ detail: err.message }, { status: 502 });
        if (!existingUserId) issueSessionCookie(res, userId, request);
        return res;
      }
      const res = NextResponse.json(
        { detail: "Could not retrieve verified facts for this topic right now. Please try again." },
        { status: 502 }
      );
      if (!existingUserId) issueSessionCookie(res, userId, request);
      return res;
    }
  }

  const existingList = store.carousels.get(userId) || [];
  store.carousels.set(userId, [{ ...carousel, user_id: userId }, ...existingList].slice(0, 30));

  if (prefs.personalization_enabled) {
    profile.short_term_active = true;
    profile.last_interaction_at = new Date().toISOString();
  }

  const res = NextResponse.json({ carousel });
  if (!existingUserId) {
    issueSessionCookie(res, userId, request);
  }
  return res;
}
