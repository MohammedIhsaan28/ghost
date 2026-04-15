export const DEFAULT_SPEECH_BACKEND_URL =
  process.env.NEXT_PUBLIC_SPEECH_BACKEND_URL ?? "http://localhost:8000";

export interface BackendScores {
  fluency: number;
  vocabulary: number;
  communication: number;
  overall: number;
  communication_level: string;
  communication_level_label?: string;
  communication_level_description?: string;
  overall_feedback?: string;
  detailed_feedback?: Record<string, unknown>;
  metrics?: Record<string, unknown>;
  feedback?: string[];
}

export interface BackendUploadResponse {
  session_id: string;
  original_transcript: string;
  refined_transcript: string;
  summary?: string;
  summary_model?: string;
  models_used?: string[];
  duration_sec?: number;
  scores: BackendScores;
  score_history?: Array<Record<string, unknown>>;
  download_urls: {
    audio: string;
    original_audio: string;
    cleaned_audio: string;
    transcript: string;
  };
}

export interface BackendSummaryResponse {
  summary: string;
  model: string;
  source_word_count: number;
  summary_word_count: number;
}

function buildBackendUrl(pathname: string) {
  return new URL(pathname, DEFAULT_SPEECH_BACKEND_URL).toString();
}

export function resolveBackendUrl(pathname: string) {
  return buildBackendUrl(pathname);
}

function toAudioFile(blob: Blob, fileName: string) {
  return new File([blob], fileName, {
    type: blob.type || "audio/wav",
    lastModified: Date.now(),
  });
}

async function parseJsonResponse<T>(response: Response) {
  if (!response.ok) {
    const text = await response.text();
    throw new Error(text || `Request failed with ${response.status}`);
  }

  return (await response.json()) as T;
}

export async function uploadSpeechAsset(
  asset: Blob,
  fileName: string,
  customFilters: Record<string, string | null> = {},
) {
  const formData = new FormData();
  formData.append("file", toAudioFile(asset, fileName));
  formData.append("custom_filters", JSON.stringify(customFilters));

  const response = await fetch(buildBackendUrl("/upload"), {
    method: "POST",
    body: formData,
  });

  return parseJsonResponse<BackendUploadResponse>(response);
}

export async function summarizeSpeechTranscript(text: string) {
  const response = await fetch(buildBackendUrl("/summarize"), {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ text }),
  });

  return parseJsonResponse<BackendSummaryResponse>(response);
}

export function buildSpeechDownloadUrl(pathname: string) {
  return resolveBackendUrl(pathname);
}
