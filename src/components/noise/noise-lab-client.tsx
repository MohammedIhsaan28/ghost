"use client";

import { ChangeEvent, useEffect, useMemo, useRef, useState } from "react";
import {
  AudioLines,
  Download,
  Loader2,
  Mic,
  MicOff,
  SlidersHorizontal,
  Upload,
  Waves,
} from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { MotionPage, MotionSection } from "@/components/ui/motion";
import { decodeToMonoFloat32, readDuration } from "@/lib/speech/audio";
import {
  DEFAULT_NOISE_OPTIONS,
  encodeWavFromFloat32,
  estimateNoiseMetrics,
  reduceNoiseFloat32,
  type NoiseMetrics,
  type NoiseMode,
  type NoiseReductionOptions,
  type ProcessingSpeed,
} from "@/lib/speech/noise";
import { appendNoiseSession } from "@/lib/speech/noise-store";

const MODE_LABELS: Record<NoiseMode, string> = {
  "voice-isolation": "Voice Isolation",
  "music-removal": "Music Removal",
  conversation: "Conversation Cleanup",
};

const SPEED_LABELS: Record<ProcessingSpeed, string> = {
  fast: "Fast",
  quality: "Quality",
};

function formatSigned(value: number) {
  const rounded = value.toFixed(2);
  return value >= 0 ? `+${rounded}` : rounded;
}

