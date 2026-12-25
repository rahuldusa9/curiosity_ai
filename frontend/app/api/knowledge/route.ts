import { NextRequest, NextResponse } from "next/server";
import { maybeProxyToPythonBackend } from "@/lib/server/python-proxy";
import { getOptionalSessionUserId, issueSessionCookie, newAnonymousUserId } from "@/lib/server/session";
import { getStore, upsertUser } from "@/lib/server/store";

export async function GET(request: NextRequest) {
  const proxied = await maybeProxyToPythonBackend(request);
  if (proxied) return proxied;

  const existingUserId = getOptionalSessionUserId(request);
  const userId = existingUserId || newAnonymousUserId();
  upsertUser(userId);

  const list = getStore().carousels.get(userId) || [];
  const items = list.slice(0, 20).map((c) => ({
    carousel_id: c.carousel_id,
    topic: c.topic,
    subject: c.subject,
    difficulty: c.difficulty,
    created_at: c.created_at,
  }));

  const res = NextResponse.json({ items });
  if (!existingUserId) {
    issueSessionCookie(res, userId, request);
  }
  return res;
}
