import { NextRequest, NextResponse } from "next/server";
import { maybeProxyToPythonBackend } from "@/lib/server/python-proxy";
import { getOptionalSessionUserId } from "@/lib/server/session";
import { defaultProfile, getStore } from "@/lib/server/store";

export async function POST(request: NextRequest) {
  const proxied = await maybeProxyToPythonBackend(request);
  if (proxied) return proxied;

  const userId = getOptionalSessionUserId(request);
  if (userId) {
    getStore().profiles.set(userId, defaultProfile());
  }
  return NextResponse.json({ status: "learned_profile_reset" });
}
