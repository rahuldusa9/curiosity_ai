import crypto from "crypto";
import type { NextRequest, NextResponse } from "next/server";
import { getStore } from "@/lib/server/store";

export const SESSION_COOKIE_NAME = "curiosity_sid";
export const SESSION_HEADER_NAME = "x-curiosity-session";
export const SESSION_AUTH_HEADER_NAME = "x-curiosity-session-auth";
const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 30;

export function newAnonymousUserId(): string {
  return `usr_${crypto.randomBytes(12).toString("hex")}`;
}

function signUserId(userId: string): string {
  const secret = getStore().sessionSecret;
  const sig = crypto.createHmac("sha256", secret).update(userId).digest("base64url");
  return `${userId}.${sig}`;
}

function verifySignedToken(token: string): string | null {
  const clean = token.trim();
  const dotIdx = clean.lastIndexOf(".");
  if (dotIdx <= 0) return null;
  const userId = clean.slice(0, dotIdx);
  const sig = clean.slice(dotIdx + 1);
  if (!userId.startsWith("usr_") || !sig) return null;

  const expected = signUserId(userId).slice(userId.length + 1);
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length) return null;
  if (!crypto.timingSafeEqual(a, b)) return null;
  return userId;
}

function isHttpsRequest(request?: NextRequest): boolean {
  if (request) {
    const forwardedProto = request.headers.get("x-forwarded-proto");
    if (forwardedProto) {
      const firstProto = forwardedProto.split(",")[0]?.trim().toLowerCase();
      if (firstProto === "https") return true;
      if (firstProto === "http") return false;
    }
    if (request.url.startsWith("https://")) {
      return true;
    }
    const host = request.headers.get("x-forwarded-host") || request.headers.get("host") || "";
    if (/^(localhost|127\.0\.0\.1)(:\d+)?$/i.test(host)) {
      return false;
    }
  }
  const configuredOrigin = process.env.APP_URL || process.env.APP_ORIGIN || "";
  return configuredOrigin.startsWith("https://");
}

function buildCookieString(token: string, maxAge: number, secure: boolean): string {
  const parts = [
    `${SESSION_COOKIE_NAME}=${token}`,
    "Path=/",
    "HttpOnly",
    `Max-Age=${maxAge}`,
  ];
  if (secure) {
    parts.push("Secure", "SameSite=None", "Partitioned");
  } else {
    parts.push("SameSite=Lax");
  }
  return parts.join("; ");
}

export function getOptionalSessionUserId(request: NextRequest): string | null {
  const headerToken = request.headers.get(SESSION_HEADER_NAME);
  if (headerToken) {
    const verified = verifySignedToken(headerToken);
    if (verified) return verified;
  }

  const authHeader = request.headers.get("authorization");
  if (authHeader && /^Bearer\s+/i.test(authHeader)) {
    const bearerToken = authHeader.replace(/^Bearer\s+/i, "").trim();
    const verified = verifySignedToken(bearerToken);
    if (verified) return verified;
  }

  const cookieVal = request.cookies.get(SESSION_COOKIE_NAME)?.value;
  if (cookieVal) {
    return verifySignedToken(cookieVal);
  }
  return null;
}

export function requireSessionUserId(request: NextRequest): string {
  const userId = getOptionalSessionUserId(request);
  if (userId) return userId;
  return newAnonymousUserId();
}

export function issueSessionCookie(
  response: NextResponse,
  userId: string,
  request?: NextRequest
): string {
  const token = signUserId(userId);
  const secure = isHttpsRequest(request);
  const userDoc = getStore().users.get(userId);
  const isAuthenticated = Boolean(userDoc?.is_authenticated);

  // Use explicit Set-Cookie header so Partitioned attribute is preserved on HTTPS cross-site iframes
  response.headers.append("Set-Cookie", buildCookieString(token, SESSION_MAX_AGE_SECONDS, secure));
  response.headers.set(SESSION_HEADER_NAME, token);
  response.headers.set(SESSION_AUTH_HEADER_NAME, isAuthenticated ? "1" : "0");
  return token;
}

export function clearSessionCookie(response: NextResponse, request?: NextRequest): void {
  const secure = isHttpsRequest(request);
  response.headers.append("Set-Cookie", buildCookieString("", 0, secure));
  response.headers.set(SESSION_HEADER_NAME, "");
  response.headers.set(SESSION_AUTH_HEADER_NAME, "0");
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(":");
  if (parts.length !== 2) return false;
  const [salt, expectedHex] = parts;
  if (!salt || !expectedHex) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(expectedHex, "hex");
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}
