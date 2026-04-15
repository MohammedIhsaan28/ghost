export interface NoiseReductionOptions {
  lowCutHz: number;
  highCutHz: number;
  gateStrength: number;
  noiseFloor: number;
  estimatedVoices: number;
  focusStrength: number;
  mode: NoiseMode;
  processingSpeed: ProcessingSpeed;
}

export interface NoiseMetrics {
  snrGainDb: number;
  peakReductionPercent: number;
  rawPeak: number;
  cleanedPeak: number;
}

export type NoiseMode = "voice-isolation" | "music-removal" | "conversation";
export type ProcessingSpeed = "fast" | "quality";

export const DEFAULT_NOISE_OPTIONS: NoiseReductionOptions = {
  lowCutHz: 90,
  highCutHz: 7600,
  gateStrength: 0.65,
  noiseFloor: 0.014,
  estimatedVoices: 1,
  focusStrength: 0.8,
  mode: "voice-isolation",
  processingSpeed: "fast",
};

function clamp(value: number, min: number, max: number) {
  return Math.max(min, Math.min(max, value));
}

function removeDcOffset(samples: Float32Array) {
  if (samples.length === 0) return new Float32Array();

  let sum = 0;
  for (let index = 0; index < samples.length; index += 1) {
    sum += samples[index];
  }

  const mean = sum / samples.length;
  const output = new Float32Array(samples.length);
  for (let index = 0; index < samples.length; index += 1) {
    output[index] = samples[index] - mean;
  }

  return output;
}

function normalizePeak(samples: Float32Array, targetPeak: number) {
  let peak = 0;
  for (let index = 0; index < samples.length; index += 1) {
    peak = Math.max(peak, Math.abs(samples[index]));
  }

  if (peak <= 0) return samples.slice();

  const scale = clamp(targetPeak / peak, 0.75, 4);
  const output = new Float32Array(samples.length);
  for (let index = 0; index < samples.length; index += 1) {
    output[index] = samples[index] * scale;
  }

  return output;
}

function applyHighPass(
  samples: Float32Array,
  sampleRate: number,
  cutoffHz: number,
) {
  const output = new Float32Array(samples.length);
  const rc = 1 / (2 * Math.PI * cutoffHz);
  const dt = 1 / sampleRate;
  const alpha = rc / (rc + dt);

  output[0] = samples[0];

  for (let index = 1; index < samples.length; index += 1) {
    output[index] =
      alpha * (output[index - 1] + samples[index] - samples[index - 1]);
  }

  return output;
}

function applyLowPass(
  samples: Float32Array,
  sampleRate: number,
  cutoffHz: number,
) {
  const output = new Float32Array(samples.length);
  const rc = 1 / (2 * Math.PI * cutoffHz);
  const dt = 1 / sampleRate;
  const alpha = dt / (rc + dt);

  output[0] = samples[0];

  for (let index = 1; index < samples.length; index += 1) {
    output[index] =
      output[index - 1] + alpha * (samples[index] - output[index - 1]);
  }

  return output;
}

function applyAdaptiveGate(
  samples: Float32Array,
  noiseFloor: number,
  gateStrength: number,
) {
  const output = new Float32Array(samples.length);
  const floor = clamp(noiseFloor, 0.001, 0.08);
  const strength = clamp(gateStrength, 0.1, 0.95);
  const windowSize = 320;

  for (let index = 0; index < samples.length; index += 1) {
    const start = Math.max(0, index - windowSize);
    let sum = 0;
    const count = index - start + 1;

    for (let inner = start; inner <= index; inner += 1) {
      const value = samples[inner];
      sum += value * value;
    }

    const rms = Math.sqrt(sum / count);
    const sample = samples[index];

    if (rms < floor) {
      output[index] = sample * (1 - strength);
    } else {
      output[index] = sample;
    }
  }

  return output;
}

function applySoftLimiter(samples: Float32Array) {
  const output = new Float32Array(samples.length);

  for (let index = 0; index < samples.length; index += 1) {
    output[index] = Math.tanh(samples[index] * 1.2) / 1.2;
  }

  return output;
}

function applyBandFocus(
  samples: Float32Array,
  sampleRate: number,
  mode: NoiseMode,
) {
  const lowCut = mode === "music-removal" ? 150 : 110;
  const highCut = mode === "music-removal" ? 5800 : 6800;
  const lowPassed = applyHighPass(samples, sampleRate, lowCut);
  const focused = applyLowPass(lowPassed, sampleRate, highCut);
  const output = new Float32Array(samples.length);
  const mix =
    mode === "conversation" ? 0.88 : mode === "music-removal" ? 0.74 : 0.82;

  for (let index = 0; index < samples.length; index += 1) {
    output[index] = samples[index] * (1 - mix) + focused[index] * mix;
  }

  return output;
}

function applyTransientPreserve(samples: Float32Array, mode: NoiseMode) {
  const output = new Float32Array(samples.length);
  const strength = mode === "music-removal" ? 0.9 : 0.72;
  output[0] = samples[0];

  for (let index = 1; index < samples.length; index += 1) {
    const delta = samples[index] - samples[index - 1];
    output[index] = samples[index] + delta * strength * 0.14;
  }

  return output;
}

