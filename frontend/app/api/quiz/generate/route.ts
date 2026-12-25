import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { maybeProxyToPythonBackend } from "@/lib/server/python-proxy";
import {
  findExistingQuizAttempt,
  generateQuizForDiscoverTopic,
} from "@/lib/server/quiz-generator";
import {
  getOptionalSessionUserId,
  issueSessionCookie,
  newAnonymousUserId,
} from "@/lib/server/session";
import { getOrCreatePreferences, upsertUser } from "@/lib/server/store";
import { DifficultyLevelSchema } from "@/schemas/content";

const GenerateQuizBodySchema = z.object({
  content_id: z.string().min(1).max(160),
  topic: z.string().min(2).max(240),
  subject: z.string().min(2).max(100),
  content_text: z.string().min(15).max(8000),
  related_concepts: z.array(z.string().max(120)).max(10).optional().default([]),
  difficulty: DifficultyLevelSchema.optional(),
  question_count: z.number().int().min(4).max(4).optional().default(4),
  previous_questions: z.array(z.string().max(300)).max(12).optional().default([]),
  attempt_seed: z.string().max(64).optional(),
});

export async function POST(request: NextRequest) {
  const proxied = await maybeProxyToPythonBackend(request);
  if (proxied) return proxied;

  const existingUserId = getOptionalSessionUserId(request);
  const userId = existingUserId || newAnonymousUserId();
  upsertUser(userId);
  const prefs = getOrCreatePreferences(userId);

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json({ detail: "Invalid quiz request payload." }, { status: 400 });
  }

  const parsed = GenerateQuizBodySchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      { detail: "Quiz topic and reading content are required." },
      { status: 422 }
    );
  }

  // Strictly block reattempts when the user has already completed this topic's quiz
  const existingAttempt = findExistingQuizAttempt(
    userId,
    parsed.data.content_id,
    parsed.data.topic
  );
  if (existingAttempt) {
    const res = NextResponse.json(
      {
        detail: "You have already completed the quiz for this topic.",
        already_completed: true,
        attempt: existingAttempt,
      },
      { status: 409 }
    );
    if (!existingUserId) {
      issueSessionCookie(res, userId, request);
    }
    return res;
  }

  try {
    const quiz = await generateQuizForDiscoverTopic({
      contentId: parsed.data.content_id,
      topic: parsed.data.topic.trim(),
      subject: parsed.data.subject.trim(),
      contentText: parsed.data.content_text.trim(),
      relatedConcepts: parsed.data.related_concepts,
      difficulty: parsed.data.difficulty || prefs.complexity,
      language: prefs.language || "en",
      questionCount: 4,
      previousQuestions: parsed.data.previous_questions,
      attemptSeed: parsed.data.attempt_seed,
    });

    const res = NextResponse.json({ quiz });
    if (!existingUserId) {
      issueSessionCookie(res, userId, request);
    }
    return res;
  } catch {
    return NextResponse.json(
      { detail: "Could not generate a quiz for this topic right now. Please try again." },
      { status: 500 }
    );
  }
}
