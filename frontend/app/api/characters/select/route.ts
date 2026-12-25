import { NextRequest, NextResponse } from "next/server";
import { maybeProxyToPythonBackend } from "@/lib/server/python-proxy";
import { selectCharacterForUser } from "@/lib/server/rewards";
import {
  getOptionalSessionUserId,
  issueSessionCookie,
  newAnonymousUserId,
} from "@/lib/server/session";
import { upsertUser } from "@/lib/server/store";
import { CharacterIdSchema } from "@/schemas/content";

export async function POST(request: NextRequest) {
  const proxied = await maybeProxyToPythonBackend(request);
  if (proxied) return proxied;

  const existingUserId = getOptionalSessionUserId(request);
  const userId = existingUserId || newAnonymousUserId();
  upsertUser(userId);

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json({ detail: "Invalid request payload." }, { status: 400 });
  }

  const parsedId = CharacterIdSchema.safeParse(
    rawBody && typeof rawBody === "object"
      ? (rawBody as { character_id?: unknown }).character_id
      : undefined
  );
  if (!parsedId.success) {
    return NextResponse.json({ detail: "Invalid character_id." }, { status: 422 });
  }

  const result = selectCharacterForUser({
    userId,
    characterId: parsedId.data,
  });

  if (!result.ok) {
    const errRes = NextResponse.json({ detail: result.detail }, { status: result.status });
    if (!existingUserId) {
      issueSessionCookie(errRes, userId, request);
    }
    return errRes;
  }

  const res = NextResponse.json(result.rewards);
  if (!existingUserId) {
    issueSessionCookie(res, userId, request);
  }
  return res;
}
