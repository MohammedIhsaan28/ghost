"use client";

import { ChangeEvent, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowUpRight,
  Copy,
  Download,
  Loader2,
  Mic,
  MicOff,
  Sparkles,
  Upload,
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
import { readDuration } from "@/lib/speech/audio";
import {
  processSpeechAsset,
  type ProcessedSpeechAsset,
} from "@/lib/speech/pipeline";
import { loadSpeechPreferences } from "@/lib/speech/preferences";
import {
  appendTranscriptSession,
  exportTranscriptSessionMarkdown,
  loadTranscriptSessions,
  type TranscriptSession,
} from "@/lib/speech/store";
import { formatTranscriptForDisplay } from "@/lib/speech/text";

function formatScore(value: number) {
  return `${Math.max(0, Math.min(100, Math.round(value)))} / 100`;
}

function mapEngine(source: "microphone" | "file") {
  return source === "microphone" ? "local" : "file";
}

export function StudioClient() {
  const [status, setStatus] = useState<"idle" | "recording" | "processing">(
    "idle",
  );
  const [fileStatus, setFileStatus] = useState<"idle" | "processing">("idle");
  const [fileName, setFileName] = useState("No file selected");
  const [errorText, setErrorText] = useState("");
  const [sessions, setSessions] = useState<TranscriptSession[]>([]);
  const [hydrated, setHydrated] = useState(false);
  const [currentRun, setCurrentRun] = useState<ProcessedSpeechAsset | null>(
    null,
  );
  const [preferences] = useState(loadSpeechPreferences());

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaChunksRef = useRef<Blob[]>([]);
  const mediaStreamRef = useRef<MediaStream | null>(null);

  useEffect(() => {
    setSessions(loadTranscriptSessions());
    setHydrated(true);

    return () => {
      mediaStreamRef.current?.getTracks().forEach((track) => track.stop());
    };
  }, []);

  const recentSessions = useMemo(() => sessions.slice(0, 3), [sessions]);
  const latestSession = sessions[0] ?? null;
  const displayRun = currentRun;

  async function copyToClipboard(value: string) {
    if (!value.trim()) return;
    await navigator.clipboard.writeText(value);
  }

  function downloadMarkdown(session: TranscriptSession) {
    const content = exportTranscriptSessionMarkdown(session);
    const blob = new Blob([content], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${session.title.replace(/[^a-z0-9]+/gi, "-").toLowerCase()}.md`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  }

  async function persistRun(
    assetName: string,
    source: "microphone" | "file",
    processed: ProcessedSpeechAsset,
  ) {
    const { nextSessions } = appendTranscriptSession({
      transcript: processed.transcript,
      source,
      engine: mapEngine(source),
      modelId: preferences.modelId,
      fileName: source === "file" ? assetName : undefined,
      summaryText: processed.summaryText,
      summaryLines: processed.summaryLines,
      englishScore: processed.englishScore,
      scene: processed.scene,
      modelChain: processed.modelChain,
      backendSessionId: processed.response.session_id,
      summaryModel: processed.response.summary_model,
      durationSec: processed.response.duration_sec,
      downloadUrls: processed.downloadUrls,
    });

    setSessions(nextSessions);
  }

  async function processAsset(
    asset: Blob,
    assetName: string,
    source: "microphone" | "file",
  ) {
    setStatus("processing");
    setFileStatus(source === "file" ? "processing" : fileStatus);
    setErrorText("");

    try {
      const processed = await processSpeechAsset(asset, assetName, {
        modelId: preferences.modelId,
      });

      setCurrentRun(processed);
      await persistRun(assetName, source, processed);

      if (source === "file") {
        setFileStatus("idle");
        setFileName(`${assetName} (${readDuration(asset as File)})`);
      }
    } catch (error) {
      setErrorText(
        error instanceof Error ? error.message : "Speech processing failed.",
      );
      setFileStatus("idle");
    } finally {
      setStatus("idle");
    }
  }

  async function startRecording() {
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
          setStatus("idle");
        }
      };

      recorder.start();
      setStatus("recording");
    } catch (error) {
      setErrorText(
        error instanceof Error
          ? `Unable to start microphone: ${error.message}`
          : "Unable to start microphone.",
      );
      setStatus("idle");
    }
  }

  function stopRecording() {
    if (mediaRecorderRef.current?.state === "recording") {
      mediaRecorderRef.current.stop();
    }
  }

  async function onUpload(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;

    setFileName(`${file.name} (${readDuration(file)})`);
    setFileStatus("processing");
    await processAsset(file, file.name, "file");
  }

  const transcriptForDisplay = displayRun
    ? formatTranscriptForDisplay(displayRun.transcript) || displayRun.transcript
    : "";

  return (
    <MotionPage>
      <div className="mx-auto grid w-[min(1180px,94vw)] gap-5 py-6">
        <MotionSection>
          <Card className="overflow-hidden">
            <CardHeader>
              <div className="flex flex-wrap items-center gap-2">
                <Badge className="w-fit" variant="success">
                  Speech Studio
                </Badge>
                <Badge variant="warning">DeepFilterNet2 + Whisper</Badge>
                <Badge variant="default">Backend summary + scoring</Badge>
                <Badge variant="default">Anime-inspired scene export</Badge>
              </div>
              <CardTitle className="mt-2 text-3xl sm:text-4xl">
                Capture speech, denoise it, and keep the analysis in one place.
              </CardTitle>
              <CardDescription className="max-w-3xl text-base">
                The microphone and file flows both go through the speech
                enhancement backend, so the cleaned audio, original audio,
                transcript, summary, English score, and model chain stay
                aligned.
              </CardDescription>
            </CardHeader>
          </Card>
        </MotionSection>

        <MotionSection delay={0.06}>
          <section className="grid gap-5 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>Microphone Session</CardTitle>
                <CardDescription>
                  Record once, then send the capture to the backend for denoise,
                  transcription, summarization, and scoring.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="flex flex-wrap items-center gap-3">
                  <Button
                    onClick={
                      status === "recording" ? stopRecording : startRecording
                    }
                    variant={status === "recording" ? "destructive" : "default"}
                    className="min-w-44"
                    disabled={status === "processing"}
                  >
                    {status === "processing" ? (
                      <>
                        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                        Processing...
                      </>
                    ) : status === "recording" ? (
                      <>
                        <MicOff className="mr-2 h-4 w-4" />
                        Stop Recording
                      </>
                    ) : (
                      <>
                        <Mic className="mr-2 h-4 w-4" />
                        Start Recording
                      </>
                    )}
                  </Button>

                  <Badge
                    variant={status === "recording" ? "success" : "default"}
                  >
                    {status === "recording" ? "Recording" : status}
                  </Badge>

                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() =>
                      copyToClipboard(displayRun?.transcript ?? "")
                    }
                    disabled={!displayRun?.transcript.trim()}
                  >
                    <Copy className="mr-2 h-4 w-4" />
                    Copy transcript
                  </Button>
                </div>

                <div className="rounded-xl border border-(--stroke) bg-[#fbf8f2] p-4 text-sm leading-6 whitespace-pre-wrap">
                  {status === "processing" ? (
                    <div className="flex items-center gap-2 text-(--muted)">
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Uploading to the speech enhancement pipeline...
                    </div>
                  ) : transcriptForDisplay ? (
                    transcriptForDisplay
                  ) : (
                    "Your microphone transcript will appear here after processing."
                  )}
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-2 rounded-xl border border-(--stroke) bg-[#fbf8f2] p-3">
                    <p className="text-xs text-(--muted)">Original audio</p>
                    {displayRun?.downloadUrls.originalAudio ? (
                      <audio
                        controls
                        src={displayRun.downloadUrls.originalAudio}
                        className="w-full"
                      />
                    ) : (
                      <p className="text-sm text-(--muted)">
                        Capture audio to unlock the original export.
                      </p>
                    )}
                  </div>
                  <div className="space-y-2 rounded-xl border border-(--stroke) bg-[#fbf8f2] p-3">
                    <p className="text-xs text-(--muted)">
                      Reduced-noise audio
                    </p>
                    {displayRun?.downloadUrls.cleanedAudio ? (
                      <audio
                        controls
                        src={displayRun.downloadUrls.cleanedAudio}
                        className="w-full"
                      />
                    ) : (
                      <p className="text-sm text-(--muted)">
                        The cleaned export appears after the backend finishes
                        processing.
                      </p>
                    )}
                  </div>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Audio File Upload</CardTitle>
                <CardDescription>
                  Drop in a noisy recording and let the backend return original
                  audio, cleaned audio, transcript, summary, and scoring.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-dashed border-(--accent-alt)/45 bg-[#eaf8f5] px-4 py-2 text-sm font-semibold text-[#145850]">
                  <Upload className="h-4 w-4" />
                  <span>Choose audio file</span>
                  <input
                    type="file"
                    accept="audio/*"
                    className="hidden"
                    onChange={onUpload}
                  />
                </label>

                <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-(--muted)">
                  <span>{fileName}</span>
                  <Badge
                    variant={
                      fileStatus === "processing" ? "warning" : "success"
                    }
                  >
                    {fileStatus}
                  </Badge>
                </div>

                <div className="rounded-xl border border-(--stroke) bg-[#fbf8f2] p-4 text-sm leading-6 whitespace-pre-wrap">
                  {displayRun?.downloadUrls.cleanedAudio
                    ? transcriptForDisplay ||
                      "Transcript appears here after upload."
                    : "Upload an audio file to generate the transcript and summary."}
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-2 rounded-xl border border-(--stroke) bg-[#fbf8f2] p-3">
                    <p className="text-xs text-(--muted)">
                      Original file audio
                    </p>
                    {displayRun?.downloadUrls.originalAudio ? (
                      <audio
                        controls
                        src={displayRun.downloadUrls.originalAudio}
                        className="w-full"
                      />
                    ) : (
                      <p className="text-sm text-(--muted)">
                        The original file preview appears after processing.
                      </p>
                    )}
                  </div>
                  <div className="space-y-2 rounded-xl border border-(--stroke) bg-[#fbf8f2] p-3">
                    <p className="text-xs text-(--muted)">
                      Reduced-noise file audio
                    </p>
                    {displayRun?.downloadUrls.cleanedAudio ? (
                      <audio
                        controls
                        src={displayRun.downloadUrls.cleanedAudio}
                        className="w-full"
                      />
                    ) : (
                      <p className="text-sm text-(--muted)">
                        The cleaned file preview appears after processing.
                      </p>
                    )}
                  </div>
                </div>
              </CardContent>
            </Card>
          </section>
        </MotionSection>

        <MotionSection delay={0.12}>
          <section className="grid gap-5 lg:grid-cols-[1.15fr_0.85fr]">
            <Card>
              <CardHeader>
                <CardTitle>Latest Analysis</CardTitle>
                <CardDescription>
                  Summary, English score, and a character-style scene generated
                  from the newest processed transcript.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-5">
                {displayRun ? (
                  <>
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant="success">
                        {latestSession?.source ?? "processed"}
                      </Badge>
                      <Badge variant="warning">
                        {latestSession?.engine ?? "backend"}
                      </Badge>
                      <Badge>
                        {latestSession?.modelId ?? preferences.modelId}
                      </Badge>
                      {latestSession?.analysis.summaryModel ? (
                        <Badge>{latestSession.analysis.summaryModel}</Badge>
                      ) : null}
                    </div>

                    <div>
                      <p className="text-2xl font-semibold">
                        {latestSession?.title ?? "Latest clip"}
                      </p>
                      <p className="text-sm text-(--muted)">
                        {latestSession
                          ? new Date(latestSession.createdAt).toLocaleString()
                          : "Waiting for the first processing run"}
                      </p>
                    </div>

                    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                      <div className="rounded-xl border border-(--stroke) bg-[#fbf8f2] p-3">
                        <p className="text-xs text-(--muted)">Fluency</p>
                        <p className="text-2xl font-semibold">
                          {formatScore(displayRun.englishScore.fluency)}
                        </p>
                      </div>
                      <div className="rounded-xl border border-(--stroke) bg-[#fbf8f2] p-3">
                        <p className="text-xs text-(--muted)">Vocabulary</p>
                        <p className="text-2xl font-semibold">
                          {formatScore(displayRun.englishScore.vocabulary)}
                        </p>
                      </div>
                      <div className="rounded-xl border border-(--stroke) bg-[#fbf8f2] p-3">
                        <p className="text-xs text-(--muted)">Communication</p>
                        <p className="text-2xl font-semibold">
                          {formatScore(displayRun.englishScore.communication)}
                        </p>
                      </div>
                      <div className="rounded-xl border border-(--stroke) bg-[#fbf8f2] p-3">
                        <p className="text-xs text-(--muted)">Overall</p>
                        <p className="text-2xl font-semibold">
                          {formatScore(displayRun.englishScore.overall)}
                        </p>
                      </div>
                    </div>

                    <div className="rounded-xl border border-(--stroke) bg-[#fbf8f2] p-4 text-sm leading-6 whitespace-pre-wrap">
                      {transcriptForDisplay ||
                        "Transcript appears here after processing."}
                    </div>

                    <div className="space-y-2">
                      <p className="text-sm font-semibold">
                        Transcript summary
                      </p>
                      <ul className="space-y-2 text-sm text-(--muted)">
                        {displayRun.summaryLines.length > 0 ? (
                          displayRun.summaryLines.map((line) => (
                            <li
                              key={line}
                              className="rounded-lg border border-(--stroke) bg-[#fbf8f2] px-3 py-2"
                            >
                              {line}
                            </li>
                          ))
                        ) : (
                          <li className="rounded-lg border border-(--stroke) bg-[#fbf8f2] px-3 py-2">
                            No summary captured yet.
                          </li>
                        )}
                      </ul>
                    </div>

                    <div className="space-y-2">
                      <p className="text-sm font-semibold">Anime-style scene</p>
                      <div className="rounded-xl border border-(--stroke) bg-[#fbf8f2] p-4 text-sm leading-6 text-(--muted)">
                        <p className="font-semibold text-foreground">
                          {displayRun.scene.format} • {displayRun.scene.mood}
                        </p>
                        <p className="mt-1">{displayRun.scene.narrative}</p>
                        <p className="mt-1">
                          Cast: {displayRun.scene.characters.join(", ")}
                        </p>
                        <p className="mt-1">
                          Setting: {displayRun.scene.environment}
                        </p>
                      </div>
                    </div>

                    <div className="space-y-2">
                      <p className="text-sm font-semibold">Model chain</p>
                      <div className="grid gap-2 sm:grid-cols-3">
                        {displayRun.modelChain.map((item) => (
                          <div
                            key={`${item.role}-${item.name}`}
                            className="rounded-xl border border-(--stroke) bg-[#fbf8f2] p-3"
                          >
                            <p className="text-xs text-(--muted)">
                              {item.role}
                            </p>
                            <p className="font-semibold">{item.name}</p>
                          </div>
                        ))}
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      <Button
                        variant="secondary"
                        onClick={() =>
                          copyToClipboard(
                            exportTranscriptSessionMarkdown(latestSession!),
                          )
                        }
                        disabled={!latestSession}
                      >
                        <Copy className="mr-2 h-4 w-4" />
                        Copy markdown
                      </Button>
                      <Button
                        variant="secondary"
                        onClick={() =>
                          latestSession && downloadMarkdown(latestSession)
                        }
                        disabled={!latestSession}
                      >
                        <Download className="mr-2 h-4 w-4" />
                        Download markdown
                      </Button>
                      {displayRun.downloadUrls.transcript ? (
                        <a
                          href={displayRun.downloadUrls.transcript}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center justify-center rounded-xl border border-(--stroke) bg-(--card) px-4 py-2 text-sm font-semibold text-foreground transition-colors hover:bg-[#fff6eb]"
                        >
                          <Sparkles className="mr-2 h-4 w-4" />
                          Open transcript
                          <ArrowUpRight className="ml-2 h-4 w-4" />
                        </a>
                      ) : null}
                    </div>
                  </>
                ) : (
                  <div className="rounded-xl border border-dashed border-(--stroke) bg-[#fbf8f2] p-5 text-sm text-(--muted)">
                    Your latest transcript will appear here once the microphone
                    or file upload finishes.
                  </div>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Recent Sessions</CardTitle>
                <CardDescription>
                  The newest saved sessions are stored locally for the history
                  view.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                {hydrated && recentSessions.length > 0 ? (
                  recentSessions.map((session) => (
                    <div
                      key={session.id}
                      className="rounded-xl border border-(--stroke) bg-[#fbf8f2] p-3"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <p className="font-semibold">{session.title}</p>
                          <p className="text-xs text-(--muted)">
                            {session.source} • {session.words} words •{" "}
                            {new Date(session.createdAt).toLocaleDateString()}
                          </p>
                        </div>
                        <Badge variant="default">{session.modelId}</Badge>
                      </div>
                      <p className="mt-2 text-sm text-(--muted)">
                        {session.analysis?.summaryLines?.[0] ||
                          session.summary?.[0] ||
                          "Saved transcript available in History."}
                      </p>
                    </div>
                  ))
                ) : (
                  <p className="text-sm text-(--muted)">
                    No saved sessions yet.
                  </p>
                )}
              </CardContent>
            </Card>
          </section>
        </MotionSection>

        {errorText ? (
          <MotionSection delay={0.18}>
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
