import { NextRequest, NextResponse } from "next/server";
import { maybeProxyToPythonBackend } from "@/lib/server/python-proxy";
import { buildRewardsSummary } from "@/lib/server/rewards";
import {
  getOptionalSessionUserId,
  issueSessionCookie,
  newAnonymousUserId,
} from "@/lib/server/session";
import { upsertUser } from "@/lib/server/store";

export async function GET(request: NextRequest) {
  const proxied = await maybeProxyToPythonBackend(request);
  if (proxied) return proxied;

  const existingUserId = getOptionalSessionUserId(request);
  const userId = existingUserId || newAnonymousUserId();
  upsertUser(userId);

  const summary = buildRewardsSummary(userId);
  const res = NextResponse.json(summary, {
    headers: { "Cache-Control": "no-store" },
  });
  if (!existingUserId) {
    issueSessionCookie(res, userId, request);
  }
  return res;
}
