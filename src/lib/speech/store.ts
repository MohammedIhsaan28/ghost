import {
  buildTranscriptMarkdown,
  buildTranscriptTitle,
  countTranscriptWords,
  summarizeTranscript,
} from "./text";
import { DEFAULT_SPEECH_PREFERENCES, type SpeechModelId } from "./preferences";

export type TranscriptSource = "microphone" | "file";
export type TranscriptEngine = "local" | "browser" | "file";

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
}) {
  const transcript = input.transcript.trim();
  const modelId = input.modelId ?? DEFAULT_SPEECH_PREFERENCES.modelId;

  return {
    id: createSessionId(),
    title: buildTranscriptTitle(transcript),
    source: input.source,
    engine: input.engine,
    modelId,
    transcript,
    summary: summarizeTranscript(transcript),
    words: countTranscriptWords(transcript),
    createdAt: input.createdAt ?? new Date().toISOString(),
    fileName: input.fileName,
    durationLabel: input.durationLabel,
  } satisfies TranscriptSession;
}

export function loadTranscriptSessions() {
  if (!canUseStorage()) return [];

  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];

    const parsed = JSON.parse(raw) as TranscriptSession[];
    return Array.isArray(parsed) ? parsed : [];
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