function applyQuickVoiceIsolation(
  samples: Float32Array,
  sampleRate: number,
  mode: NoiseMode,
  estimatedVoices: number,
  focusStrength: number,
) {
  const baseFrames = mode === "music-removal" ? 0.022 : 0.03;
  const frameSize = Math.max(256, Math.round(sampleRate * baseFrames));
  const hopSize = Math.max(128, Math.round(frameSize * 0.6));
  const frameCount = Math.max(
    1,
    Math.ceil((samples.length - frameSize) / hopSize) + 1,
  );
  const frameEnergy = new Float32Array(frameCount);
  const output = new Float32Array(samples.length);
  const focus = clamp(focusStrength, 0.15, 0.98);
  const voiceFactor = clamp(estimatedVoices, 1, 8);

  for (let frameIndex = 0; frameIndex < frameCount; frameIndex += 1) {
    const start = frameIndex * hopSize;
    const end = Math.min(samples.length, start + frameSize);
    let energySum = 0;

    for (let index = start; index < end; index += 1) {
      const value = samples[index];
      energySum += value * value;
    }

    const energy = Math.sqrt(energySum / Math.max(1, end - start));
    frameEnergy[frameIndex] = energy;
  }

  const sorted = Array.from(frameEnergy).sort((left, right) => left - right);
  const noiseIndex = Math.max(0, Math.floor(sorted.length * 0.3));
  const speechIndex = Math.max(
    noiseIndex,
    Math.floor(sorted.length * (0.62 + voiceFactor * 0.02)),
  );
  const noiseAnchor = sorted[noiseIndex] || 0.0001;
  const speechAnchor =
    sorted[Math.min(sorted.length - 1, speechIndex)] || noiseAnchor;
  const threshold = Math.max(
    noiseAnchor * (1.7 + voiceFactor * 0.16),
    speechAnchor * (0.68 + focus * 0.12),
  );

  for (let frameIndex = 0; frameIndex < frameCount; frameIndex += 1) {
    const start = frameIndex * hopSize;
    const end = Math.min(samples.length, start + frameSize);
    const energy = frameEnergy[frameIndex];
    const dominance = clamp(energy / (threshold + 1e-7), 0, 1);
    const gain = clamp(
      energy >= threshold ? 1 : 1 - focus * (1 - dominance),
      0.08,
      1,
    );

    for (let index = start; index < end; index += 1) {
      const progress = (index - start) / Math.max(1, end - start);
      const interpolatedGain = gain * (0.72 + progress * 0.28);
      output[index] = samples[index] * interpolatedGain;
    }
  }

  return output;
}

function applyVoiceFocus(
  samples: Float32Array,
  sampleRate: number,
  estimatedVoices: number,
  focusStrength: number,
) {
  const frameSize = Math.max(256, Math.round(sampleRate * 0.03));
  const hopSize = Math.max(128, Math.round(frameSize / 2));
  const frameCount = Math.max(
    1,
    Math.ceil((samples.length - frameSize) / hopSize) + 1,
  );
  const frameEnergy = new Float32Array(frameCount);
  const frameGain = new Float32Array(frameCount);
  const output = new Float32Array(samples.length);
  const focus = clamp(focusStrength, 0.15, 0.98);
  const voiceFactor = clamp(estimatedVoices, 1, 8);

  for (let frameIndex = 0; frameIndex < frameCount; frameIndex += 1) {
    const start = frameIndex * hopSize;
    const end = Math.min(samples.length, start + frameSize);

    let energySum = 0;
    let peak = 0;

    for (let index = start; index < end; index += 1) {
      const value = samples[index];
      energySum += value * value;
      peak = Math.max(peak, Math.abs(value));
    }

    const energy = Math.sqrt(energySum / Math.max(1, end - start));
    frameEnergy[frameIndex] = energy + peak * 0.15;
  }

  const sorted = Array.from(frameEnergy).sort((left, right) => left - right);
  const noiseIndex = Math.max(0, Math.floor(sorted.length * 0.28));
  const anchorIndex = Math.max(
    0,
    Math.floor(sorted.length * (0.58 + voiceFactor * 0.03)),
  );
  const noiseAnchor = sorted[noiseIndex] || 0.0001;
  const speechAnchor =
    sorted[Math.min(sorted.length - 1, anchorIndex)] || noiseAnchor;
  const isolationThreshold = Math.max(
    noiseAnchor * (1.8 + voiceFactor * 0.16),
    speechAnchor * (0.72 + focus * 0.15),
  );

  for (let frameIndex = 0; frameIndex < frameCount; frameIndex += 1) {
    const start = frameIndex * hopSize;
    const end = Math.min(samples.length, start + frameSize);
    const energy = frameEnergy[frameIndex];

    let gain;
    if (energy >= isolationThreshold) {
      gain = 1;
    } else {
      const dominance = clamp(energy / (isolationThreshold + 1e-7), 0, 1);
      gain = 1 - focus * (1 - dominance);
    }

    frameGain[frameIndex] = clamp(gain, 0.08, 1);

    for (let index = start; index < end; index += 1) {
      const progress = (index - start) / Math.max(1, end - start);
      const previousGain =
        frameGain[Math.max(0, frameIndex - 1)] ?? frameGain[frameIndex];
      const nextGain =
        frameGain[Math.min(frameCount - 1, frameIndex + 1)] ??
        frameGain[frameIndex];
      const interpolatedGain =
        previousGain * (1 - progress) * 0.35 +
        frameGain[frameIndex] * 0.45 +
        nextGain * progress * 0.2;
      output[index] = samples[index] * interpolatedGain;
    }
  }

  return output;
}

