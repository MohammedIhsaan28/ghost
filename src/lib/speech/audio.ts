export async function decodeToMonoFloat32(
  arrayBuffer: ArrayBuffer,
  sampleRate = 16000,
  smartCleanup = true,
) {
  const audioCtx = new AudioContext({ sampleRate });
  const decoded = await audioCtx.decodeAudioData(arrayBuffer.slice(0));
  const channel = decoded.getChannelData(0);
  const audio = smartCleanup
    ? prepareAudioForTranscription(new Float32Array(channel))
    : normalizeAudioSamples(new Float32Array(channel));

  await audioCtx.close();
  return audio;
}

export function normalizeAudioSamples(audio: Float32Array) {
  let peak = 0;

  for (let index = 0; index < audio.length; index += 1) {
    const magnitude = Math.abs(audio[index]);
    if (magnitude > peak) peak = magnitude;
  }

  if (peak === 0) return audio;

  const gain = 0.95 / peak;
  const normalized = new Float32Array(audio.length);

  for (let index = 0; index < audio.length; index += 1) {
    const scaled = audio[index] * gain;
    normalized[index] = Math.max(-1, Math.min(1, scaled));
  }

  return normalized;
}

export function trimSilence(audio: Float32Array, threshold = 0.012) {
  let start = 0;
  let end = audio.length - 1;

  while (start < audio.length && Math.abs(audio[start]) < threshold) {
    start += 1;
  }

  while (end > start && Math.abs(audio[end]) < threshold) {
    end -= 1;
  }

  if (start >= end) return audio;

  return audio.slice(start, end + 1);
}

export function prepareAudioForTranscription(audio: Float32Array) {
  const normalized = normalizeAudioSamples(audio);
  const trimmed = trimSilence(normalized);

  return trimmed.length > 0 ? trimmed : normalized;
}

export function readDuration(file: File) {
  return `${(file.size / (1024 * 1024)).toFixed(2)} MB`;
}

export function micErrorMessage(errorCode: string) {
  switch (errorCode) {
    case "network":
      return "Browser speech service unavailable. Switching to local Whisper capture mode.";
    case "not-allowed":
    case "service-not-allowed":
      return "Microphone permission is blocked. Allow access in browser settings.";
    case "audio-capture":
      return "No microphone input detected. Check your recording device.";
    case "no-speech":
      return "No speech detected. Try speaking louder and closer to microphone.";
    default:
      return `Microphone error: ${errorCode}`;
  }
}
