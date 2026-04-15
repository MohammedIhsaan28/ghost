import { normalizeTranscriptText } from "./text";
import type { ConversationScene } from "./analysis";
import type { TranscriptSession } from "./store";

type SentimentLabel = "positive" | "neutral" | "negative";

type EnergyLabel = "low" | "medium" | "high";

export interface DialogueLine {
  id: string;
  speaker: string;
  text: string;
  sentiment: SentimentLabel;
  sentimentScore: number;
  energy: EnergyLabel;
}

export interface SummaryInsights {
  dialogue: DialogueLine[];
  overallSentiment: SentimentLabel;
  sentimentScore: number;
  environment: string;
  mode: string;
  mood: string;
  keyTopics: string[];
  conversationBeats: string[];
  riskSignals: string[];
  nextBestQuestion: string;
  responseBooster: string;
}

const POSITIVE_WORDS = new Set([
  "great",
  "good",
  "clear",
  "excellent",
  "strong",
  "confident",
  "improved",
  "success",
  "progress",
  "support",
  "collaborate",
  "ready",
  "effective",
  "helpful",
  "opportunity",
]);

const NEGATIVE_WORDS = new Set([
  "issue",
  "problem",
  "error",
  "risk",
  "blocked",
  "delay",
  "difficult",
  "hard",
  "weak",
  "unclear",
  "conflict",
  "stress",
  "fail",
  "failure",
  "concern",
]);

const STOPWORDS = new Set([
  "the",
  "and",
  "for",
  "with",
  "that",
  "this",
  "from",
  "have",
  "were",
  "your",
  "they",
  "their",
  "there",
  "about",
  "would",
  "could",
  "should",
  "into",
  "than",
  "when",
  "what",
  "where",
  "which",
  "while",
  "been",
  "them",
  "then",
  "just",
  "also",
  "because",
  "very",
]);

function toSentences(text: string) {
  const normalized = normalizeTranscriptText(text);
  if (!normalized) return [];

  return normalized
    .split(/(?<=[.!?])\s+/)
    .map((sentence) => sentence.trim())
    .filter(Boolean);
}

function scoreSentiment(text: string) {
  const words = (text.match(/[A-Za-z']+/g) ?? []).map((word) =>
    word.toLowerCase(),
  );
  if (words.length === 0) return 0;

  let score = 0;
  for (const word of words) {
    if (POSITIVE_WORDS.has(word)) score += 1;
    if (NEGATIVE_WORDS.has(word)) score -= 1;
  }

  return Math.max(-1, Math.min(1, score / Math.max(3, words.length * 0.2)));
}

function sentimentLabel(score: number): SentimentLabel {
  if (score > 0.2) return "positive";
  if (score < -0.2) return "negative";
  return "neutral";
}

function energyLabel(text: string): EnergyLabel {
  const exclamationCount = (text.match(/!/g) ?? []).length;
  const questionCount = (text.match(/\?/g) ?? []).length;
  const uppercaseCount = (text.match(/[A-Z]/g) ?? []).length;
  const signal = exclamationCount + questionCount + uppercaseCount * 0.05;

  if (signal > 2.4) return "high";
  if (signal > 1.1) return "medium";
  return "low";
}

function extractTopics(text: string) {
  const words = (text.match(/[A-Za-z']+/g) ?? []).map((word) =>
    word.toLowerCase(),
  );
  const counts = new Map<string, number>();

  for (const word of words) {
    if (word.length < 4 || STOPWORDS.has(word)) continue;
    counts.set(word, (counts.get(word) ?? 0) + 1);
  }

  return Array.from(counts.entries())
    .sort((left, right) => right[1] - left[1])
    .slice(0, 6)
    .map(([topic]) => topic);
}

function buildBeats(sentences: string[]) {
  if (sentences.length === 0) return [];

  const first = sentences[0] ?? "";
  const middle = sentences[Math.floor(sentences.length / 2)] ?? "";
  const last = sentences[sentences.length - 1] ?? "";

  return [
    `Opening: ${first}`,
    `Core discussion: ${middle}`,
    `Closing: ${last}`,
  ];
}

function buildRiskSignals(transcript: string) {
  const normalized = transcript.toLowerCase();
  const risks: string[] = [];

  if (/\b(issue|problem|delay|blocked|risk|concern)\b/.test(normalized)) {
    risks.push("Potential blockers or risks were explicitly mentioned.");
  }

  if ((transcript.match(/\?/g) ?? []).length >= 4) {
    risks.push("High question density suggests unresolved decisions.");
  }

  if (/\b(not sure|unclear|maybe|probably|guess)\b/.test(normalized)) {
    risks.push("Hesitation markers indicate uncertainty in key points.");
  }

  return risks.length > 0
    ? risks
    : ["No major communication risk signals detected."];
}

function buildNextQuestion(scene: ConversationScene, topics: string[]) {
  const primaryTopic = topics[0] ?? "the main decision";

  if (scene.format === "interview") {
    return `Can each speaker provide one concrete example that proves strength in ${primaryTopic}?`;
  }

  if (scene.format === "business discussion") {
    return `What is the single owner, deadline, and success metric for ${primaryTopic}?`;
  }

  if (scene.format === "problem-solving") {
    return `What is the smallest actionable step we can take today to reduce risk around ${primaryTopic}?`;
  }

  return `What is the clearest shared takeaway from this conversation about ${primaryTopic}?`;
}

function buildResponseBooster(scene: ConversationScene) {
  if (scene.format === "interview") {
    return "Use the STAR format: Situation, Task, Action, Result, and close with the measurable impact.";
  }

  if (scene.format === "business discussion") {
    return "State decisions in one line: owner + date + metric, then confirm alignment from all speakers.";
  }

  if (scene.format === "problem-solving") {
    return "Start with root cause, present two options, and commit to one next action by end of conversation.";
  }

  return "Summarize in 3 bullets: what happened, why it matters, and what happens next.";
}

function ensureCharacters(scene: ConversationScene) {
  if (scene.characters.length > 0) return scene.characters;
  return ["Aoi"];
}

export function buildSummaryInsights(
  session: TranscriptSession,
): SummaryInsights {
  const transcript = normalizeTranscriptText(session.transcript);
  const scene = session.analysis.scene;
  const characters = ensureCharacters(scene);
  const sentences = toSentences(transcript);

  const dialogue = (
    sentences.length > 0
      ? sentences
      : [transcript || "No transcript available."]
  )
    .map((sentence, index) => {
      const score = scoreSentiment(sentence);
      const speaker =
        scene.speakerCount > 1
          ? characters[index % characters.length]
          : characters[0];

      return {
        id: `${session.id}-${index}`,
        speaker,
        text: sentence,
        sentiment: sentimentLabel(score),
        sentimentScore: score,
        energy: energyLabel(sentence),
      } satisfies DialogueLine;
    })
    .filter((line) => line.text.length > 0);

  const globalScore = scoreSentiment(transcript);
  const topics = extractTopics(transcript);

  return {
    dialogue,
    overallSentiment: sentimentLabel(globalScore),
    sentimentScore: globalScore,
    environment: scene.environment,
    mode: scene.format,
    mood: scene.mood,
    keyTopics: topics,
    conversationBeats: buildBeats(sentences),
    riskSignals: buildRiskSignals(transcript),
    nextBestQuestion: buildNextQuestion(scene, topics),
    responseBooster: buildResponseBooster(scene),
  };
}
