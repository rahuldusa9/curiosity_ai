"use client";

let sharedAudioCtx: AudioContext | null = null;
let cachedCuteVoice: SpeechSynthesisVoice | null = null;
let voiceListenerRegistered = false;

const PREFERRED_CUTE_VOICE_PATTERNS = [
  /microsoft\s+ana/i,
  /microsoft\s+aria/i,
  /microsoft\s+jenny/i,
  /google\s+us\s+english/i,
  /google\s+uk\s+english\s+female/i,
  /\bsamantha\b/i,
  /\bava\b/i,
  /\ballison\b/i,
  /\bnicky\b/i,
  /\bzira\b/i,
  /\bkaren\b/i,
  /\bmoira\b/i,
  /\btessa\b/i,
  /\bvictoria\b/i,
  /\bfiona\b/i,
  /\bsandy\b/i,
  /\bshelley\b/i,
  /\bolivia\b/i,
  /\bemma\b/i,
  /\bmia\b/i,
  /\bserena\b/i,
  /female/i,
  /natural/i,
];

const AVOID_DEEP_MALE_PATTERNS = [
  /\bmale\b/i,
  /\bdavid\b/i,
  /\bmark\b/i,
  /\balex\b/i,
  /\bdaniel\b/i,
  /\bfred\b/i,
  /\bgeorge\b/i,
  /\bjames\b/i,
  /\bryan\b/i,
  /\brichard\b/i,
  /\barthur\b/i,
  /\boliver\b/i,
  /\balbert\b/i,
  /\bralph\b/i,
  /\bjorge\b/i,
  /\bbruce\b/i,
  /\bjunior\b/i,
  /\btrinoids\b/i,
  /\bwhisper\b/i,
  /\bzarvox\b/i,
  /\bgrandpa\b/i,
  /\brock[o]?\b/i,
  /\beddy\b/i,
  /\breed\b/i,
  /\bgordon\b/i,
  /\baaron\b/i,
];

function scoreVoiceForLanguage(voice: SpeechSynthesisVoice, targetLang: string): number {
  const voiceLang = (voice.lang || "").toLowerCase();
  const baseLang = targetLang.trim().toLowerCase().slice(0, 2) || "en";
  if (!voiceLang.startsWith(baseLang)) return -1000;

  const name = voice.name || "";
  let score = 0;

  if (baseLang === "en") {
    if (voiceLang === "en-us" || voiceLang === "en_us") score += 12;
    else if (voiceLang === "en-gb" || voiceLang === "en-au" || voiceLang === "en-ca") score += 8;
    else score += 4;
  } else {
    score += 10;
  }

  if (voice.localService === false) {
    // Cloud/neural voices typically sound smoother & less robotic than legacy offline voices
    score += 10;
  }

  for (let i = 0; i < PREFERRED_CUTE_VOICE_PATTERNS.length; i++) {
    if (PREFERRED_CUTE_VOICE_PATTERNS[i].test(name)) {
      score += 80 - i * 2;
      break;
    }
  }

  if (AVOID_DEEP_MALE_PATTERNS.some((re) => re.test(name))) {
    score -= 120;
  }

  return score;
}

const BCP47_MAP: Record<string, string> = {
  en: "en-US",
  es: "es-ES",
  fr: "fr-FR",
  de: "de-DE",
  hi: "hi-IN",
  ja: "ja-JP",
};

export function selectCuteVoiceForLanguage(targetLang = "en"): SpeechSynthesisVoice | null {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return null;
  try {
    if (!voiceListenerRegistered && typeof window.speechSynthesis.addEventListener === "function") {
      voiceListenerRegistered = true;
      window.speechSynthesis.addEventListener("voiceschanged", () => {
        cachedCuteVoice = null;
      });
    }
    const baseLang = targetLang.trim().toLowerCase().slice(0, 2) || "en";
    if (baseLang === "en" && cachedCuteVoice) return cachedCuteVoice;

    const voices = window.speechSynthesis.getVoices();
    if (!voices || voices.length === 0) return null;

    const ranked = voices
      .map((v) => ({ voice: v, score: scoreVoiceForLanguage(v, baseLang) }))
      .filter((entry) => entry.score > -500)
      .sort((a, b) => b.score - a.score);

    if (ranked.length > 0) {
      if (baseLang === "en") cachedCuteVoice = ranked[0].voice;
      return ranked[0].voice;
    }
  } catch {
    // Ignore browser speech voice discovery errors
  }
  return null;
}

