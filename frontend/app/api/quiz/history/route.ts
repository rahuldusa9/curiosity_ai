import { NextRequest, NextResponse } from "next/server";
import { maybeProxyToPythonBackend } from "@/lib/server/python-proxy";
import {
  getOptionalSessionUserId,
  issueSessionCookie,
  newAnonymousUserId,
} from "@/lib/server/session";
import { getUserQuizHistory, upsertUser } from "@/lib/server/store";
import { QuizHistorySummarySchema } from "@/schemas/content";

export async function GET(request: NextRequest) {
  const proxied = await maybeProxyToPythonBackend(request);
  if (proxied) return proxied;

  const existingUserId = getOptionalSessionUserId(request);
  const userId = existingUserId || newAnonymousUserId();
  upsertUser(userId);

  const history = getUserQuizHistory(userId);
  const totalAttempts = history.length;
  const averageAccuracy =
    totalAttempts > 0
      ? Math.round(
          history.reduce((sum, item) => sum + item.accuracy_percent, 0) / totalAttempts
        )
      : 0;
  const topicsQuizzed = new Set(history.map((item) => item.topic.toLowerCase())).size;

  const summary = QuizHistorySummarySchema.parse({
    total_attempts: totalAttempts,
    average_accuracy: averageAccuracy,
    topics_quizzed: topicsQuizzed,
    recent_attempts: history.slice(0, 20),
  });

  const res = NextResponse.json(summary);
  if (!existingUserId) {
    issueSessionCookie(res, userId, request);
  }
  return res;
}
