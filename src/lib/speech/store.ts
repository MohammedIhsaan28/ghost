import {
  buildTranscriptMarkdown,
  buildTranscriptTitle,
  countTranscriptWords,
  summarizeTranscript,
} from "./text";
import { DEFAULT_SPEECH_PREFERENCES, type SpeechModelId } from "./preferences";
import {
  buildConversationScene,
  buildEnglishScore,
  formatSummaryLines,
  getSpeechModelChain,
  type ConversationScene,
  type EnglishScore,
  type SpeechModelChainItem,
} from "./analysis";

export type TranscriptSource = "microphone" | "file";
export type TranscriptEngine = "local" | "browser" | "file";

export interface TranscriptAnalysis {
  summaryText: string;
  summaryLines: string[];
  englishScore: EnglishScore;
  scene: ConversationScene;
  modelChain: SpeechModelChainItem[];
  backendSessionId?: string;
  summaryModel?: string;
  durationSec?: number;
  downloadUrls?: {
    audio?: string;
    originalAudio?: string;
    cleanedAudio?: string;
    transcript?: string;
  };
}

export interface TranscriptSession {
  id: string;
  title: string;
  source: TranscriptSource;
  engine: TranscriptEngine;
  modelId: SpeechModelId;
  transcript: string;
  summary: string[];
  words: number;
  createdAt: string;
  fileName?: string;
  durationLabel?: string;
  analysis: TranscriptAnalysis;
}

const STORAGE_KEY = "echo-desk.sessions.v1";

function canUseStorage() {
  return typeof window !== "undefined";
}

function createSessionId() {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }

  return `session-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

export function createTranscriptSession(input: {
  transcript: string;
  source: TranscriptSource;
  engine: TranscriptEngine;
  modelId?: SpeechModelId;
  fileName?: string;
  durationLabel?: string;
  createdAt?: string;
  summaryText?: string;
  summaryLines?: string[];
  englishScore?: EnglishScore;
  scene?: ConversationScene;
  modelChain?: SpeechModelChainItem[];
  backendSessionId?: string;
  summaryModel?: string;
  durationSec?: number;
  downloadUrls?: TranscriptAnalysis["downloadUrls"];
}) {
  const transcript = input.transcript.trim();
  const modelId = input.modelId ?? DEFAULT_SPEECH_PREFERENCES.modelId;
  const summaryText = (input.summaryText ?? "").trim();
  const summaryLines =
    input.summaryLines ??
    (summaryText
      ? formatSummaryLines(summaryText)
      : summarizeTranscript(transcript));
  const durationSec = input.durationSec ?? 0;
  const englishScore =
    input.englishScore ?? buildEnglishScore(transcript, durationSec);
  const scene = input.scene ?? buildConversationScene(transcript);
  const modelChain = input.modelChain ?? getSpeechModelChain(modelId);

  return {
    id: createSessionId(),
    title: buildTranscriptTitle(transcript),
    source: input.source,
    engine: input.engine,
    modelId,
    transcript,
    summary: summaryLines,
    words: countTranscriptWords(transcript),
    createdAt: input.createdAt ?? new Date().toISOString(),
    fileName: input.fileName,
    durationLabel: input.durationLabel,
    analysis: {
      summaryText: summaryText || summaryLines.join(" "),
      summaryLines,
      englishScore,
      scene,
      modelChain,
      backendSessionId: input.backendSessionId,
      summaryModel: input.summaryModel,
      durationSec,
      downloadUrls: input.downloadUrls,
    },
  } satisfies TranscriptSession;
}

export function loadTranscriptSessions() {
  if (!canUseStorage()) return [];

  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];

    const parsed = JSON.parse(raw) as Array<Partial<TranscriptSession>>;
    if (!Array.isArray(parsed)) return [];

    const normalized = parsed
      .map((item) => {
        if (typeof item?.transcript !== "string") return null;

        const base = createTranscriptSession({
          transcript: item.transcript,
          source: item.source === "file" ? "file" : "microphone",
          engine:
            item.engine === "browser" || item.engine === "file"
              ? item.engine
              : "local",
          modelId: item.modelId,
          fileName: item.fileName,
          durationLabel: item.durationLabel,
          createdAt: item.createdAt,
          summaryText: item.analysis?.summaryText,
          summaryLines:
            item.analysis?.summaryLines ??
            (Array.isArray(item.summary) ? item.summary : undefined),
          englishScore: item.analysis?.englishScore,
          scene: item.analysis?.scene,
          modelChain: item.analysis?.modelChain,
          backendSessionId: item.analysis?.backendSessionId,
          summaryModel: item.analysis?.summaryModel,
          durationSec: item.analysis?.durationSec,
          downloadUrls: item.analysis?.downloadUrls,
        });

        return {
          ...base,
          id:
            typeof item.id === "string" && item.id.trim().length > 0
              ? item.id
              : base.id,
          title:
            typeof item.title === "string" && item.title.trim().length > 0
              ? item.title
              : base.title,
          words: typeof item.words === "number" ? item.words : base.words,
          createdAt:
            typeof item.createdAt === "string" &&
            item.createdAt.trim().length > 0
              ? item.createdAt
              : base.createdAt,
        } satisfies TranscriptSession;
      })
      .filter((item): item is TranscriptSession => item !== null);

    // Persist normalized sessions so legacy shape is migrated once.
    saveTranscriptSessions(normalized);
    return normalized;
  } catch {
    return [];
  }
}

export function saveTranscriptSessions(sessions: TranscriptSession[]) {
  if (!canUseStorage()) return;
  window.localStorage.setItem(
    STORAGE_KEY,
    JSON.stringify(sessions.slice(0, 20)),
  );
}

export function appendTranscriptSession(input: {
  transcript: string;
  source: TranscriptSource;
  engine: TranscriptEngine;
  modelId?: SpeechModelId;
  fileName?: string;
  durationLabel?: string;
}) {
  const nextSession = createTranscriptSession(input);
  const existing = loadTranscriptSessions();
  const nextSessions = [nextSession, ...existing].slice(0, 20);

  saveTranscriptSessions(nextSessions);
  return { nextSession, nextSessions };
}

export function exportTranscriptSessionMarkdown(session: TranscriptSession) {
  return buildTranscriptMarkdown(session);
}
