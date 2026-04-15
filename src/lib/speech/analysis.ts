import {
  buildTranscriptTitle,
  countTranscriptWords,
  normalizeTranscriptText,
} from "./text";

export interface EnglishScore {
  fluency: number;
  vocabulary: number;
  communication: number;
  overall: number;
  communicationLevel: string;
  communicationLevelLabel: string;
  communicationLevelDescription: string;
  feedback: string[];
  focusAreas: string[];
}

export interface ConversationScene {
  speakerCount: number;
  environment: string;
  mood: string;
  format: string;
  characters: string[];
  narrative: string;
  prompt: string;
}

export interface SpeechModelChainItem {
  name: string;
  role: string;
}

const FILLERS = [
  "um",
  "uh",
  "ah",
  "er",
  "erm",
  "like",
  "you know",
  "actually",
  "basically",
  "literally",
  "so",
];

const CONNECTORS = [
  "however",
  "therefore",
  "because",
  "moreover",
  "meanwhile",
  "although",
  "first",
  "second",
  "finally",
  "then",
  "also",
  "thus",
  "hence",
];

const ANIME_NAMES = [
  "Aoi",
  "Ren",
  "Hana",
  "Kaito",
  "Mika",
  "Yuna",
  "Sora",
  "Haru",
];

function clamp(value: number, minimum = 0, maximum = 1) {
  return Math.max(minimum, Math.min(maximum, value));
}

