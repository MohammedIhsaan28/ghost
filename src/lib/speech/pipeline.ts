import {
  buildConversationScene,
  formatSummaryLines,
  getSpeechModelChain,
  type ConversationScene,
  type EnglishScore,
  type SpeechModelChainItem,
} from "./analysis";
import {
  buildSpeechDownloadUrl,
  uploadSpeechAsset,
  type BackendUploadResponse,
} from "./backend";
import { type SpeechModelId } from "./preferences";

export interface ProcessedSpeechAsset {
  response: BackendUploadResponse;
  transcript: string;
  summaryText: string;
  summaryLines: string[];
  englishScore: EnglishScore;
  scene: ConversationScene;
  modelChain: SpeechModelChainItem[];
  downloadUrls: {
    audio: string;
    originalAudio: string;
    cleanedAudio: string;
    transcript: string;
  };
}

function mapBackendScoreToEnglishScore(
  response: BackendUploadResponse,
): EnglishScore {
  const scores = response.scores;
  const summary = scores.communication_level_description ?? "";
  const feedback = Array.isArray(scores.feedback) ? scores.feedback : [];

  return {
    fluency: Math.round(scores.fluency ?? 0),
    vocabulary: Math.round(scores.vocabulary ?? 0),
    communication: Math.round(scores.communication ?? 0),
    overall: Math.round(scores.overall ?? 0),
    communicationLevel: scores.communication_level ?? "A1",
    communicationLevelLabel:
      scores.communication_level_label ??
      scores.communication_level ??
      "Beginner",
    communicationLevelDescription:
      summary || "Speech quality analysis completed.",
    feedback,
    focusAreas: [
      feedback[0] ?? "Review the transcript for clearer phrasing.",
      feedback[1] ?? "Use the summary as a concise review point.",
      feedback[2] ?? "Use the model chain to compare pipeline quality.",
    ],
  };
}

export async function processSpeechAsset(
  asset: Blob,
  fileName: string,
  options?: {
    modelId?: SpeechModelId;
    customFilters?: Record<string, string | null>;
  },
): Promise<ProcessedSpeechAsset> {
  const response = await uploadSpeechAsset(
    asset,
    fileName,
    options?.customFilters ?? {},
  );
  const transcript = (
    response.refined_transcript ||
    response.original_transcript ||
    ""
  ).trim();
  const summaryText = (response.summary || transcript || "").trim();
  const summaryLines = formatSummaryLines(summaryText || transcript);
  const englishScore = mapBackendScoreToEnglishScore(response);
  const scene = buildConversationScene(transcript);
  const modelChain = response.models_used?.length
    ? response.models_used.map((name) => ({ name, role: "Pipeline model" }))
    : getSpeechModelChain(options?.modelId);

  return {
    response,
    transcript,
    summaryText,
    summaryLines,
    englishScore,
    scene,
    modelChain,
    downloadUrls: {
      audio: buildSpeechDownloadUrl(response.download_urls.audio),
      originalAudio: buildSpeechDownloadUrl(
        response.download_urls.original_audio,
      ),
      cleanedAudio: buildSpeechDownloadUrl(
        response.download_urls.cleaned_audio,
      ),
      transcript: buildSpeechDownloadUrl(response.download_urls.transcript),
    },
  };
}