export function NoiseLabClient() {
  const [options, setOptions] = useState<NoiseReductionOptions>(
    DEFAULT_NOISE_OPTIONS,
  );
  const [sourceName, setSourceName] = useState("No source selected");
  const [busyState, setBusyState] = useState<
    "idle" | "processing" | "recording"
  >("idle");
  const [rawUrl, setRawUrl] = useState<string>("");
  const [cleanUrl, setCleanUrl] = useState<string>("");
  const [metrics, setMetrics] = useState<NoiseMetrics | null>(null);
  const [durationSec, setDurationSec] = useState(0);
  const [errorText, setErrorText] = useState("");

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaChunksRef = useRef<Blob[]>([]);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const rawUrlRef = useRef<string>("");
  const cleanUrlRef = useRef<string>("");

  const controlsDisabled = busyState !== "idle";
  const hasOutput = Boolean(cleanUrl);
  const focusMode =
    options.estimatedVoices > 1 ? "conversation" : "target-voice";

  const noveltyIdeas = useMemo(
    () => [
      "Contextual Ambient Memory: learns local room profile for future denoise presets.",
      "Auto A/B Confidence Strip: predicts clarity gain with live calibration visuals.",
      "Narrative Exporter: turns cleaned audio into markdown + timeline packets.",
      "Cross-Session Noise Signature Atlas: compares recurring environmental noise patterns.",
    ],
    [],
  );

  function revokeAudioUrls() {
    if (rawUrlRef.current) URL.revokeObjectURL(rawUrlRef.current);
    if (cleanUrlRef.current) URL.revokeObjectURL(cleanUrlRef.current);
    rawUrlRef.current = "";
    cleanUrlRef.current = "";
  }

  useEffect(() => {
    return () => {
      revokeAudioUrls();
      mediaStreamRef.current?.getTracks().forEach((track) => track.stop());
    };
  }, []);

  async function buildOutputs(
    blob: Blob,
    origin: "microphone" | "file",
    originalFileName?: string,
  ) {
    setBusyState("processing");
    setErrorText("");

    try {
      const rawBuffer = await blob.arrayBuffer();
      const rawAudio = await decodeToMonoFloat32(rawBuffer, 16000, false);
      const cleanedAudio = reduceNoiseFloat32(rawAudio, 16000, options);

      const nextMetrics = estimateNoiseMetrics(rawAudio, cleanedAudio);
      const rawBlob = encodeWavFromFloat32(rawAudio, 16000);
      const denoisedBlob = encodeWavFromFloat32(cleanedAudio, 16000);

      revokeAudioUrls();

      const nextRawUrl = URL.createObjectURL(rawBlob);
      const nextCleanUrl = URL.createObjectURL(denoisedBlob);
      rawUrlRef.current = nextRawUrl;
      cleanUrlRef.current = nextCleanUrl;

      setRawUrl(nextRawUrl);
      setCleanUrl(nextCleanUrl);
      setMetrics(nextMetrics);
      setDurationSec(cleanedAudio.length / 16000);

      appendNoiseSession({
        source: origin,
        originalFileName,
        options,
        metrics: nextMetrics,
        durationSec: cleanedAudio.length / 16000,
        focusMode,
        mode: options.mode,
        processingSpeed: options.processingSpeed,
      });
    } catch (error) {
      setErrorText(
        error instanceof Error
          ? `Noise reduction failed: ${error.message}`
          : "Noise reduction failed.",
      );
    } finally {
      setBusyState("idle");
    }
  }

  async function onUpload(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;

    setSourceName(`${file.name} (${readDuration(file)})`);
    await buildOutputs(file, "file", file.name);
  }

  async function startMicCapture() {
    if (
      !navigator.mediaDevices?.getUserMedia ||
      typeof MediaRecorder === "undefined"
    ) {
      setErrorText("Microphone recording is not supported in this browser.");
      return;
    }

    if (mediaRecorderRef.current?.state === "recording") return;

    setErrorText("");

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;

      const recorder = new MediaRecorder(stream);
      mediaRecorderRef.current = recorder;
      mediaChunksRef.current = [];

      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          mediaChunksRef.current.push(event.data);
        }
      };

      recorder.onstop = () => {
        const chunks = mediaChunksRef.current;
        mediaChunksRef.current = [];

        const blob = new Blob(chunks, { type: "audio/webm" });
        mediaStreamRef.current?.getTracks().forEach((track) => track.stop());
        mediaStreamRef.current = null;
        mediaRecorderRef.current = null;

        if (blob.size > 0) {
          setSourceName("Microphone capture");
          void buildOutputs(blob, "microphone");
        } else {
          setBusyState("idle");
        }
      };

      recorder.start();
      setBusyState("recording");
    } catch (error) {
      setErrorText(
        error instanceof Error
          ? `Unable to start microphone: ${error.message}`
          : "Unable to start microphone.",
      );
    }
  }

  function stopMicCapture() {
    if (mediaRecorderRef.current?.state === "recording") {
      mediaRecorderRef.current.stop();
    }
  }

  function downloadAudio(url: string, prefix: string) {
    if (!url) return;

    const link = document.createElement("a");
    link.href = url;
    link.download = `${prefix}-${Date.now()}.wav`;
    document.body.appendChild(link);
    link.click();
    link.remove();
  }

  return (
    <MotionPage>
      <div className="mx-auto grid w-[min(1180px,94vw)] gap-5 py-6">
        <MotionSection>
          <Card>
            <CardHeader>
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="success">Noise Lab</Badge>
                <Badge variant="warning">One-shot mic + file</Badge>
                <Badge variant="default">Denoised WAV export</Badge>
                <Badge variant="default">Music removal mode</Badge>
              </div>
              <CardTitle className="mt-2 text-3xl sm:text-4xl">
                Remove music, isolate the voice, and export clean audio.
              </CardTitle>
              <CardDescription>
                Process one microphone capture or one file at a time, preview
                original and cleaned audio, and download both WAV files
                instantly.
              </CardDescription>
            </CardHeader>
          </Card>
        </MotionSection>

        <MotionSection delay={0.06}>
          <section className="grid gap-5 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>Input Source</CardTitle>
                <CardDescription>{sourceName}</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="flex flex-wrap gap-2">
                  <Button
                    onClick={
                      busyState === "recording"
                        ? stopMicCapture
                        : startMicCapture
                    }
                    variant={
                      busyState === "recording" ? "destructive" : "default"
                    }
                    disabled={busyState === "processing"}
                  >
                    {busyState === "recording" ? (
                      <>
                        <MicOff className="mr-2 h-4 w-4" /> Stop Recording
                      </>
                    ) : (
                      <>
                        <Mic className="mr-2 h-4 w-4" /> Record Once
                      </>
                    )}
                  </Button>

                  <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-dashed border-(--accent-alt)/45 bg-[#eaf8f5] px-4 py-2 text-sm font-semibold text-[#145850]">
                    <Upload className="h-4 w-4" />
                    <span>Upload Audio</span>
                    <input
                      type="file"
                      accept="audio/*"
                      className="hidden"
                      onChange={onUpload}
                      disabled={controlsDisabled}
                    />
                  </label>
                </div>

                <div className="rounded-xl border border-(--stroke) bg-[#fbf8f2] p-4 text-sm text-(--muted)">
                  {busyState === "processing" ? (
                    <div className="flex items-center gap-2">
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Running voice-isolation and export pipeline...
                    </div>
                  ) : busyState === "recording" ? (
                    <div className="flex items-center gap-2">
                      <Waves className="h-4 w-4" />
                      Recording live audio now. Click stop when ready.
                    </div>
                  ) : (
                    "Capture or upload audio to generate cleaned and original tracks."
                  )}
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>
                  <span className="inline-flex items-center gap-2">
                    <SlidersHorizontal className="h-4 w-4" />
                    Voice Isolation Controls
                  </span>
                </CardTitle>
                <CardDescription>
                  Tune voice focus, room count, and the removal style.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="space-y-1 text-sm">
                    <span className="text-(--muted)">
                      Estimated voices in room
                    </span>
                    <input
                      type="range"
                      min={1}
                      max={6}
                      step={1}
                      value={options.estimatedVoices}
                      onChange={(event) =>
                        setOptions((current) => ({
                          ...current,
                          estimatedVoices: Number(event.target.value),
                        }))
                      }
                      disabled={controlsDisabled}
                      className="w-full"
                    />
                    <p>{options.estimatedVoices} voice(s)</p>
                  </label>

                  <label className="space-y-1 text-sm">
                    <span className="text-(--muted)">Target voice focus</span>
                    <input
                      type="range"
                      min={0.2}
                      max={0.98}
                      step={0.02}
                      value={options.focusStrength}
                      onChange={(event) =>
                        setOptions((current) => ({
                          ...current,
                          focusStrength: Number(event.target.value),
                        }))
                      }
                      disabled={controlsDisabled}
                      className="w-full"
                    />
                    <p>{Math.round(options.focusStrength * 100)}%</p>
                  </label>

                  <label className="space-y-1 text-sm">
                    <span className="text-(--muted)">Mode</span>
                    <select
                      value={options.mode}
                      onChange={(event) =>
                        setOptions((current) => ({
                          ...current,
                          mode: event.target.value as NoiseMode,
                        }))
                      }
                      disabled={controlsDisabled}
                      className="w-full rounded-xl border border-(--stroke) bg-[#fbf8f2] px-3 py-2 text-sm"
                    >
                      <option value="voice-isolation">Voice isolation</option>
                      <option value="music-removal">Music removal</option>
                      <option value="conversation">Conversation cleanup</option>
                    </select>
                  </label>

                  <label className="space-y-1 text-sm">
                    <span className="text-(--muted)">Speed</span>
                    <select
                      value={options.processingSpeed}
                      onChange={(event) =>
                        setOptions((current) => ({
                          ...current,
                          processingSpeed: event.target
                            .value as ProcessingSpeed,
                        }))
                      }
                      disabled={controlsDisabled}
                      className="w-full rounded-xl border border-(--stroke) bg-[#fbf8f2] px-3 py-2 text-sm"
                    >
                      <option value="fast">Fast</option>
                      <option value="quality">Quality</option>
                    </select>
                  </label>
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="space-y-1 text-sm">
                    <span className="text-(--muted)">Low cut (Hz)</span>
                    <input
                      type="range"
                      min={40}
                      max={220}
                      value={options.lowCutHz}
                      onChange={(event) =>
                        setOptions((current) => ({
                          ...current,
                          lowCutHz: Number(event.target.value),
                        }))
                      }
                      disabled={controlsDisabled}
                      className="w-full"
                    />
                    <p>{options.lowCutHz}</p>
                  </label>

                  <label className="space-y-1 text-sm">
                    <span className="text-(--muted)">High cut (Hz)</span>
                    <input
                      type="range"
                      min={4000}
                      max={10000}
                      step={100}
                      value={options.highCutHz}
                      onChange={(event) =>
                        setOptions((current) => ({
                          ...current,
                          highCutHz: Number(event.target.value),
                        }))
                      }
                      disabled={controlsDisabled}
                      className="w-full"
                    />
                    <p>{options.highCutHz}</p>
                  </label>

                  <label className="space-y-1 text-sm">
                    <span className="text-(--muted)">Gate strength</span>
                    <input
                      type="range"
                      min={0.2}
                      max={0.95}
                      step={0.05}
                      value={options.gateStrength}
                      onChange={(event) =>
                        setOptions((current) => ({
                          ...current,
                          gateStrength: Number(event.target.value),
                        }))
                      }
                      disabled={controlsDisabled}
                      className="w-full"
                    />
                    <p>{options.gateStrength.toFixed(2)}</p>
                  </label>

                  <label className="space-y-1 text-sm">
                    <span className="text-(--muted)">Noise floor</span>
                    <input
                      type="range"
                      min={0.004}
                      max={0.05}
                      step={0.002}
                      value={options.noiseFloor}
                      onChange={(event) =>
                        setOptions((current) => ({
                          ...current,
                          noiseFloor: Number(event.target.value),
                        }))
                      }
                      disabled={controlsDisabled}
                      className="w-full"
                    />
                    <p>{options.noiseFloor.toFixed(3)}</p>
                  </label>
                </div>

                <div className="rounded-xl border border-(--stroke) bg-[#fbf8f2] p-3 text-sm text-(--muted)">
                  Active mode:{" "}
                  <span className="font-semibold text-foreground">
                    {MODE_LABELS[options.mode]}
                  </span>{" "}
                  • Speed:{" "}
                  <span className="font-semibold text-foreground">
                    {SPEED_LABELS[options.processingSpeed]}
                  </span>
                </div>
              </CardContent>
            </Card>
          </section>
        </MotionSection>

        <MotionSection delay={0.12}>
          <section className="grid gap-5 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle className="inline-flex items-center gap-2">
                  <AudioLines className="h-5 w-5" /> Original Audio
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                {rawUrl ? (
                  <audio controls src={rawUrl} className="w-full" />
                ) : (
                  <p className="text-sm text-(--muted)">
                    Original preview appears after capture.
                  </p>
                )}

                <Button
                  variant="secondary"
                  onClick={() => downloadAudio(rawUrl, "original")}
                  disabled={!rawUrl}
                >
                  <Download className="mr-2 h-4 w-4" /> Download original WAV
                </Button>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="inline-flex items-center gap-2">
                  <Waves className="h-5 w-5" /> Reduced-Noise Audio
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                {cleanUrl ? (
                  <audio controls src={cleanUrl} className="w-full" />
                ) : (
                  <p className="text-sm text-(--muted)">
                    Denoised preview appears after processing.
                  </p>
                )}

                <Button
                  variant="secondary"
                  onClick={() => downloadAudio(cleanUrl, "cleaned")}
                  disabled={!hasOutput}
                >
                  <Download className="mr-2 h-4 w-4" /> Download cleaned WAV
                </Button>
              </CardContent>
            </Card>
          </section>
        </MotionSection>

        <MotionSection delay={0.18}>
          <section className="grid gap-5 lg:grid-cols-[1.15fr_0.85fr]">
            <Card>
              <CardHeader>
                <CardTitle>Quality Snapshot</CardTitle>
                <CardDescription>
                  Instant metrics for your last voice-isolation run.
                </CardDescription>
              </CardHeader>
              <CardContent className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <div className="rounded-xl border border-(--stroke) bg-[#fbf8f2] p-3">
                  <p className="text-xs text-(--muted)">SNR gain (dB)</p>
                  <p className="text-xl font-semibold">
                    {metrics ? formatSigned(metrics.snrGainDb) : "-"}
                  </p>
                </div>
                <div className="rounded-xl border border-(--stroke) bg-[#fbf8f2] p-3">
                  <p className="text-xs text-(--muted)">Peak reduction</p>
                  <p className="text-xl font-semibold">
                    {metrics
                      ? `${metrics.peakReductionPercent.toFixed(1)}%`
                      : "-"}
                  </p>
                </div>
                <div className="rounded-xl border border-(--stroke) bg-[#fbf8f2] p-3">
                  <p className="text-xs text-(--muted)">Duration</p>
                  <p className="text-xl font-semibold">
                    {durationSec.toFixed(1)}s
                  </p>
                </div>
                <div className="rounded-xl border border-(--stroke) bg-[#fbf8f2] p-3">
                  <p className="text-xs text-(--muted)">Mode</p>
                  <p className="text-xl font-semibold capitalize">
                    {focusMode.replace("-", " ")}
                  </p>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Four Novelty Concepts</CardTitle>
                <CardDescription>
                  Experimental ideas to push this project beyond standard demos.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <ul className="space-y-2 text-sm text-(--muted)">
                  {noveltyIdeas.map((idea) => (
                    <li
                      key={idea}
                      className="rounded-lg border border-(--stroke) bg-[#fbf8f2] px-3 py-2"
                    >
                      {idea}
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>
          </section>
        </MotionSection>

        {errorText ? (
          <MotionSection delay={0.24}>
            <Card className="border-[#efc2b8] bg-[#ffefeb]">
              <CardContent className="p-4 text-sm text-[#982f1e]">
                {errorText}
              </CardContent>
            </Card>
          </MotionSection>
        ) : null}
      </div>
    </MotionPage>
  );
}
