"use client";

import { ChangeEvent, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowUpRight,
  Copy,
  Download,
  Code2,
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
import {
  decodeToMonoFloat32,
  micErrorMessage,
  readDuration,
} from "@/lib/speech/audio";
import { transcribeFloat32 } from "@/lib/speech/asr";
import {
  DEFAULT_NOISE_OPTIONS,
  encodeWavFromFloat32,
  reduceNoiseFloat32,
} from "@/lib/speech/noise";
import { loadSpeechPreferences } from "@/lib/speech/preferences";
import {
  appendTranscriptSession,
  exportTranscriptSessionMarkdown,
  loadTranscriptSessions,
  type TranscriptSession,
} from "@/lib/speech/store";
import { formatTranscriptForDisplay } from "@/lib/speech/text";

type SpeechRecognitionCtor = new () => SpeechRecognition;

declare global {
  interface Window {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  }

  interface SpeechRecognitionEvent extends Event {
    readonly resultIndex: number;
    readonly results: SpeechRecognitionResultList;
  }

  interface SpeechRecognitionErrorEvent extends Event {
    readonly error: string;
  }

  interface SpeechRecognition extends EventTarget {
    lang: string;
    interimResults: boolean;
    continuous: boolean;
    onresult: ((event: SpeechRecognitionEvent) => void) | null;
    onerror: ((event: SpeechRecognitionErrorEvent) => void) | null;
    onend: (() => void) | null;
    start(): void;
    stop(): void;
  }
}

export function StudioClient() {
  const [liveText, setLiveText] = useState("");
  const [liveStatus, setLiveStatus] = useState<
    "idle" | "starting" | "recording" | "stopping" | "transcribing"
  >("idle");
  const [micEngine, setMicEngine] = useState<"local" | "browser">("local");
  const [fileName, setFileName] = useState("");
  const [fileStatus, setFileStatus] = useState<
    "idle" | "preparing" | "transcribing" | "done"
  >("idle");
  const [fileText, setFileText] = useState("");
  const [liveRawAudioUrl, setLiveRawAudioUrl] = useState("");
  const [liveCleanAudioUrl, setLiveCleanAudioUrl] = useState("");
  const [fileRawAudioUrl, setFileRawAudioUrl] = useState("");
  const [fileCleanAudioUrl, setFileCleanAudioUrl] = useState("");
  const [errorText, setErrorText] = useState("");
  const [preferences, setPreferences] = useState(loadSpeechPreferences());
  const [sessions, setSessions] = useState<TranscriptSession[]>([]);
  const [hydrated, setHydrated] = useState(false);
  const [copyState, setCopyState] = useState<"idle" | "copied">("idle");

  const recognitionRef = useRef<SpeechRecognition | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaChunksRef = useRef<Blob[]>([]);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const liveTextRef = useRef("");
  const stopRequestedRef = useRef(false);
  const liveUrlRefs = useRef({ raw: "", clean: "" });
  const fileUrlRefs = useRef({ raw: "", clean: "" });

  const isListening = liveStatus === "recording";
  const isBusy = liveStatus === "starting" || liveStatus === "transcribing";
  const latestSession = sessions[0] ?? null;

  const latestTranscript = useMemo(
    () =>
      latestSession
        ? formatTranscriptForDisplay(latestSession.transcript) ||
          latestSession.transcript
        : "",
    [latestSession],
  );
  const liveTranscript = useMemo(
    () => formatTranscriptForDisplay(liveText) || liveText,
    [liveText],
  );
  const fileTranscript = useMemo(
    () => formatTranscriptForDisplay(fileText) || fileText,
    [fileText],
  );
  const recentSessions = useMemo(() => sessions.slice(0, 3), [sessions]);

  useEffect(() => {
    setPreferences(loadSpeechPreferences());
    setSessions(loadTranscriptSessions());
    setHydrated(true);
  }, []);

  useEffect(() => {
    liveTextRef.current = liveText;
  }, [liveText]);

  useEffect(() => {
    const liveUrls = liveUrlRefs.current;
    const fileUrls = fileUrlRefs.current;

    return () => {
      if (liveUrls.raw) URL.revokeObjectURL(liveUrls.raw);
      if (liveUrls.clean) URL.revokeObjectURL(liveUrls.clean);
      if (fileUrls.raw) URL.revokeObjectURL(fileUrls.raw);
      if (fileUrls.clean) URL.revokeObjectURL(fileUrls.clean);
    };
  }, []);

  function replaceAudioUrls(
    target: "live" | "file",
    rawUrl: string,
    cleanUrl: string,
  ) {
    const refs = target === "live" ? liveUrlRefs.current : fileUrlRefs.current;
    const setRawUrl =
      target === "live" ? setLiveRawAudioUrl : setFileRawAudioUrl;
    const setCleanUrl =
      target === "live" ? setLiveCleanAudioUrl : setFileCleanAudioUrl;

    if (refs.raw) URL.revokeObjectURL(refs.raw);
    if (refs.clean) URL.revokeObjectURL(refs.clean);

    refs.raw = rawUrl;
    refs.clean = cleanUrl;
    setRawUrl(rawUrl);
    setCleanUrl(cleanUrl);
  }

  function exportWavUrl(audio: Float32Array) {
    return URL.createObjectURL(encodeWavFromFloat32(audio, 16000));
  }

  function downloadAudioUrl(url: string, prefix: string) {
    if (!url) return;

    const link = document.createElement("a");
    link.href = url;
    link.download = `${prefix}-${Date.now()}.wav`;
    document.body.appendChild(link);
    link.click();
    link.remove();
  }

  function getSpeechCleanupPreset(source: "microphone" | "file") {
    const isFile = source === "file";

    return {
      ...DEFAULT_NOISE_OPTIONS,
      lowCutHz: isFile ? 120 : 110,
      highCutHz: isFile ? 6200 : 7200,
      gateStrength: isFile ? 0.8 : 0.72,
      noiseFloor: isFile ? 0.01 : 0.012,
      estimatedVoices: 1,
      focusStrength: isFile ? 0.94 : 0.88,
      mode: isFile ? ("music-removal" as const) : ("voice-isolation" as const),
      processingSpeed: "quality" as const,
    };
  }

  function saveSession(input: {
    transcript: string;
    source: "microphone" | "file";
    engine: "local" | "browser" | "file";
    fileName?: string;
    durationLabel?: string;
  }) {
    const { nextSessions } = appendTranscriptSession({
      ...input,
      modelId: preferences.modelId,
    });

    setSessions(nextSessions);
  }

  function createRecognition(): SpeechRecognition {
    const SpeechRecognitionClass =
      window.SpeechRecognition || window.webkitSpeechRecognition;

    if (!SpeechRecognitionClass) {
      throw new Error("This browser does not support Web Speech API.");
    }

    const recognition = new SpeechRecognitionClass();
    recognition.lang = "en-US";
    recognition.interimResults = true;
    recognition.continuous = true;

    recognition.onresult = (event) => {
      let transcript = "";
      for (let index = 0; index < event.results.length; index += 1) {
        transcript += event.results[index][0].transcript;
      }
      setLiveText(transcript.trim());
    };

    recognition.onerror = (event) => {
      if (event.error === "network") {
        setErrorText(
          "Browser speech service unavailable. Falling back to local recording.",
        );
        recognition.stop();
        void startLocalRecording();
        return;
      }

      setErrorText(micErrorMessage(event.error));
      setLiveStatus("idle");
    };

    recognition.onend = () => {
      if (mediaRecorderRef.current?.state === "recording") return;

      if (stopRequestedRef.current) {
        const transcript = liveTextRef.current.trim();
        if (transcript) {
          saveSession({
            transcript,
            source: "microphone",
            engine: "browser",
            durationLabel: "browser live capture",
          });
        }
      }

      stopRequestedRef.current = false;
      setLiveStatus("idle");
    };

    return recognition;
  }

  async function transcribeBlob(blob: Blob, engine: "local" | "browser") {
    setLiveStatus("transcribing");

    try {
      const audio = await decodeToMonoFloat32(
        await blob.arrayBuffer(),
        16000,
        preferences.smartCleanup,
      );
      const cleanedAudio = reduceNoiseFloat32(
        audio,
        16000,
        getSpeechCleanupPreset("microphone"),
      );
      replaceAudioUrls("live", exportWavUrl(audio), exportWavUrl(cleanedAudio));
      const text = await transcribeFloat32(audio, {
        modelId: preferences.modelId,
      });

      setLiveText(text);

      if (text.trim()) {
        saveSession({
          transcript: text,
          source: "microphone",
          engine,
          durationLabel:
            engine === "local" ? "local fallback capture" : "browser capture",
        });
      }
    } catch (error) {
      setErrorText(
        error instanceof Error
          ? `Microphone transcription failed: ${error.message}`
          : "Microphone transcription failed.",
      );
    } finally {
      setLiveStatus("idle");
    }
  }

  async function startLocalRecording() {
    if (
      !navigator.mediaDevices?.getUserMedia ||
      typeof MediaRecorder === "undefined"
    ) {
      setErrorText(
        "Local microphone recording is not supported in this browser.",
      );
      setLiveStatus("idle");
      return;
    }

    if (mediaRecorderRef.current?.state === "recording") return;

    setErrorText("");
    setLiveStatus("starting");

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

        const fullBlob = new Blob(chunks, { type: "audio/webm" });
        mediaStreamRef.current?.getTracks().forEach((track) => track.stop());
        mediaStreamRef.current = null;
        mediaRecorderRef.current = null;

        if (fullBlob.size > 0) {
          void transcribeBlob(fullBlob, "local");
        } else {
          setLiveStatus("idle");
        }
      };

      recorder.start();
      setLiveStatus("recording");
    } catch (error) {
      setErrorText(
        error instanceof Error
          ? `Unable to start local microphone mode: ${error.message}`
          : "Unable to start local microphone mode.",
      );
      setLiveStatus("idle");
    }
  }

  function startListening() {
    setErrorText("");
    stopRequestedRef.current = false;

    if (micEngine === "local") {
      void startLocalRecording();
      return;
    }

    try {
      const recognition = createRecognition();
      recognitionRef.current = recognition;
      recognition.start();
      setLiveStatus("recording");
    } catch (error) {
      void startLocalRecording();
      setErrorText(
        error instanceof Error
          ? `${error.message} Falling back to local recording.`
          : "Unable to start browser speech service. Falling back to local recording.",
      );
    }
  }

  function stopListening() {
    stopRequestedRef.current = true;
    recognitionRef.current?.stop();

    if (mediaRecorderRef.current?.state === "recording") {
      setLiveStatus("stopping");
      mediaRecorderRef.current.stop();
      return;
    }

    setLiveStatus("idle");
  }

  async function transcribeFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;

    setErrorText("");
    setFileText("");
    setFileName(`${file.name} (${readDuration(file)})`);
    setFileStatus("preparing");

    try {
      const audio = await decodeToMonoFloat32(
        await file.arrayBuffer(),
        16000,
        preferences.smartCleanup,
      );
      const cleanedAudio = reduceNoiseFloat32(
        audio,
        16000,
        getSpeechCleanupPreset("file"),
      );
      replaceAudioUrls("file", exportWavUrl(audio), exportWavUrl(cleanedAudio));
      setFileStatus("transcribing");

      const text = await transcribeFloat32(audio, {
        modelId: preferences.modelId,
      });

      setFileText(text);
      setFileStatus("done");

      if (text.trim()) {
        saveSession({
          transcript: text,
          source: "file",
          engine: "file",
          fileName: file.name,
          durationLabel: readDuration(file),
        });
      }
    } catch (error) {
      setFileStatus("idle");
      setErrorText(
        error instanceof Error
          ? `File transcription failed: ${error.message}`
          : "File transcription failed.",
      );
    }
  }

  async function copyToClipboard(value: string) {
    if (!value.trim()) return;
    await navigator.clipboard.writeText(value);
    setCopyState("copied");
    window.setTimeout(() => setCopyState("idle"), 1200);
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
                <Badge variant="warning">Noise cleanup on</Badge>
                <Badge variant="default">Whisper Small</Badge>
                <Badge variant="default">GitHub + Hugging Face ready</Badge>
              </div>
              <CardTitle className="mt-2 text-3xl sm:text-4xl">
                Capture speech, reduce noise, and save every session.
              </CardTitle>
              <CardDescription className="max-w-3xl text-base">
                Use a stronger Whisper model, smart cleanup, and automatic
                session saving so your transcripts stay organized for hackathon
                demos.
              </CardDescription>
            </CardHeader>
          </Card>
        </MotionSection>

        <MotionSection delay={0.06}>
          <section className="grid gap-5 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>Real-time Microphone</CardTitle>
                <CardDescription>
                  Local recording stays reliable even when browser speech
                  services fail.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="flex flex-wrap gap-2">
                  <Button
                    variant={micEngine === "local" ? "default" : "secondary"}
                    size="sm"
                    onClick={() => setMicEngine("local")}
                  >
                    Local Whisper
                  </Button>
                  <Button
                    variant={micEngine === "browser" ? "default" : "secondary"}
                    size="sm"
                    onClick={() => setMicEngine("browser")}
                  >
                    Browser API
                  </Button>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <Button
                    onClick={isListening ? stopListening : startListening}
                    variant={isListening ? "destructive" : "default"}
                    className="min-w-44"
                    disabled={isBusy && !isListening}
                  >
                    {liveStatus === "starting" || liveStatus === "stopping" ? (
                      <>
                        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                        {liveStatus === "starting"
                          ? "Preparing mic..."
                          : "Stopping..."}
                      </>
                    ) : isListening ? (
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

                  <Badge variant={isListening ? "success" : "default"}>
                    {isListening ? "Recording" : liveStatus}
                  </Badge>

                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => copyToClipboard(liveText)}
                    disabled={!liveText.trim()}
                  >
                    <Copy className="mr-2 h-4 w-4" />
                    Copy live text
                  </Button>
                </div>

                <div className="rounded-xl border border-(--stroke) bg-[#fbf8f2] p-4 text-sm leading-6 whitespace-pre-wrap">
                  {liveStatus === "transcribing" ? (
                    <div className="flex items-center gap-2 text-(--muted)">
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Cleaning and transcribing audio...
                    </div>
                  ) : (
                    liveTranscript ||
                    "Live speech will appear here in a cleaner, formatted block."
                  )}
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-2 rounded-xl border border-(--stroke) bg-[#fbf8f2] p-3">
                    <p className="text-xs text-(--muted)">Original mic WAV</p>
                    {liveRawAudioUrl ? (
                      <>
                        <audio
                          controls
                          src={liveRawAudioUrl}
                          className="w-full"
                        />
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() =>
                            downloadAudioUrl(
                              liveRawAudioUrl,
                              "studio-mic-original",
                            )
                          }
                        >
                          <Download className="mr-2 h-4 w-4" /> Download
                        </Button>
                      </>
                    ) : (
                      <p className="text-sm text-(--muted)">
                        Capture audio to create the raw export.
                      </p>
                    )}
                  </div>
                  <div className="space-y-2 rounded-xl border border-(--stroke) bg-[#fbf8f2] p-3">
                    <p className="text-xs text-(--muted)">
                      Reduced-noise mic WAV
                    </p>
                    {liveCleanAudioUrl ? (
                      <>
                        <audio
                          controls
                          src={liveCleanAudioUrl}
                          className="w-full"
                        />
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() =>
                            downloadAudioUrl(
                              liveCleanAudioUrl,
                              "studio-mic-cleaned",
                            )
                          }
                        >
                          <Download className="mr-2 h-4 w-4" /> Download
                        </Button>
                      </>
                    ) : (
                      <p className="text-sm text-(--muted)">
                        Clean export appears after processing.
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
                  Whisper Small gives more stable results on noisy recordings.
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
                    onChange={transcribeFile}
                  />
                </label>

                <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-(--muted)">
                  <span>{fileName || "No file selected"}</span>
                  <Badge
                    variant={fileStatus === "done" ? "success" : "warning"}
                  >
                    {fileStatus}
                  </Badge>
                </div>

                <div className="rounded-xl border border-(--stroke) bg-[#fbf8f2] p-4 text-sm leading-6 whitespace-pre-wrap">
                  {fileStatus === "transcribing" ? (
                    <div className="flex items-center gap-2 text-(--muted)">
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Formatting and saving transcript...
                    </div>
                  ) : (
                    fileTranscript || "Transcript appears here after upload."
                  )}
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-2 rounded-xl border border-(--stroke) bg-[#fbf8f2] p-3">
                    <p className="text-xs text-(--muted)">Original file WAV</p>
                    {fileRawAudioUrl ? (
                      <>
                        <audio
                          controls
                          src={fileRawAudioUrl}
                          className="w-full"
                        />
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() =>
                            downloadAudioUrl(
                              fileRawAudioUrl,
                              "studio-file-original",
                            )
                          }
                        >
                          <Download className="mr-2 h-4 w-4" /> Download
                        </Button>
                      </>
                    ) : (
                      <p className="text-sm text-(--muted)">
                        Upload audio to create the raw export.
                      </p>
                    )}
                  </div>
                  <div className="space-y-2 rounded-xl border border-(--stroke) bg-[#fbf8f2] p-3">
                    <p className="text-xs text-(--muted)">
                      Reduced-noise file WAV
                    </p>
                    {fileCleanAudioUrl ? (
                      <>
                        <audio
                          controls
                          src={fileCleanAudioUrl}
                          className="w-full"
                        />
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() =>
                            downloadAudioUrl(
                              fileCleanAudioUrl,
                              "studio-file-cleaned",
                            )
                          }
                        >
                          <Download className="mr-2 h-4 w-4" /> Download
                        </Button>
                      </>
                    ) : (
                      <p className="text-sm text-(--muted)">
                        Clean export appears after processing.
                      </p>
                    )}
                  </div>
                </div>
              </CardContent>
            </Card>
          </section>
        </MotionSection>

        <MotionSection delay={0.12}>
          <Card>
            <CardHeader>
              <CardTitle>Session Summary</CardTitle>
              <CardDescription>
                The latest transcript is saved automatically and shown with
                readable formatting.
              </CardDescription>
            </CardHeader>
            <CardContent className="grid gap-5 lg:grid-cols-[1.15fr_0.85fr]">
              <div className="space-y-4">
                {latestSession ? (
                  <>
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant="success">{latestSession.source}</Badge>
                      <Badge variant="warning">{latestSession.engine}</Badge>
                      <Badge>{latestSession.modelId}</Badge>
                    </div>
                    <div>
                      <p className="text-2xl font-semibold">
                        {latestSession.title}
                      </p>
                      <p className="text-sm text-(--muted)">
                        {new Date(latestSession.createdAt).toLocaleString()}
                      </p>
                    </div>

                    <div className="grid gap-3 sm:grid-cols-3">
                      <div className="rounded-xl border border-(--stroke) bg-[#fbf8f2] p-3">
                        <p className="text-xs text-(--muted)">Words</p>
                        <p className="text-2xl font-semibold">
                          {latestSession.words}
                        </p>
                      </div>
                      <div className="rounded-xl border border-(--stroke) bg-[#fbf8f2] p-3">
                        <p className="text-xs text-(--muted)">Cleanup</p>
                        <p className="text-2xl font-semibold">
                          {preferences.smartCleanup ? "On" : "Off"}
                        </p>
                      </div>
                      <div className="rounded-xl border border-(--stroke) bg-[#fbf8f2] p-3">
                        <p className="text-xs text-(--muted)">File</p>
                        <p className="text-base font-semibold">
                          {latestSession.fileName || "Live microphone"}
                        </p>
                      </div>
                    </div>

                    <div className="rounded-xl border border-(--stroke) bg-[#fbf8f2] p-4 text-sm leading-6 whitespace-pre-wrap">
                      {latestTranscript}
                    </div>

                    <div className="space-y-2">
                      <p className="text-sm font-semibold">Summary</p>
                      <ul className="space-y-2 text-sm text-(--muted)">
                        {latestSession.summary.length > 0 ? (
                          latestSession.summary.map((line) => (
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

                    <div className="flex flex-wrap gap-2">
                      <Button
                        variant="secondary"
                        onClick={() =>
                          copyToClipboard(
                            exportTranscriptSessionMarkdown(latestSession),
                          )
                        }
                      >
                        <Copy className="mr-2 h-4 w-4" />
                        Copy GitHub-ready markdown
                      </Button>
                      <Button
                        variant="secondary"
                        onClick={() => downloadMarkdown(latestSession)}
                      >
                        <Download className="mr-2 h-4 w-4" />
                        Download markdown
                      </Button>
                      <a
                        href="https://github.com"
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center justify-center rounded-xl border border-(--stroke) bg-(--card) px-4 py-2 text-sm font-semibold text-foreground transition-colors hover:bg-[#fff6eb]"
                      >
                        <Code2 className="mr-2 h-4 w-4" />
                        GitHub workflow
                        <ArrowUpRight className="ml-2 h-4 w-4" />
                      </a>
                    </div>
                  </>
                ) : (
                  <div className="rounded-xl border border-dashed border-(--stroke) bg-[#fbf8f2] p-5 text-sm text-(--muted)">
                    Your latest transcript will appear here once recording or
                    file transcription finishes.
                  </div>
                )}
              </div>

              <div className="space-y-4">
                <Card className="border-[#d9e8ff] bg-[#eef5ff]">
                  <CardContent className="space-y-2 p-4">
                    <div className="flex items-center gap-2 text-sm font-semibold text-[#1c4b8c]">
                      <Sparkles className="h-4 w-4" />
                      Hackathon features
                    </div>
                    <p className="text-sm text-[#365b8a]">
                      Noise cleanup, auto-save, markdown export, and model
                      control keep the demo polished and practical.
                    </p>
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader>
                    <CardTitle>Recent Sessions</CardTitle>
                    <CardDescription>
                      The newest saved sessions are stored locally for the
                      history view.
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
                                {new Date(
                                  session.createdAt,
                                ).toLocaleDateString()}
                              </p>
                            </div>
                            <Badge variant="default">{session.engine}</Badge>
                          </div>
                          <p className="mt-2 text-sm text-(--muted)">
                            {session.summary[0] ||
                              "Saved transcript available in History."}
                          </p>
                        </div>
                      ))
                    ) : (
                      <div className="rounded-xl border border-dashed border-(--stroke) bg-[#fbf8f2] p-4 text-sm text-(--muted)">
                        No saved sessions yet. Record audio or upload a file to
                        build the history.
                      </div>
                    )}
                  </CardContent>
                </Card>
              </div>
            </CardContent>
          </Card>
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

        {copyState === "copied" ? (
          <MotionSection delay={0.2}>
            <Card className="border-[#cde8d6] bg-[#eefaf1]">
              <CardContent className="p-4 text-sm text-[#1e6a36]">
                Markdown copied. Paste it into GitHub, Notion, or Hugging Face
                model notes.
              </CardContent>
            </Card>
          </MotionSection>
        ) : null}
      </div>
    </MotionPage>
  );
}
