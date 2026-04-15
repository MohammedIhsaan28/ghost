import { DEFAULT_SPEECH_PREFERENCES, type SpeechModelId } from "./preferences";

type AsrPipeline = (
  audio: Float32Array,
  options?: object,
) => Promise<{ text?: string }>;

const pipelineCache = new Map<string, Promise<AsrPipeline>>();

export async function getAsrPipeline(
  modelId: SpeechModelId = DEFAULT_SPEECH_PREFERENCES.modelId,
) {
  const cachedPipeline = pipelineCache.get(modelId);
  if (cachedPipeline) return cachedPipeline;

  const { pipeline, env } = await import("@huggingface/transformers");
  env.allowLocalModels = false;
  env.useBrowserCache = true;

  const createdPipeline = pipeline("automatic-speech-recognition", modelId, {
    dtype: "fp32",
  }).then((value) => value as unknown as AsrPipeline);

  pipelineCache.set(modelId, createdPipeline);
  return createdPipeline;
}

export async function transcribeFloat32(
  audio: Float32Array,
  options?: {
    modelId?: SpeechModelId;
    chunkLengthS?: number;
    strideLengthS?: number;
  },
) {
  const asr = await getAsrPipeline(options?.modelId);
  const output = await asr(audio, {
    chunk_length_s: options?.chunkLengthS ?? 20,
    stride_length_s: options?.strideLengthS ?? 5,
  });

  return output.text?.trim() || "";
}
