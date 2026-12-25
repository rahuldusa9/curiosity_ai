import type { UserPreferences } from "@/schemas/content";
import type { ConceptNode, UserProfile } from "@/lib/server/store";

export interface RawInteractionInput {
  event_id: string;
  content_id: string;
  concept_id: string;
  subject: string;
  event_type: "impression" | "dwell" | "quick_skip" | "revisit" | "scroll_progress";
  active_ms: number;
  estimated_read_seconds: number;
  word_count: number;
  scroll_depth: number;
  is_revisit: boolean;
}

export function computeInteractionFeedback(ev: RawInteractionInput): {
  activeSeconds: number;
  feedbackScore: number;
} {
  const activeSeconds = Math.max(0, ev.active_ms / 1000);
  const estimatedSecs = Math.max(10, ev.estimated_read_seconds || 45);
  const scrollDepth = Math.max(0, Math.min(1, ev.scroll_depth || 0));
  const isRevisit = Boolean(ev.is_revisit) || ev.event_type === "revisit";
  const isQuickSkip =
    ev.event_type === "quick_skip" ||
    (activeSeconds < 2.2 && scrollDepth < 0.2 && !isRevisit);

  const normalizedTime = Math.min(4.0, activeSeconds / estimatedSecs);

  let feedback = 0;
  if (ev.event_type === "impression" && activeSeconds < 1.0) {
    feedback = 0;
  } else if (isQuickSkip) {
    feedback = -0.18;
  } else {
    let dwellComponent = Math.exp(-Math.pow(normalizedTime - 1.15, 2) / 1.4);
    if (normalizedTime < 0.25) {
      dwellComponent *= 0.35;
    }
    const depthComponent = 0.35 * scrollDepth;
    const revisitBonus = isRevisit ? 0.25 : 0;
    const raw = 0.55 * dwellComponent + depthComponent + revisitBonus;
    feedback = Math.max(-0.25, Math.min(1.0, raw));
  }

  return { activeSeconds, feedbackScore: feedback };
}

export function applyEventsToProfile(
  profile: UserProfile,
  events: RawInteractionInput[]
): UserProfile {
  const topicStats = { ...profile.topic_stats };
  const exposed = [...profile.exposed_concept_ids];
  const recentConcepts = [...profile.recent_concepts];
  let totalInteractions = profile.interaction_count;

  for (const ev of events) {
    const { activeSeconds, feedbackScore } = computeInteractionFeedback(ev);
    const cid = ev.concept_id;
    const subject = ev.subject || "General";

    if (!exposed.includes(cid)) {
      exposed.push(cid);
    }
    const existingIdx = recentConcepts.indexOf(cid);
    if (existingIdx !== -1) {
      recentConcepts.splice(existingIdx, 1);
    }
    recentConcepts.push(cid);

    const prev = topicStats[subject] || {
      score: 0,
      interaction_count: 0,
      total_active_seconds: 0,
    };
    topicStats[subject] = {
      interaction_count: prev.interaction_count + 1,
      total_active_seconds: Number((prev.total_active_seconds + activeSeconds).toFixed(2)),
      score: Number((0.75 * prev.score + 0.25 * feedbackScore).toFixed(4)),
    };
    totalInteractions += 1;
  }

  return {
    ...profile,
    topic_stats: topicStats,
    exposed_concept_ids: exposed.slice(-300),
    recent_concepts: recentConcepts.slice(-30),
    interaction_count: totalInteractions,
    short_term_active: totalInteractions > 0,
    long_term_active: totalInteractions >= 3,
    last_interaction_at: new Date().toISOString(),
  };
}