export function selectCuteEnglishVoice(): SpeechSynthesisVoice | null {
  return selectCuteVoiceForLanguage("en");
}

function getAudioContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return null;
  if (!sharedAudioCtx) {
    try {
      sharedAudioCtx = new AudioCtx();
    } catch {
      return null;
    }
  }
  if (sharedAudioCtx.state === "suspended") {
    sharedAudioCtx.resume().catch(() => {
      // Ignore autoplay lock errors
    });
  }
  return sharedAudioCtx;
}

function playSoftTone(frequencies: number[], stepDurationSec: number, gainPeak: number) {
  const ctx = getAudioContext();
  if (!ctx) return;

  try {
    const start = ctx.currentTime;
    frequencies.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const noteStart = start + idx * stepDurationSec;
      const noteEnd = noteStart + stepDurationSec * 1.45;

      osc.type = "triangle";
      osc.frequency.setValueAtTime(freq, noteStart);

      gain.gain.setValueAtTime(0.0001, noteStart);
      gain.gain.exponentialRampToValueAtTime(gainPeak, noteStart + 0.018);
      gain.gain.exponentialRampToValueAtTime(0.0001, noteEnd);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(noteStart);
      osc.stop(noteEnd + 0.02);
    });
  } catch {
    // Audio playback is optional and non-fatal
  }
}

export function cancelQuizSpeech(): void {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
  try {
    window.speechSynthesis.cancel();
  } catch {
    // Ignore speech synthesis errors
  }
}

export type CurioVoiceMood = "cheerful" | "gentle" | "curious";

export function speakCurioLine(
  text: string,
  enabled: boolean,
  mood: CurioVoiceMood = "cheerful",
  language = "en"
): void {
  if (!enabled || !text.trim()) return;
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return;

  try {
    const baseLang = language.trim().toLowerCase().slice(0, 2) || "en";
    const fallbackBcp47 = BCP47_MAP[baseLang] || "en-US";
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    const chosenVoice = selectCuteVoiceForLanguage(baseLang);
    if (chosenVoice) {
      utterance.voice = chosenVoice;
      utterance.lang = chosenVoice.lang || fallbackBcp47;
    } else {
      utterance.lang = fallbackBcp47;
    }

    const isLikelyFemaleOrSoft =
      chosenVoice &&
      PREFERRED_CUTE_VOICE_PATTERNS.some((re) => re.test(chosenVoice.name || "")) &&
      !AVOID_DEEP_MALE_PATTERNS.some((re) => re.test(chosenVoice.name || ""));

    // Warm, youthful, bright pitch (higher lift if device fallback voice is neutral/deep)
    const basePitch = isLikelyFemaleOrSoft ? 1.24 : 1.38;
    utterance.pitch =
      mood === "cheerful" ? Math.min(1.48, basePitch + 0.06) : mood === "curious" ? basePitch + 0.03 : basePitch;
    utterance.rate = mood === "cheerful" ? 1.09 : 1.04;
    utterance.volume = 0.82;

    window.speechSynthesis.speak(utterance);
  } catch {
    // Speech synthesis is optional and non-fatal
  }
}

export function playQuizFeedbackAudio(
  isCorrect: boolean,
  enabled: boolean,
  customLine?: string,
  language = "en"
): void {
  if (!enabled) return;
  if (isCorrect) {
    // Playful marimba-like bright triad chime (E5 -> G#5 -> B5)
    playSoftTone([659.25, 830.61, 987.77], 0.075, 0.065);
    speakCurioLine(customLine || "Yay! You got it right!", true, "cheerful", language);
  } else {
    // Soft encouraging pastel chime (F4 -> E4), gentle and warm
    playSoftTone([349.23, 329.63], 0.11, 0.045);
    speakCurioLine(
      customLine || "Ooh, not quite! Let's see why together!",
      true,
      "gentle",
      language
    );
  }
}

export function playQuizCelebrationAudio(
  enabled: boolean,
  message?: string,
  language = "en"
): void {
  if (!enabled) return;
  playSoftTone([523.25, 659.25, 783.99, 1046.5], 0.075, 0.065);
  speakCurioLine(message || "Woohoo! That was so fun!", true, "cheerful", language);
}