export function reduceNoiseFloat32(
  input: Float32Array,
  sampleRate: number,
  options: NoiseReductionOptions = DEFAULT_NOISE_OPTIONS,
) {
  const mode = options.mode || "voice-isolation";
  const processingSpeed = options.processingSpeed || "fast";
  const voices = clamp(Math.round(options.estimatedVoices || 1), 1, 8);
  const focusStrength = clamp(options.focusStrength || 0.8, 0.15, 0.98);
  const centered = normalizePeak(removeDcOffset(input), 0.92);
  const lowCutHz = clamp(
    options.lowCutHz + (mode === "music-removal" ? 40 : 0) + (voices - 1) * 6,
    60,
    260,
  );
  const highCutHz = clamp(
    options.highCutHz -
      (mode === "music-removal" ? 700 : 0) -
      (voices - 1) * 120,
    3200,
    9200,
  );
  const adjustedGate = clamp(
    options.gateStrength +
      (mode === "music-removal" ? 0.12 : 0) +
      (voices - 1) * 0.07,
    0.15,
    0.97,
  );
  const adjustedFloor = clamp(
    options.noiseFloor +
      (mode === "music-removal" ? 0.004 : 0) +
      (voices - 1) * 0.003,
    0.002,
    0.08,
  );

  const highPassed = applyHighPass(centered, sampleRate, lowCutHz);
  const lowPassed = applyLowPass(highPassed, sampleRate, highCutHz);
  const bandFocused = applyBandFocus(lowPassed, sampleRate, mode);
  const gated = applyAdaptiveGate(bandFocused, adjustedFloor, adjustedGate);
  const focused =
    processingSpeed === "fast"
      ? applyQuickVoiceIsolation(gated, sampleRate, mode, voices, focusStrength)
      : applyVoiceFocus(gated, sampleRate, voices, focusStrength);
  const refined =
    processingSpeed === "quality"
      ? applyAdaptiveGate(
          focused,
          adjustedFloor * 0.82,
          clamp(adjustedGate + 0.06, 0.15, 0.97),
        )
      : focused;
  const transient = applyTransientPreserve(refined, mode);
  return applySoftLimiter(
    normalizePeak(transient, processingSpeed === "quality" ? 0.96 : 0.92),
  );
}

function calculateRms(samples: Float32Array) {
  if (samples.length === 0) return 0;
  let sum = 0;
  for (let index = 0; index < samples.length; index += 1) {
    sum += samples[index] * samples[index];
  }
  return Math.sqrt(sum / samples.length);
}

function calculatePeak(samples: Float32Array) {
  let peak = 0;
  for (let index = 0; index < samples.length; index += 1) {
    peak = Math.max(peak, Math.abs(samples[index]));
  }
  return peak;
}

export function estimateNoiseMetrics(
  raw: Float32Array,
  cleaned: Float32Array,
): NoiseMetrics {
  const rawRms = calculateRms(raw);
  const cleanRms = calculateRms(cleaned);
  const rawPeak = calculatePeak(raw);
  const cleanedPeak = calculatePeak(cleaned);

  const snrGainDb = 20 * Math.log10((cleanRms + 1e-7) / (rawRms + 1e-7));
  const peakReductionPercent =
    rawPeak > 0 ? ((rawPeak - cleanedPeak) / rawPeak) * 100 : 0;

  return {
    snrGainDb,
    peakReductionPercent,
    rawPeak,
    cleanedPeak,
  };
}

export function encodeWavFromFloat32(
  samples: Float32Array,
  sampleRate: number,
) {
  const bytesPerSample = 2;
  const blockAlign = bytesPerSample;
  const buffer = new ArrayBuffer(44 + samples.length * bytesPerSample);
  const view = new DataView(buffer);

  function writeString(offset: number, value: string) {
    for (let index = 0; index < value.length; index += 1) {
      view.setUint8(offset + index, value.charCodeAt(index));
    }
  }

  writeString(0, "RIFF");
  view.setUint32(4, 36 + samples.length * bytesPerSample, true);
  writeString(8, "WAVE");
  writeString(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * blockAlign, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, 16, true);
  writeString(36, "data");
  view.setUint32(40, samples.length * bytesPerSample, true);

  let offset = 44;
  for (let index = 0; index < samples.length; index += 1) {
    const value = clamp(samples[index], -1, 1);
    view.setInt16(offset, value < 0 ? value * 0x8000 : value * 0x7fff, true);
    offset += bytesPerSample;
  }

  return new Blob([buffer], { type: "audio/wav" });
}
