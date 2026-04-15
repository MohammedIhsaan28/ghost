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
}) {
  const summaryLines = session.summary.length
    ? session.summary.map((line) => `- ${line}`).join("\n")
    : "- No summary available";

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
    "",
    "## Transcript",
    formatTranscriptForDisplay(session.transcript) || session.transcript,
  ]
    .filter((line): line is string => line !== null)
    .join("\n");
}
