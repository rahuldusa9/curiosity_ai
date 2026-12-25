import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { HomeLandingView } from "@/components/home/HomeLandingView";
import { useAppStore } from "@/stores/useAppStore";

vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(),
}));

describe("HomeLandingView", () => {
  beforeEach(() => {
    useAppStore.getState().resetClientState();
    useAppStore.getState().setSession("usr_home_test", {
      explicit_interests: [],
      excluded_subjects: [],
      subject_weights: {},
      complexity: "intermediate",
      preferred_length: "balanced",
      language: "en",
      personalization_enabled: true,
      onboarding_completed: false,
    });
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it("renders top search bar, previous searches, 6 fresh topic boxes, Explore more link to /discover, and omits removed marketing sections", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const url = typeof input === "string" ? input : input.toString();
      if (url.includes("/api/topics/featured")) {
        return new Response(
          JSON.stringify({
            language: "en",
            items: Array.from({ length: 6 }, (_, idx) => ({
              id: `topic_${idx + 1}`,
              subject: ["Physics", "AI", "Biology", "History", "Mathematics", "Economics"][idx],
              title: `Fresh Topic ${idx + 1}`,
              excerpt: `Verified explanation excerpt for topic ${idx + 1}.`,
              topicQuery: `Topic ${idx + 1}`,
              gradientClass: "from-[#EDE6FA] via-[#F4EFFC] to-[#FFFDF9]",
              borderClass: "border-[#8875B9]/25",
              accent: "#6D59A2",
              illustration: "physics",
            })),
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      if (url.includes("/api/knowledge")) {
        return new Response(
          JSON.stringify({
            items: [
              {
                carousel_id: "car_prev_1",
                topic: "How Black Holes Form",
                subject: "Physics",
                difficulty: "intermediate",
                created_at: new Date().toISOString(),
              },
            ],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      if (url.includes("/api/quiz/history")) {
        return new Response(
          JSON.stringify({ total_attempts: 0, average_accuracy: 0, topics_quizzed: 0, recent_attempts: [] }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      return new Response("{}", { status: 200 });
    });

    render(<HomeLandingView />);

    // Top search bar (magnifying glass sits inside right-aligned submit button)
    const searchInput = screen.getByRole("textbox", { name: /Search any topic or question/i });
    expect(searchInput).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^Search$/i })).toBeInTheDocument();

    // 6 fresh topic boxes render, while search popup stays hidden until typing
    await waitFor(() => {
      expect(screen.getByText("Fresh Topic 1")).toBeInTheDocument();
      expect(screen.getByText("Fresh Topic 6")).toBeInTheDocument();
    });
    expect(screen.queryByText("Previous searches")).not.toBeInTheDocument();

    // Typing opens the popup showing matching previous searches
    fireEvent.change(searchInput, { target: { value: "black" } });
    await waitFor(() => {
      expect(screen.getByText("Previous searches")).toBeInTheDocument();
      expect(screen.getByText("How Black Holes Form")).toBeInTheDocument();
    });

    // Explore more button navigates to /discover
    expect(screen.getByRole("link", { name: /Explore more/i })).toHaveAttribute("href", "/discover");

    // Removed old marketing hero & footer text must NOT be rendered
    expect(screen.queryByText(/Discover something worth knowing\./i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Three spaces, one rhythm/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Built for calm, deliberate attention/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/10 core disciplines/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Start Discovering/i)).not.toBeInTheDocument();

    fetchMock.mockRestore();
  });
});
