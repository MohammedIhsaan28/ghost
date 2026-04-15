export function normalizeTranscriptText(text: string) {
  return text.replace(/\s+/g, " ").trim();
}

export function countTranscriptWords(text: string) {
  const normalized = normalizeTranscriptText(text);
  if (!normalized) return 0;
  return normalized.split(/\s+/).filter(Boolean).length;
}

function splitSentences(text: string) {
  const normalized = normalizeTranscriptText(text);
  if (!normalized) return [];

  const sentences = normalized
    .split(/(?<=[.!?])\s+/)
    .map((sentence) => sentence.trim())
    .filter(Boolean);

  return sentences.length > 0 ? sentences : [normalized];
}

export function buildTranscriptTitle(text: string) {
  const normalized = normalizeTranscriptText(text);
  if (!normalized) return "Untitled session";

  const firstSentence = splitSentences(normalized)[0] ?? normalized;
  const maxLength = 64;

  if (firstSentence.length <= maxLength) return firstSentence;

  const shortened = firstSentence.slice(0, maxLength).trim();
  return `${shortened.replace(/[,.!?;:-]+$/, "")}...`;
}

export function summarizeTranscript(text: string) {
  const sentences = splitSentences(text).slice(0, 4);
  return sentences.map((sentence) => {
    const cleaned = sentence.replace(/\s+/g, " ").trim();
    return cleaned.endsWith(".") ||
      cleaned.endsWith("!") ||
      cleaned.endsWith("?")
      ? cleaned
      : `${cleaned}.`;
  });
}

export function formatTranscriptForDisplay(text: string) {
  const sentences = splitSentences(text);
  if (sentences.length === 0) return "";

  const groupedLines: string[] = [];
  for (let index = 0; index < sentences.length; index += 2) {
    groupedLines.push(sentences.slice(index, index + 2).join(" "));
  }

  return groupedLines.join("\n\n");
}

export function buildTranscriptMarkdown(session: {
  title: string;
  transcript: string;
  summary: string[];
  createdAt: string;
  source: string;
  engine: string;
  modelId: string;
  fileName?: string;
  words: number;
  analysis?: {
    summaryText?: string;
    summaryLines?: string[];
    englishScore?: {
      fluency: number;
      vocabulary: number;
      communication: number;
      overall: number;
      communicationLevel: string;
      communicationLevelLabel: string;
      communicationLevelDescription: string;
      feedback?: string[];
      focusAreas?: string[];
    };
    scene?: {
      speakerCount: number;
      environment: string;
      mood: string;
      format: string;
      characters: string[];
      narrative: string;
      prompt: string;
    };
    modelChain?: Array<{ name: string; role: string }>;
  };
}) {
  const summaryLines = session.summary.length
    ? session.summary.map((line) => `- ${line}`).join("\n")
    : "- No summary available";
  const analysis = session.analysis;
  const englishScore = analysis?.englishScore;
  const scene = analysis?.scene;
  const modelChain = analysis?.modelChain ?? [];
  const modelChainLines = modelChain.length
    ? modelChain.map((item) => `- ${item.role}: ${item.name}`).join("\n")
    : "- No model chain captured";

  return [
    `# ${session.title}`,
    "",
    `- Source: ${session.source}`,
    `- Engine: ${session.engine}`,
    `- Model: ${session.modelId}`,
    `- Words: ${session.words}`,
    `- Time: ${new Date(session.createdAt).toLocaleString()}`,
    session.fileName ? `- File: ${session.fileName}` : null,
    "",
    "## Summary",
    summaryLines,
    analysis?.summaryText ? "" : null,
    analysis?.summaryText ? analysis.summaryText : null,
    englishScore
      ? [
          "",
          "## English Score",
          `- Fluency: ${englishScore.fluency}/100`,
          `- Vocabulary: ${englishScore.vocabulary}/100`,
          `- Communication: ${englishScore.communication}/100`,
          `- Overall: ${englishScore.overall}/100`,
          `- Level: ${englishScore.communicationLevel} (${englishScore.communicationLevelLabel})`,
          `- Description: ${englishScore.communicationLevelDescription}`,
          ...(englishScore.feedback?.length
            ? englishScore.feedback.map((line) => `- ${line}`)
            : []),
          ...(englishScore.focusAreas?.length
            ? englishScore.focusAreas.map((line) => `- ${line}`)
            : []),
        ].join("\n")
      : null,
    scene
      ? [
          "",
          "## Character Scene",
          `- Speakers: ${scene.speakerCount}`,
          `- Format: ${scene.format}`,
          `- Mood: ${scene.mood}`,
          `- Environment: ${scene.environment}`,
          `- Cast: ${scene.characters.join(", ")}`,
          `- Narrative: ${scene.narrative}`,
          `- Prompt: ${scene.prompt}`,
        ].join("\n")
      : null,
    "",
    "## Model Chain",
    modelChainLines,
    "",
    "## Transcript",
    formatTranscriptForDisplay(session.transcript) || session.transcript,
  ]
    .filter((line): line is string => line !== null)
    .join("\n");
}
