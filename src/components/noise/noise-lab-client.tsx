"use client";

import { ChangeEvent, useEffect, useMemo, useRef, useState } from "react";
import { Download, Loader2, Mic, MicOff, Upload } from "lucide-react";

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
import { readDuration } from "@/lib/speech/audio";
import { processSpeechAsset } from "@/lib/speech/pipeline";
import {
  appendNoiseSession,
  loadNoiseSessions,
  type NoiseSession,
} from "@/lib/speech/noise-store";

function scoreToRatio(value: number) {
  return Math.max(0, Math.min(100, value)) / 100;
}

export function NoiseLabClient() {
  const [sourceName, setSourceName] = useState("No source selected");
  const [busyState, setBusyState] = useState<
    "idle" | "processing" | "recording"
  >("idle");
  const [errorText, setErrorText] = useState("");
  const [latestRun, setLatestRun] = useState<ReturnType<
    typeof createEmptyRun
  > | null>(null);
  const [sessions, setSessions] = useState<NoiseSession[]>([]);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaChunksRef = useRef<Blob[]>([]);
  const mediaStreamRef = useRef<MediaStream | null>(null);

  useEffect(() => {
    setSessions(loadNoiseSessions());
    return () => {
      mediaStreamRef.current?.getTracks().forEach((track) => track.stop());
    };
  }, []);

  const recentSessions = useMemo(() => sessions.slice(0, 3), [sessions]);

  function createEmptyRun() {
    return {
      originalAudio: "",
      cleanedAudio: "",
      transcriptDisplay: "",
      summaryText: "",
      summaryLines: [] as string[],
      englishScore: {
        fluency: 0,
        vocabulary: 0,
        communication: 0,
        overall: 0,
        communicationLevel: "A1",
        communicationLevelLabel: "Beginner",
        communicationLevelDescription: "Very limited communication control",
        feedback: [] as string[],
        focusAreas: [] as string[],
      },
      scene: {
        speakerCount: 1,
        environment: "quiet studio backdrop",
        mood: "natural and thoughtful",
        format: "conversation",
        characters: ["Aoi"],
        narrative:
          "1 anime-inspired character speaks in a conversation setup inside a quiet studio backdrop.",
        prompt: "",
      },
      modelChain: [] as Array<{ name: string; role: string }>,
      transcript: "",
      durationSec: 0,
    };
  }

  async function processAsset(
    asset: Blob,
    assetName: string,
    origin: "microphone" | "file",
  ) {
    setBusyState("processing");
    setErrorText("");

    try {
      const processed = await processSpeechAsset(asset, assetName);
      const nextRun = {
        originalAudio: processed.downloadUrls.originalAudio,
        cleanedAudio: processed.downloadUrls.cleanedAudio,
        transcriptDisplay: processed.transcript,
        summaryText: processed.summaryText,
        summaryLines: processed.summaryLines,
        englishScore: processed.englishScore,
        scene: processed.scene,
        modelChain: processed.modelChain,
        transcript: processed.transcript,
        durationSec: processed.response.duration_sec ?? 0,
      };

      setLatestRun(nextRun);
      setSourceName(
        origin === "file"
          ? `${assetName} (${readDuration(asset as File)})`
          : "Microphone capture",
      );
      setSessions((current) => {
        const next = [
          {
            id: processed.response.session_id,
            createdAt: new Date().toISOString(),
            source: origin,
            originalFileName: origin === "file" ? assetName : undefined,
            options: {
              lowCutHz: 90,
              highCutHz: 7600,
              gateStrength: 0.65,
              noiseFloor: 0.014,
              estimatedVoices: processed.scene.speakerCount,
              focusStrength: scoreToRatio(processed.englishScore.overall),
              mode:
                processed.scene.speakerCount > 1
                  ? "conversation"
                  : "voice-isolation",
              processingSpeed: "quality",
            },
            metrics: {
              snrGainDb: processed.englishScore.overall / 10,
              peakReductionPercent: Math.max(
                0,
                100 - processed.englishScore.overall,
              ),
              rawPeak: 1,
              cleanedPeak: Math.max(
                0.1,
                1 - processed.englishScore.overall / 120,
              ),
            },
            durationSec: processed.response.duration_sec ?? 0,
            focusMode:
              processed.scene.speakerCount > 1
                ? "conversation"
                : "target-voice",
            mode:
              processed.scene.speakerCount > 1
                ? "conversation"
                : "voice-isolation",
            processingSpeed: "quality",
            summaryText: processed.summaryText,
            summaryLines: processed.summaryLines,
            transcript: processed.transcript,
            englishScore: processed.englishScore,
            scene: processed.scene,
            modelChain: processed.modelChain,
            downloadUrls: processed.downloadUrls,
          },
          ...current,
        ] as unknown as NoiseSession[];

        appendNoiseSession(next[0]);
        return next;
      });
    } catch (error) {
      setErrorText(
        error instanceof Error ? error.message : "Noise reduction failed.",
      );
    } finally {
      setBusyState("idle");
    }
  }

  async function onUpload(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    await processAsset(file, file.name, "file");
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
          void processAsset(
            blob,
            `microphone-${Date.now()}.webm`,
            "microphone",
          );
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

  const currentRun = latestRun ?? createEmptyRun();

  return (
    <MotionPage>
      <div className="mx-auto grid w-[min(1180px,94vw)] gap-5 py-6">
        <MotionSection>
          <Card>
            <CardHeader>
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="success">Noise Lab</Badge>
                <Badge variant="warning">DeepFilterNet2 backend</Badge>
                <Badge variant="default">Transcript summary</Badge>
                <Badge variant="default">English score</Badge>
              </div>
              <CardTitle className="mt-2 text-3xl sm:text-4xl">
                Denoise audio, transcribe the cleaned signal, and keep the
                analysis together.
              </CardTitle>
              <CardDescription>
                The same backend pipeline powers microphone capture and file
                uploads, so you can compare original and cleaned audio while
                still getting transcript summaries and score cards.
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
                    ) : busyState === "processing" ? (
                      <>
                        <Loader2 className="mr-2 h-4 w-4 animate-spin" />{" "}
                        Processing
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
                    />
                  </label>
                </div>

                <div className="rounded-xl border border-(--stroke) bg-[#fbf8f2] p-4 text-sm text-(--muted)">
                  {busyState === "processing" ? (
                    <div className="flex items-center gap-2">
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Uploading to the denoise + transcription backend...
                    </div>
                  ) : busyState === "recording" ? (
                    <div className="flex items-center gap-2">
                      <Mic className="h-4 w-4" />
                      Recording live audio. Stop when the clip is ready.
                    </div>
                  ) : (
                    "Capture or upload audio to generate cleaned and original tracks."
                  )}
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Pipeline Summary</CardTitle>
                <CardDescription>
                  What the backend used on the latest run.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                {currentRun.modelChain.length > 0 ? (
                  currentRun.modelChain.map((item) => (
                    <div
                      key={`${item.role}-${item.name}`}
                      className="rounded-xl border border-(--stroke) bg-[#fbf8f2] p-3"
                    >
                      <p className="text-xs text-(--muted)">{item.role}</p>
                      <p className="font-semibold">{item.name}</p>
                    </div>
                  ))
                ) : (
                  <div className="rounded-xl border border-(--stroke) bg-[#fbf8f2] p-3 text-sm text-(--muted)">
                    The backend model chain will appear after the first run.
                  </div>
                )}
              </CardContent>
            </Card>
          </section>
        </MotionSection>

        <MotionSection delay={0.12}>
          <section className="grid gap-5 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle className="inline-flex items-center gap-2">
                  Original Audio
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                {currentRun.originalAudio ? (
                  <audio
                    controls
                    src={currentRun.originalAudio}
                    className="w-full"
                  />
                ) : (
                  <p className="text-sm text-(--muted)">
                    Original preview appears after capture.
                  </p>
                )}
                {currentRun.originalAudio ? (
                  <Button
                    variant="secondary"
                    onClick={() =>
                      window.open(currentRun.originalAudio, "_blank")
                    }
                  >
                    <Download className="mr-2 h-4 w-4" /> Open original
                  </Button>
                ) : null}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="inline-flex items-center gap-2">
                  Reduced-Noise Audio
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                {currentRun.cleanedAudio ? (
                  <audio
                    controls
                    src={currentRun.cleanedAudio}
                    className="w-full"
                  />
                ) : (
                  <p className="text-sm text-(--muted)">
                    Denoised preview appears after processing.
                  </p>
                )}
                {currentRun.cleanedAudio ? (
                  <Button
                    variant="secondary"
                    onClick={() =>
                      window.open(currentRun.cleanedAudio, "_blank")
                    }
                  >
                    <Download className="mr-2 h-4 w-4" /> Open cleaned
                  </Button>
                ) : null}
              </CardContent>
            </Card>
          </section>
        </MotionSection>

        <MotionSection delay={0.18}>
          <section className="grid gap-5 lg:grid-cols-[1.15fr_0.85fr]">
            <Card>
              <CardHeader>
                <CardTitle>Transcript + Scene</CardTitle>
                <CardDescription>
                  The cleaned transcript, summary, and anime-inspired scene
                  profile generated from the latest run.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="rounded-xl border border-(--stroke) bg-[#fbf8f2] p-4 text-sm leading-6 whitespace-pre-wrap">
                  {currentRun.transcriptDisplay ||
                    "Transcript appears here after processing."}
                </div>

                <div className="space-y-2">
                  <p className="text-sm font-semibold">Summary</p>
                  <div className="space-y-2">
                    {currentRun.summaryLines.length > 0 ? (
                      currentRun.summaryLines.map((line) => (
                        <div
                          key={line}
                          className="rounded-lg border border-(--stroke) bg-[#fbf8f2] px-3 py-2 text-sm text-(--muted)"
                        >
                          {line}
                        </div>
                      ))
                    ) : (
                      <div className="rounded-lg border border-(--stroke) bg-[#fbf8f2] px-3 py-2 text-sm text-(--muted)">
                        No summary yet.
                      </div>
                    )}
                  </div>
                </div>

                <div className="rounded-xl border border-(--stroke) bg-[#fbf8f2] p-4 text-sm text-(--muted)">
                  <p className="font-semibold text-foreground">
                    {currentRun.scene.format} • {currentRun.scene.mood}
                  </p>
                  <p className="mt-1">{currentRun.scene.narrative}</p>
                  <p className="mt-1">
                    Environment: {currentRun.scene.environment}
                  </p>
                  <p className="mt-1">
                    Cast: {currentRun.scene.characters.join(", ")}
                  </p>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>English Score</CardTitle>
                <CardDescription>
                  Fluency, vocabulary, communication, and overall level for the
                  selected clip.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                {[
                  ["Fluency", currentRun.englishScore.fluency],
                  ["Vocabulary", currentRun.englishScore.vocabulary],
                  ["Communication", currentRun.englishScore.communication],
                  ["Overall", currentRun.englishScore.overall],
                ].map(([label, value]) => (
                  <div
                    key={label}
                    className="rounded-xl border border-(--stroke) bg-[#fbf8f2] p-3"
                  >
                    <div className="flex items-center justify-between text-sm">
                      <span className="text-(--muted)">{label}</span>
                      <span className="font-semibold">
                        {Math.round(Number(value))} / 100
                      </span>
                    </div>
                    <div className="mt-2 h-2 overflow-hidden rounded-full bg-[#e9e1d4]">
                      <div
                        className="h-full rounded-full bg-[linear-gradient(90deg,#2d9f94,#e96e3b)]"
                        style={{ width: `${Number(value)}%` }}
                      />
                    </div>
                  </div>
                ))}

                <div className="rounded-xl border border-(--stroke) bg-[#fbf8f2] p-3 text-sm text-(--muted)">
                  <p className="font-semibold text-foreground">
                    {currentRun.englishScore.communicationLevel} -{" "}
                    {currentRun.englishScore.communicationLevelLabel}
                  </p>
                  <p className="mt-1">
                    {currentRun.englishScore.communicationLevelDescription}
                  </p>
                </div>
              </CardContent>
            </Card>
          </section>
        </MotionSection>

        <MotionSection delay={0.24}>
          <Card>
            <CardHeader>
              <CardTitle>Recent Noise Runs</CardTitle>
              <CardDescription>
                The newest processed runs remain available for the history view.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {recentSessions.length > 0 ? (
                recentSessions.map((session) => (
                  <div
                    key={session.id}
                    className="rounded-xl border border-(--stroke) bg-[#fbf8f2] p-3"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="font-semibold">
                          {session.originalFileName || "Microphone capture"}
                        </p>
                        <p className="text-xs text-(--muted)">
                          {new Date(session.createdAt).toLocaleString()}
                        </p>
                      </div>
                      <Badge variant="default">{session.mode}</Badge>
                    </div>
                    <p className="mt-2 text-sm text-(--muted)">
                      {session.summaryText ||
                        "Processed noise run available in History."}
                    </p>
                  </div>
                ))
              ) : (
                <p className="text-sm text-(--muted)">No noise runs yet.</p>
              )}
            </CardContent>
          </Card>
        </MotionSection>

        {errorText ? (
          <MotionSection delay={0.3}>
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