export function applyQuizSignalToProfile(
  profile: UserProfile,
  subject: string,
  accuracyPercent: number
): UserProfile {
  const cleanSubject = (subject || "").trim();
  if (!cleanSubject || cleanSubject.toLowerCase() === "general knowledge") {
    return profile;
  }
  const prev = profile.topic_stats[cleanSubject] || {
    score: 0,
    interaction_count: 0,
    total_active_seconds: 0,
  };
  const signal = accuracyPercent >= 75 ? 0.65 : accuracyPercent >= 50 ? 0.35 : 0.1;
  const topicStats = {
    ...profile.topic_stats,
    [cleanSubject]: {
      interaction_count: prev.interaction_count + 1,
      total_active_seconds: Number((prev.total_active_seconds + 20).toFixed(2)),
      score: Number((0.7 * prev.score + 0.3 * signal).toFixed(4)),
    },
  };
  return {
    ...profile,
    topic_stats: topicStats,
    interaction_count: profile.interaction_count + 1,
    short_term_active: true,
    long_term_active: profile.interaction_count + 1 >= 3,
    last_interaction_at: new Date().toISOString(),
  };
}

export function selectDiverseConcepts(
  concepts: ConceptNode[],
  preferences: UserPreferences,
  profile: UserProfile,
  limit: number
): ConceptNode[] {
  const excludedSubjects = new Set(preferences.excluded_subjects.map((s) => s.toLowerCase()));
  const explicit = preferences.explicit_interests.map((s) => s.toLowerCase());
  const weights: Record<string, number> = {};
  for (const [k, v] of Object.entries(preferences.subject_weights)) {
    weights[k.toLowerCase()] = v;
  }

  const recentSet = new Set(profile.recent_concepts.slice(-12));
  let candidates = concepts.filter(
    (c) => !excludedSubjects.has(c.subject.toLowerCase()) && !recentSet.has(c.concept_id)
  );
  if (candidates.length < limit) {
    candidates = concepts.filter((c) => !excludedSubjects.has(c.subject.toLowerCase()));
  }
  if (candidates.length === 0) {
    candidates = [...concepts];
  }

  const diffMap: Record<string, number> = { beginner: 0, intermediate: 1, advanced: 2 };
  const userDiff = diffMap[preferences.complexity] ?? 1;

  const scored = candidates.map((c) => {
    const subjLower = c.subject.toLowerCase();
    const explicitMatch = explicit.some(
      (tag) =>
        subjLower === tag ||
        c.name.toLowerCase().includes(tag) ||
        c.description.toLowerCase().includes(tag)
    )
      ? 1.0
      : 0.0;
    const topicAffinity = preferences.personalization_enabled
      ? Math.max(-0.6, Math.min(1.0, profile.topic_stats[c.subject]?.score ?? 0))
      : 0;
    const novelty = profile.exposed_concept_ids.includes(c.concept_id) ? 0.35 : 1.0;
    const diffDist = Math.abs(userDiff - (diffMap[c.difficulty] ?? 1));
    const diffSuitability = diffDist === 0 ? 1.0 : diffDist === 1 ? 0.65 : 0.25;
    const weight = weights[subjLower] ?? 1.0;
    const jitter = Math.random() * 0.08;

    const score =
      (0.35 * explicitMatch +
        0.38 * topicAffinity +
        0.15 * novelty +
        0.12 * diffSuitability +
        jitter) *
      Math.max(0.25, Math.min(2.0, weight));

    return { concept: c, score, isStrongMatch: explicitMatch > 0 || topicAffinity > 0.12 };
  });

  scored.sort((a, b) => b.score - a.score);

  const picked: ConceptNode[] = [];
  const subjectCounts = new Map<string, number>();
  for (const item of scored) {
    if (picked.length >= limit) break;
    const count = subjectCounts.get(item.concept.subject) ?? 0;
    const cap = item.isStrongMatch ? 2 : 1;
    if (count < cap) {
      picked.push(item.concept);
      subjectCounts.set(item.concept.subject, count + 1);
    }
  }
  for (const item of scored) {
    if (picked.length >= limit) break;
    if (!picked.some((p) => p.concept_id === item.concept.concept_id)) {
      picked.push(item.concept);
    }
  }
  return picked.slice(0, limit);
}
