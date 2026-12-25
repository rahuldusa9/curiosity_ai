import React from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { NextRequest } from "next/server";
import { PersonalizeView } from "@/components/personalize/PersonalizeView";
import { PATCH as patchPreferences, GET as getPreferences } from "@/app/api/preferences/route";
import { POST as postInteractions } from "@/app/api/interactions/route";
import { GET as getPersonalization } from "@/app/api/personalization/route";
import { POST as submitQuizRoute } from "@/app/api/quiz/submit/route";
import { GET as getQuizHistoryRoute } from "@/app/api/quiz/history/route";
import { GET as getFeaturedTopics } from "@/app/api/topics/featured/route";
import {
  buildVerifiedFactCarousel,
  extractQueryKeywords,
  parseWikipediaSections,
  buildSearchQueries,
  splitFactualSentences,
} from "@/lib/server/knowledge-facts";
import { useAppStore } from "@/stores/useAppStore";

describe("Pre-sign-in personalization and learned interests", () => {
  beforeEach(() => {
    useAppStore.getState().resetClientState();
  });

  it("allows anonymous guests to toggle preset topics, add custom topics, and record learned signals", async () => {
    // 1. Anonymous user gets default preferences
    const initialRes = await getPreferences(new NextRequest("http://localhost/api/preferences"));
    expect(initialRes.status).toBe(200);
    const cookieHeader = initialRes.headers.get("set-cookie")?.split(";")[0] || "";
    expect(cookieHeader).toContain("curiosity_sid=");

    // 2. Choose preset topics and add a custom topic ("fashion") before signing in
    const toggleRes = await patchPreferences(
      new NextRequest("http://localhost/api/preferences", {
        method: "PATCH",
        headers: { "Content-Type": "application/json", cookie: cookieHeader },
        body: JSON.stringify({ add_interest: "Physics" }),
      })
    );
    const afterPreset = await toggleRes.json();
    expect(afterPreset.explicit_interests).toContain("Physics");
    expect(afterPreset.onboarding_completed).toBe(true);

    const addCustomRes = await patchPreferences(
      new NextRequest("http://localhost/api/preferences", {
        method: "PATCH",
        headers: { "Content-Type": "application/json", cookie: cookieHeader },
        body: JSON.stringify({ add_interest: "fashion" }),
      })
    );
    const afterCustom = await addCustomRes.json();
    expect(afterCustom.explicit_interests).toEqual(["Physics", "fashion"]);

    // 3. Simulate Discover & Knowledge reading interactions
    const interactRes = await postInteractions(
      new NextRequest("http://localhost/api/interactions", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: cookieHeader },
        body: JSON.stringify({
          events: [
            {
              event_id: "evt_disc_1",
              content_id: "cnt_ai_1",
              concept_id: "attention",
              subject: "Artificial Intelligence",
              event_type: "dwell",
              active_ms: 28000,
              estimated_read_seconds: 35,
              word_count: 140,
              scroll_depth: 0.9,
              is_revisit: false,
            },
            {
              event_id: "evt_know_1",
              content_id: "car_phys_1",
              concept_id: "special_relativity",
              subject: "Physics",
              event_type: "dwell",
              active_ms: 32000,
              estimated_read_seconds: 36,
              word_count: 220,
              scroll_depth: 0.6,
              is_revisit: false,
            },
          ],
        }),
      })
    );
    expect(interactRes.status).toBe(200);
    const interactJson = await interactRes.json();
    expect(interactJson.accepted).toBe(2);

    // 4. Personalization summary reports both learned topics AND explicit interests (e.g. "fashion" with 0 interactions)
    const summaryRes = await getPersonalization(
      new NextRequest("http://localhost/api/personalization", {
        headers: { cookie: cookieHeader },
      })
    );
    const summary = await summaryRes.json();
    expect(summary.interaction_count).toBe(2);
    expect(summary.learned_topics.map((t: { topic: string }) => t.topic)).toEqual(
      expect.arrayContaining(["Artificial Intelligence", "Physics", "fashion"])
    );
    const fashionMetric = summary.learned_topics.find(
      (t: { topic: string }) => t.topic.toLowerCase() === "fashion"
    );
    expect(fashionMetric?.is_explicit).toBe(true);
    expect(fashionMetric?.interaction_count).toBe(0);
    expect(fashionMetric?.score).toBe(0);
  });

  it("renders PersonalizeView topic chips and learned interests breakdown", async () => {
    useAppStore.getState().setSession("usr_guest_1", {
      explicit_interests: ["Physics", "fashion"],
      excluded_subjects: [],
      subject_weights: {},
      complexity: "intermediate",
      preferred_length: "balanced",
      language: "en",
      personalization_enabled: true,
      onboarding_completed: true,
    });

    const fetchMock = vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const url = typeof input === "string" ? input : input.toString();
      if (url.includes("/api/preferences")) {
        return new Response(JSON.stringify(useAppStore.getState().preferences), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }
      if (url.includes("/api/personalization")) {
        return new Response(
          JSON.stringify({
            personalization_enabled: true,
            interaction_count: 6,
            learned_topics: [
              {
                topic: "Artificial Intelligence",
                score: 0.17,
                interaction_count: 4,
                total_active_seconds: 35,
              },
              {
                topic: "Physics",
                score: 0.11,
                interaction_count: 2,
                total_active_seconds: 22,
              },
            ],
            recent_concepts: ["attention"],
            short_term_active: true,
            long_term_active: true,
            last_updated_at: new Date().toISOString(),
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      if (url.includes("/api/quiz/history")) {
        return new Response(
          JSON.stringify({ total_attempts: 0, average_accuracy: 0, recent_attempts: [] }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      return new Response("{}", { status: 200 });
    });

    render(<PersonalizeView />);

    await waitFor(() => {
      expect(screen.getByText("6 recorded events")).toBeInTheDocument();
    });

    expect(screen.getByText("Choose topics")).toBeInTheDocument();
    expect(screen.getByText("fashion")).toBeInTheDocument();
    expect(screen.getByText("signal +0.17")).toBeInTheDocument();
    expect(screen.getByText("4 interactions · 35s active reading")).toBeInTheDocument();

    const addInput = screen.getByLabelText("Custom interest");
    fireEvent.change(addInput, { target: { value: "Game Theory" } });
    expect(screen.getByRole("button", { name: /^Add$/i })).toBeEnabled();

    fetchMock.mockRestore();
  });

  it("persists guest learned interests and quiz recall via X-Curiosity-Session header even when cookies are blocked", async () => {
    const prefsRes = await getPreferences(
      new NextRequest("https://preview.example.com/api/preferences", {
        headers: { "x-forwarded-proto": "https" },
      })
    );
    const setCookie = prefsRes.headers.get("set-cookie") || "";
    expect(setCookie).toContain("SameSite=None");
    expect(setCookie).toContain("Secure");
    expect(setCookie).toContain("Partitioned");

    const sessionToken = prefsRes.headers.get("x-curiosity-session") || "";
    expect(sessionToken.startsWith("usr_")).toBe(true);

    // Send Discover + Knowledge interactions with ONLY the header token (zero cookies)
    const intRes = await postInteractions(
      new NextRequest("https://preview.example.com/api/interactions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-curiosity-session": sessionToken,
        },
        body: JSON.stringify({
          events: [
            {
              event_id: "evt_hdr_1",
              content_id: "cnt_hdr_1",
              concept_id: "black_holes",
              subject: "Physics",
              event_type: "dwell",
              active_ms: 24000,
              estimated_read_seconds: 30,
              word_count: 130,
              scroll_depth: 0.95,
              is_revisit: false,
            },
          ],
        }),
      })
    );
    expect((await intRes.json()).accepted).toBe(1);

    const summaryRes = await getPersonalization(
      new NextRequest("https://preview.example.com/api/personalization", {
        headers: { "x-curiosity-session": sessionToken },
      })
    );
    const summary = await summaryRes.json();
    expect(summary.interaction_count).toBe(1);
    expect(summary.learned_topics[0].topic).toBe("Physics");

    // Submit a quiz as the same guest using header only
    const quizRes = await submitQuizRoute(
      new NextRequest("https://preview.example.com/api/quiz/submit", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-curiosity-session": sessionToken,
        },
        body: JSON.stringify({
          submission_id: "qsub_hdr_1",
          quiz_id: "quiz_hdr_1",
          content_id: "car_hdr_1",
          topic: "How do black holes form?",
          subject: "Physics",
          difficulty: "intermediate",
          answers: [
            { question_id: "q1", selected_index: 1, correct_index: 1 },
            { question_id: "q2", selected_index: 0, correct_index: 0 },
            { question_id: "q3", selected_index: 2, correct_index: 0 },
            { question_id: "q4", selected_index: 3, correct_index: 3 },
          ],
        }),
      })
    );
    const quizJson = await quizRes.json();
    expect(quizJson.already_submitted).toBe(false);
    expect(quizJson.attempt.score).toBe(3);

    const histRes = await getQuizHistoryRoute(
      new NextRequest("https://preview.example.com/api/quiz/history", {
        headers: { "x-curiosity-session": sessionToken },
      })
    );
    const histJson = await histRes.json();
    expect(histJson.total_attempts).toBe(1);
    expect(histJson.average_accuracy).toBe(75);
  });

  it("builds 10 verified factual Knowledge cards from Wikipedia sections without generic boilerplate", () => {
    expect(buildSearchQueries("how do black holes form?")[0]).toBe("black holes");
    const sampleExtract = `
A black hole is an astronomical body so dense that its gravity prevents anything from escaping, including light. Albert Einstein's theory of general relativity predicts that a sufficiently compact mass can deform spacetime to form a black hole.
The boundary of no escape is called the event horizon, and its radius is proportional to the mass of the black hole.

== Formation ==
Stellar-mass black holes form when very massive stars collapse at the end of their life cycle after exhausting nuclear fuel. After a black hole has formed, it can grow by absorbing mass from its surroundings.
In 1916, Karl Schwarzschild found the first modern solution of general relativity characterizing a black hole.

== Observation ==
In 2019, the Event Horizon Telescope collaboration released the first direct image of the supermassive black hole in the galaxy Messier 87. Astronomers also detect black hole mergers through gravitational waves observed by LIGO since 2015.

== Properties ==
A black hole is characterized externally by only three classical properties: mass, electric charge, and angular momentum. Supermassive black holes can contain millions or billions of solar masses at galactic centers.

== References ==
This section should be ignored cleanly.
`;
    const parsed = parseWikipediaSections(sampleExtract);
    expect(parsed.sections.map((s) => s.heading)).toEqual([
      "Formation",
      "Observation",
      "Properties",
    ]);

    const carousel = buildVerifiedFactCarousel({
      carouselId: "car_wiki_test",
      topic: "How do black holes form?",
      subject: "Physics",
      difficulty: "intermediate",
      preferredLength: "balanced",
      language: "en",
      article: {
        pageId: 123,
        title: "Black hole",
        url: "https://en.wikipedia.org/wiki/Black_hole",
        language: "en",
        introSentences: parsed.introSentences,
        sections: parsed.sections,
        allSentences: [
          ...parsed.introSentences,
          ...parsed.sections.flatMap((s) => s.sentences),
        ],
        rawExcerpt: sampleExtract,
      },
      resolvePalette: () => "midnight_navy",
    });

    expect(carousel.pages).toHaveLength(10);
    const fullText = JSON.stringify(carousel.pages);
    expect(fullText).toContain("event horizon");
    expect(fullText).toContain("Schwarzschild");
    expect(fullText).toContain("Wikipedia");
    expect(fullText).not.toContain("city transit hub");
    expect(fullText).not.toContain("10x–100x");
  });

  it("supports non-English keyword extraction and sentence splitting across Hindi, Japanese, and Spanish", () => {
    expect(extractQueryKeywords("¿Cómo se forman los agujeros negros?")).toEqual(
      expect.arrayContaining(["agujeros", "negros"])
    );
    expect(extractQueryKeywords("कृष्ण विवर")).toEqual(["कृष्ण", "विवर"]);
    expect(extractQueryKeywords("ブラックホール")).toEqual(["ブラックホール"]);

    const hiSentences = splitFactualSentences(
      "कृष्ण विवर अंतरिक्ष में एक अत्यंत सघन क्षेत्र है जहाँ गुरुत्वाकर्षण बहुत प्रबल होता है। यहाँ से प्रकाश भी बाहर नहीं निकल सकता है।",
      "hi"
    );
    expect(hiSentences).toHaveLength(2);

    const jaSentences = splitFactualSentences(
      "ブラックホールは極めて強い重力を持つ天体です。光さえも脱出できない境界を事象の地平面と呼びます。",
      "ja"
    );
    expect(jaSentences).toHaveLength(2);
  });

  it("returns 6 unique localized featured topic boxes with no-store caching", async () => {
    const res = await getFeaturedTopics(new NextRequest("http://localhost/api/topics/featured"));
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toContain("no-store");
    const json = await res.json();
    expect(json.items).toHaveLength(6);
    const uniqueIds = new Set(json.items.map((item: { id: string }) => item.id));
    expect(uniqueIds.size).toBe(6);
  });
});