function tokenize(text: string) {
  return (text.match(/[A-Za-z']+/g) ?? []).map((word) => word.toLowerCase());
}

function splitSentences(text: string) {
  const normalized = normalizeTranscriptText(text);
  if (!normalized) return [];

  return normalized
    .split(/(?<=[.!?])\s+/)
    .map((sentence) => sentence.trim())
    .filter(Boolean);
}

function levelForScore(overall: number) {
  if (overall < 25) {
    return {
      communicationLevel: "A1",
      communicationLevelLabel: "Beginner",
      communicationLevelDescription: "Very limited communication control",
    };
  }

  if (overall < 45) {
    return {
      communicationLevel: "A2",
      communicationLevelLabel: "Elementary",
      communicationLevelDescription: "Basic ideas are understandable",
    };
  }

  if (overall < 60) {
    return {
      communicationLevel: "B1",
      communicationLevelLabel: "Intermediate",
      communicationLevelDescription: "Clear enough for everyday communication",
    };
  }

  if (overall < 75) {
    return {
      communicationLevel: "B2",
      communicationLevelLabel: "Upper-Intermediate",
      communicationLevelDescription: "Good control with only minor issues",
    };
  }

  if (overall < 88) {
    return {
      communicationLevel: "C1",
      communicationLevelLabel: "Advanced",
      communicationLevelDescription: "Strong and fluent communication",
    };
  }

  return {
    communicationLevel: "C2",
    communicationLevelLabel: "Proficient",
    communicationLevelDescription: "Highly accurate and polished communication",
  };
}

export function buildEnglishScore(
  transcript: string,
  durationSec = 0,
  pauseCount = 0,
): EnglishScore {
  const normalized = normalizeTranscriptText(transcript);
  const words = tokenize(normalized);
  const totalWords = words.length;

  if (totalWords === 0 || durationSec <= 0) {
    return {
      fluency: 0,
      vocabulary: 0,
      communication: 0,
      overall: 0,
      ...levelForScore(0),
      feedback: [
        "Speak a little longer so the system can measure pace and vocabulary.",
      ],
      focusAreas: [
        "Provide at least one complete sentence for a better score.",
      ],
    };
  }

  const uniqueWords = new Set(words).size;
  const fillerCount = FILLERS.reduce((count, filler) => {
    const pattern =
      filler === "you know"
        ? /\byou\s+know\b/gi
        : new RegExp(`\\b${filler}\\b`, "gi");
    const matches = normalized.match(pattern);
    return count + (matches?.length ?? 0);
  }, 0);

  const repetitionCount = words.reduce((count, word, index) => {
    if (index === 0) return count;
    return count + (word === words[index - 1] ? 1 : 0);
  }, 0);

  const sentenceCount = Math.max(1, splitSentences(normalized).length);
  const wpm = (totalWords / durationSec) * 60;
  const punctuationMarks = (normalized.match(/[.!?]/g) ?? []).length;
  const connectorCount = words.filter((word) =>
    CONNECTORS.includes(word),
  ).length;

  const paceScore =
    wpm >= 120 && wpm <= 160
      ? 1
      : wpm < 120
        ? clamp(wpm / 120)
        : wpm <= 180
          ? clamp(1 - ((wpm - 160) / 20) * 0.25)
          : clamp(0.75 - (wpm - 180) / 120);

  const fillerRatio = fillerCount / Math.max(1, totalWords);
  const repetitionRatio = repetitionCount / Math.max(1, totalWords);
  const pausePenalty = clamp(pauseCount / Math.max(1, sentenceCount * 2));
  const grammarScore = clamp((punctuationMarks / sentenceCount) * 0.18 + 0.82);
  const coherenceScore = clamp(
    0.55 * clamp(connectorCount / Math.max(1, sentenceCount - 1)) +
      0.45 * clamp(1 - repetitionRatio),
  );

  const fluency = Math.round(
    (0.38 * paceScore +
      0.24 * (1 - fillerRatio) +
      0.18 * (1 - repetitionRatio) +
      0.12 * grammarScore +
      0.08 * (1 - pausePenalty)) *
      100,
  );

  const lexicalDiversity = uniqueWords / totalWords;
  const averageWordLength =
    words.reduce((sum, word) => sum + word.length, 0) / totalWords;
  const vocabulary = Math.round(
    (0.65 * lexicalDiversity + 0.35 * clamp(averageWordLength / 8)) * 100,
  );

  const communication = Math.round(
    0.5 * fluency + 0.3 * (1 - fillerRatio) * 100 + 0.2 * coherenceScore * 100,
  );

  const overall = Math.round((fluency + vocabulary + communication) / 3);
  const level = levelForScore(overall);

  return {
    fluency,
    vocabulary,
    communication,
    overall,
    ...level,
    feedback: [
      `Pace sits around ${wpm.toFixed(0)} words per minute.`,
      fillerCount > 0
        ? `${fillerCount} filler phrase${fillerCount === 1 ? "" : "s"} were detected.`
        : "No filler phrases were detected.",
      `Lexical diversity is ${(lexicalDiversity * 100).toFixed(0)}%.`,
      pauseCount > 0
        ? `${pauseCount} pause window${pauseCount === 1 ? "" : "s"} were observed.`
        : "No pause windows were observed.",
    ],
    focusAreas: [
      fillerCount > 0
        ? "Trim filler words for cleaner delivery."
        : "Keep the current pace and sentence flow.",
      repetitionCount > 0
        ? "Reduce repeated words when the audio gets dense."
        : "Use short pauses to keep the rhythm natural.",
      connectorCount === 0
        ? "Add more linking words for stronger coherence."
        : "Maintain the current use of connectors.",
    ],
  };
}

function speakerCountForTranscript(transcript: string) {
  const normalized = normalizeTranscriptText(transcript).toLowerCase();
  const lengthWords = countTranscriptWords(normalized);

  if (lengthWords < 18) return 1;
  if (
    /\b(interview|interviewer|candidate|manager|team|meeting|discussion|question|answer)\b/.test(
      normalized,
    )
  ) {
    return 2;
  }
  if ((normalized.match(/\?/g) ?? []).length >= 2) return 2;
  if (lengthWords > 80) return 3;
  return 1;
}

function sceneMood(transcript: string) {
  const normalized = normalizeTranscriptText(transcript).toLowerCase();

  if (
    /\b(interview|candidate|hiring|resume|portfolio|role)\b/.test(normalized)
  ) {
    return {
      format: "interview",
      mood: "focused and professional",
      environment: "business interview room",
    };
  }

  if (
    /\b(team|project|deadline|meeting|stakeholder|roadmap)\b/.test(normalized)
  ) {
    return {
      format: "business discussion",
      mood: "collaborative and decisive",
      environment: "glass-walled strategy room",
    };
  }

  if (/\b(problem|issue|blocked|error|fix|unable)\b/.test(normalized)) {
    return {
      format: "problem-solving",
      mood: "tense but constructive",
      environment: "late-night control room",
    };
  }

  if (/\b(friend|hang out|party|joke|laugh)\b/.test(normalized)) {
    return {
      format: "casual conversation",
      mood: "warm and relaxed",
      environment: "sunlit lounge",
    };
  }

  return {
    format: "conversation",
    mood: "natural and thoughtful",
    environment: "quiet studio backdrop",
  };
}

export function buildConversationScene(transcript: string): ConversationScene {
  const speakerCount = speakerCountForTranscript(transcript);
  const mood = sceneMood(transcript);
  const characters = Array.from(
    { length: speakerCount },
    (_, index) => ANIME_NAMES[index % ANIME_NAMES.length],
  );
  const title = buildTranscriptTitle(transcript);

  return {
    speakerCount,
    environment: mood.environment,
    mood: mood.mood,
    format: mood.format,
    characters,
    narrative: `${speakerCount} anime-inspired character${speakerCount > 1 ? "s" : ""} speak in a ${mood.format} setup inside a ${mood.environment}.`,
    prompt: `${title} staged as a ${mood.format} with ${speakerCount} speaker${speakerCount > 1 ? "s" : ""}, ${mood.environment}, and a ${mood.mood} tone.`,
  };
}

export function getSpeechModelChain(asrModelId = "Xenova/whisper-small.en") {
  return [
    { name: "DeepFilterNet2", role: "Noise reduction" },
    { name: asrModelId, role: "Speech recognition" },
    { name: "sshleifer/distilbart-cnn-12-6", role: "Transcript summarization" },
  ] satisfies SpeechModelChainItem[];
}

export function formatSummaryLines(text: string) {
  const summary = normalizeTranscriptText(text);
  if (!summary) return [];

  return summary
    .split(/(?<=[.!?])\s+/)
    .map((sentence) => sentence.trim())
    .filter(Boolean)
    .slice(0, 4);
}
