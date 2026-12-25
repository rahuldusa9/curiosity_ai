import { NextRequest, NextResponse } from "next/server";
import { maybeProxyToPythonBackend } from "@/lib/server/python-proxy";
import { issueSessionCookie, newAnonymousUserId } from "@/lib/server/session";
import { buildRewardsSummary } from "@/lib/server/rewards";
import { getOrCreatePreferences, upsertUser } from "@/lib/server/store";

export async function POST(request: NextRequest) {
  const proxied = await maybeProxyToPythonBackend(request);
  if (proxied) return proxied;

  const freshUserId = newAnonymousUserId();
  upsertUser(freshUserId);
  const prefs = getOrCreatePreferences(freshUserId);

  const res = NextResponse.json({
    user_id: freshUserId,
    is_new: true,
    is_authenticated: false,
    email: null,
    display_name: null,
    preferences: prefs,
    rewards: buildRewardsSummary(freshUserId),
  });
  issueSessionCookie(res, freshUserId, request);
  return res;
}
