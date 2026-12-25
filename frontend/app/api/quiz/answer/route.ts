import { NextRequest, NextResponse } from "next/server";
import { maybeProxyToPythonBackend } from "@/lib/server/python-proxy";
import { processSingleQuizAnswerReward } from "@/lib/server/rewards";
import {
  getOptionalSessionUserId,
  issueSessionCookie,
  newAnonymousUserId,
} from "@/lib/server/session";
import { upsertUser } from "@/lib/server/store";
import { QuizSingleAnswerRequestSchema } from "@/schemas/content";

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
    return NextResponse.json({ detail: "Invalid answer payload." }, { status: 400 });
  }

  const parsed = QuizSingleAnswerRequestSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      { detail: "Answer payload failed validation." },
      { status: 422 }
    );
  }

  const outcome = processSingleQuizAnswerReward({
    userId,
    quizId: parsed.data.quiz_id,
    questionId: parsed.data.question_id,
    selectedIndex: parsed.data.selected_index,
  });

  if (!outcome.ok) {
    const errRes = NextResponse.json({ detail: outcome.detail }, { status: outcome.status });
    if (!existingUserId) {
      issueSessionCookie(errRes, userId, request);
    }
    return errRes;
  }

  const res = NextResponse.json(outcome.data);
  if (!existingUserId) {
    issueSessionCookie(res, userId, request);
  }
  return res;
}
