import type {
  NoiseMetrics,
  NoiseMode,
  NoiseReductionOptions,
  ProcessingSpeed,
} from "./noise";

export interface NoiseSession {
  id: string;
  createdAt: string;
  source: "microphone" | "file";
  originalFileName?: string;
  options: NoiseReductionOptions;
  metrics: NoiseMetrics;
  durationSec: number;
  focusMode: "target-voice" | "conversation";
  mode: NoiseMode;
  processingSpeed: ProcessingSpeed;
  summaryText?: string;
  summaryLines?: string[];
  transcript?: string;
  englishScore?: {
    fluency: number;
    vocabulary: number;
    communication: number;
    overall: number;
    communicationLevel: string;
    communicationLevelLabel: string;
    communicationLevelDescription: string;
    feedback: string[];
    focusAreas: string[];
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
  downloadUrls?: {
    audio?: string;
    originalAudio?: string;
    cleanedAudio?: string;
    transcript?: string;
  };
}

const STORAGE_KEY = "echo-desk.noise-sessions.v1";

function canUseStorage() {
  return typeof window !== "undefined";
}

function createId() {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }
  return `noise-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

export function loadNoiseSessions() {
  if (!canUseStorage()) return [];

  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as NoiseSession[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveNoiseSessions(sessions: NoiseSession[]) {
  if (!canUseStorage()) return;
  window.localStorage.setItem(
    STORAGE_KEY,
    JSON.stringify(sessions.slice(0, 30)),
  );
}

export function appendNoiseSession(
  input: Omit<NoiseSession, "id" | "createdAt">,
) {
  const nextSession: NoiseSession = {
    id: createId(),
    createdAt: new Date().toISOString(),
    ...input,
  };

  const existing = loadNoiseSessions();
  const next = [nextSession, ...existing].slice(0, 30);
  saveNoiseSessions(next);
  return { nextSession, next };
}
