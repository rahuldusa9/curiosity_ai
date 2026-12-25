import { NextRequest, NextResponse } from "next/server";

const ALLOWED_API_PREFIXES = [
  "/api/health",
  "/api/session",
  "/api/auth/",
  "/api/user/data",
  "/api/preferences",
  "/api/interactions",
  "/api/personalization",
  "/api/feed",
  "/api/subjects",
  "/api/topics/featured",
  "/api/knowledge",
  "/api/quiz/",
  "/api/rewards",
  "/api/characters/select",
];

const MUTATING_METHODS = new Set(["POST", "PATCH", "PUT", "DELETE"]);

function resolvePythonBackendBase(): string | null {
  const raw = process.env.PYTHON_BACKEND_URL?.trim();
  if (!raw) return null;
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return null;
    }
    return parsed.origin + parsed.pathname.replace(/\/+$/, "");
  } catch {
    return null;
  }
}

function isAllowedPath(pathname: string): boolean {
  return ALLOWED_API_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(prefix)
  );
}

function isSameOriginMutation(request: NextRequest): boolean {
  if (!MUTATING_METHODS.has(request.method.toUpperCase())) return true;
  const origin = request.headers.get("origin");
  if (!origin) return true;
  const host =
    request.headers.get("x-forwarded-host") || request.headers.get("host");
  if (!host) return true;
  try {
    const originHost = new URL(origin).host;
    return originHost === host;
  } catch {
    return false;
  }
}

/**
 * Optionally forwards an API route request to the separate Python/FastAPI backend
 * when `PYTHON_BACKEND_URL` is configured server-side.
 *
 * Returns `null` when `PYTHON_BACKEND_URL` is unset so the existing TypeScript
 * route handler continues serving transparently with zero behavior change.
 */
export async function maybeProxyToPythonBackend(
  request: NextRequest
): Promise<NextResponse | null> {
  const baseUrl = resolvePythonBackendBase();
  if (!baseUrl) return null;

  const { pathname, search } = request.nextUrl;
  if (!isAllowedPath(pathname)) {
    return NextResponse.json({ detail: "Disallowed proxy route." }, { status: 403 });
  }

  if (!isSameOriginMutation(request)) {
    return NextResponse.json({ detail: "Cross-origin request rejected." }, { status: 403 });
  }

  const targetUrl = `${baseUrl}${pathname}${search}`;
  const headers = new Headers();
  for (const key of [
    "content-type",
    "accept",
    "cookie",
    "authorization",
    "x-curiosity-session",
    "x-curiosity-session-auth",
    "x-forwarded-proto",
  ]) {
    const value = request.headers.get(key);
    if (value) headers.set(key, value);
  }
  const internalToken = process.env.INTERNAL_API_TOKEN?.trim();
  if (internalToken) {
    headers.set("x-internal-token", internalToken);
  }

  let body: ArrayBuffer | undefined;
  if (MUTATING_METHODS.has(request.method.toUpperCase())) {
    const buf = await request.arrayBuffer();
    if (buf.byteLength > 0) body = buf;
  }

  try {
    const upstream = await fetch(targetUrl, {
      method: request.method,
      headers,
      body,
      redirect: "manual",
      signal: AbortSignal.timeout(55_000),
    });

    const responseBody = await upstream.arrayBuffer();
    const resHeaders = new Headers();
    for (const key of [
      "content-type",
      "cache-control",
      "x-curiosity-session",
      "x-curiosity-session-auth",
    ]) {
      const value = upstream.headers.get(key);
      if (value) resHeaders.set(key, value);
    }

    const res = new NextResponse(responseBody, {
      status: upstream.status,
      headers: resHeaders,
    });

    const setCookies =
      typeof upstream.headers.getSetCookie === "function"
        ? upstream.headers.getSetCookie()
        : [];
    for (const cookie of setCookies) {
      res.headers.append("set-cookie", cookie);
    }
    return res;
  } catch {
    return NextResponse.json(
      { detail: "Python backend is currently unreachable." },
      { status: 502 }
    );
  }
}
