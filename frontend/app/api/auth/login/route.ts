import { NextRequest, NextResponse } from "next/server";
import { maybeProxyToPythonBackend } from "@/lib/server/python-proxy";
import { issueSessionCookie, verifyPassword } from "@/lib/server/session";
import { buildRewardsSummary } from "@/lib/server/rewards";
import { getOrCreatePreferences, getStore, upsertUser } from "@/lib/server/store";

const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

export async function POST(request: NextRequest) {
  const proxied = await maybeProxyToPythonBackend(request);
  if (proxied) return proxied;

  let body: { email?: string; password?: string } = {};
  try {
    body = (await request.json()) as { email?: string; password?: string };
  } catch {
    return NextResponse.json({ detail: "Invalid request payload." }, { status: 400 });
  }

  const emailLower = String(body.email || "").trim().toLowerCase();
  if (!EMAIL_RE.test(emailLower)) {
    return NextResponse.json({ detail: "Please enter a valid email address." }, { status: 422 });
  }
  const password = String(body.password || "");

  const store = getStore();
  const userId = store.emailToUserId.get(emailLower);
  const userDoc = userId ? store.users.get(userId) : undefined;
  if (!userDoc || !userDoc.password_hash || !verifyPassword(password, userDoc.password_hash)) {
    return NextResponse.json({ detail: "Invalid email or password." }, { status: 401 });
  }

  upsertUser(userDoc.user_id);
  const prefs = getOrCreatePreferences(userDoc.user_id);

  const res = NextResponse.json({
    user_id: userDoc.user_id,
    is_new: false,
    is_authenticated: true,
    email: userDoc.email,
    display_name: userDoc.display_name,
    preferences: prefs,
    rewards: buildRewardsSummary(userDoc.user_id),
  });
  issueSessionCookie(res, userDoc.user_id, request);
  return res;
}
