export const SPEECH_MODELS = [
  {
    id: "Xenova/whisper-small.en",
    label: "Whisper Small",
    description: "Best balance of accuracy and speed for noisy speech.",
    recommended: true,
  },
  {
    id: "Xenova/whisper-base.en",
    label: "Whisper Base",
    description: "Lightweight fallback when you want lower latency.",
    recommended: false,
  },
] as const;

export type SpeechModelId = (typeof SPEECH_MODELS)[number]["id"];

export interface SpeechPreferences {
  modelId: SpeechModelId;
  smartCleanup: boolean;
}

const STORAGE_KEY = "echo-desk.preferences.v1";

export const DEFAULT_SPEECH_PREFERENCES: SpeechPreferences = {
  modelId: "Xenova/whisper-small.en",
  smartCleanup: true,
};

function canUseStorage() {
  return typeof window !== "undefined";
}

export function loadSpeechPreferences() {
  if (!canUseStorage()) return DEFAULT_SPEECH_PREFERENCES;

  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_SPEECH_PREFERENCES;

    const parsed = JSON.parse(raw) as Partial<SpeechPreferences>;

    return {
      modelId:
        SPEECH_MODELS.find((item) => item.id === parsed.modelId)?.id ??
        DEFAULT_SPEECH_PREFERENCES.modelId,
      smartCleanup:
        typeof parsed.smartCleanup === "boolean"
          ? parsed.smartCleanup
          : DEFAULT_SPEECH_PREFERENCES.smartCleanup,
    } satisfies SpeechPreferences;
  } catch {
    return DEFAULT_SPEECH_PREFERENCES;
  }
}

export function saveSpeechPreferences(preferences: SpeechPreferences) {
  if (!canUseStorage()) return;
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(preferences));
}
