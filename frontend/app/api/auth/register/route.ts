import { NextRequest, NextResponse } from "next/server";
import { maybeProxyToPythonBackend } from "@/lib/server/python-proxy";
import {
  getOptionalSessionUserId,
  hashPassword,
  issueSessionCookie,
  newAnonymousUserId,
} from "@/lib/server/session";
import { buildRewardsSummary } from "@/lib/server/rewards";
import { getOrCreatePreferences, getStore, upsertUser } from "@/lib/server/store";

const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

export async function POST(request: NextRequest) {
  const proxied = await maybeProxyToPythonBackend(request);
  if (proxied) return proxied;

  let body: { email?: string; password?: string; display_name?: string } = {};
  try {
    body = (await request.json()) as { email?: string; password?: string; display_name?: string };
  } catch {
    return NextResponse.json({ detail: "Invalid request payload." }, { status: 400 });
  }

  const emailLower = String(body.email || "").trim().toLowerCase();
  if (!EMAIL_RE.test(emailLower)) {
    return NextResponse.json({ detail: "Please enter a valid email address." }, { status: 422 });
  }

  const password = String(body.password || "");
  if (password.length < 8) {
    return NextResponse.json(
      { detail: "Password must be at least 8 characters." },
      { status: 422 }
    );
  }

  const displayName = String(body.display_name || "").trim().replace(/\s+/g, " ");
  if (displayName.length < 2) {
    return NextResponse.json(
      { detail: "Display name must be at least 2 characters." },
      { status: 422 }
    );
  }

  const store = getStore();
  if (store.emailToUserId.has(emailLower)) {
    return NextResponse.json(
      { detail: "An account with this email already exists. Please sign in." },
      { status: 409 }
    );
  }

  const existingUserId = getOptionalSessionUserId(request);
  let targetUserId = newAnonymousUserId();
  if (existingUserId) {
    const current = store.users.get(existingUserId);
    if (!current || !current.is_authenticated) {
      targetUserId = existingUserId;
    }
  }

  const userDoc = upsertUser(targetUserId);
  userDoc.is_authenticated = true;
  userDoc.email = emailLower;
  userDoc.display_name = displayName;
  userDoc.password_hash = hashPassword(password);
  userDoc.updated_at = new Date().toISOString();

  store.users.set(targetUserId, userDoc);
  store.emailToUserId.set(emailLower, targetUserId);
  const prefs = getOrCreatePreferences(targetUserId);

  const res = NextResponse.json({
    user_id: targetUserId,
    is_new: false,
    is_authenticated: true,
    email: userDoc.email,
    display_name: userDoc.display_name,
    preferences: prefs,
    rewards: buildRewardsSummary(targetUserId),
  });
  issueSessionCookie(res, targetUserId, request);
  return res;
}
