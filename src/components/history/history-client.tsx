"use client";

import { useMemo, useState } from "react";
import { Copy, FileDown, History } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  exportTranscriptSessionMarkdown,
  loadTranscriptSessions,
  type TranscriptSession,
} from "@/lib/speech/store";
import { loadNoiseSessions } from "@/lib/speech/noise-store";
import { formatTranscriptForDisplay } from "@/lib/speech/text";
import { MotionPage, MotionSection } from "@/components/ui/motion";

export function HistoryClient() {
  const [query, setQuery] = useState("");
  const [sessions] = useState<TranscriptSession[]>(() => {
    return loadTranscriptSessions();
  });
  const [noiseSessions] = useState(() => loadNoiseSessions());
  const latestNoiseSession = noiseSessions[0];

  function formatSessionField(value: unknown, fallback: string) {
    if (typeof value !== "string" || value.trim().length === 0) {
      return fallback;
    }
    return value.replace(/-/g, " ");
  }

  const filteredSessions = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();
    if (!normalizedQuery) return sessions;

    return sessions.filter((session) => {
      return (
        session.title.toLowerCase().includes(normalizedQuery) ||
        session.transcript.toLowerCase().includes(normalizedQuery) ||
        session.source.toLowerCase().includes(normalizedQuery) ||
        session.engine.toLowerCase().includes(normalizedQuery)
      );
    });
  }, [query, sessions]);

  async function copyMarkdown(session: TranscriptSession) {
    await navigator.clipboard.writeText(
      exportTranscriptSessionMarkdown(session),
    );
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
          <Card>
            <CardHeader>
              <Badge className="w-fit" variant="warning">
                History
              </Badge>
              <CardTitle className="mt-2 text-3xl">
                Saved transcription sessions
              </CardTitle>
              <CardDescription>
                Every recording and file upload is stored locally as readable
                content for review, export, and hackathon demos.
              </CardDescription>
            </CardHeader>
          </Card>
        </MotionSection>

        <MotionSection delay={0.06}>
          <Card>
            <CardContent className="flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-2 text-sm text-(--muted)">
                <History className="h-4 w-4" />
                <span>{`${filteredSessions.length} sessions available`}</span>
              </div>
              <div className="w-full sm:max-w-sm">
                <label className="sr-only" htmlFor="history-search">
                  Search sessions
                </label>
                <Input
                  id="history-search"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="Search by transcript, source, or engine"
                />
              </div>
            </CardContent>
          </Card>
        </MotionSection>

        {latestNoiseSession ? (
          <MotionSection delay={0.1}>
            <Card>
              <CardHeader>
                <CardTitle className="text-xl">Latest Noise Lab Run</CardTitle>
                <CardDescription>
                  {new Date(latestNoiseSession.createdAt).toLocaleString()} •{" "}
                  {latestNoiseSession.source}
                </CardDescription>
              </CardHeader>
              <CardContent className="grid gap-3 sm:grid-cols-3">
                <div className="rounded-xl border border-(--stroke) bg-[#fbf8f2] p-3">
                  <p className="text-xs text-(--muted)">SNR gain</p>
                  <p className="text-xl font-semibold">
                    {latestNoiseSession.metrics.snrGainDb.toFixed(2)} dB
                  </p>
                </div>
                <div className="rounded-xl border border-(--stroke) bg-[#fbf8f2] p-3">
                  <p className="text-xs text-(--muted)">Peak reduction</p>
                  <p className="text-xl font-semibold">
                    {latestNoiseSession.metrics.peakReductionPercent.toFixed(1)}
                    %
                  </p>
                </div>
                <div className="rounded-xl border border-(--stroke) bg-[#fbf8f2] p-3">
                  <p className="text-xs text-(--muted)">Duration</p>
                  <p className="text-xl font-semibold">
                    {latestNoiseSession.durationSec.toFixed(1)}s
                  </p>
                </div>
                <div className="rounded-xl border border-(--stroke) bg-[#fbf8f2] p-3 sm:col-span-3">
                  <p className="text-xs text-(--muted)">Voice isolation</p>
                  <p className="text-base font-semibold capitalize">
                    {formatSessionField(
                      latestNoiseSession.focusMode,
                      "target voice",
                    )}{" "}
                    • {formatSessionField(latestNoiseSession.mode, "balanced")}{" "}
                    •{" "}
                    {formatSessionField(
                      latestNoiseSession.processingSpeed,
                      "normal",
                    )}
                  </p>
                  <p className="mt-1 text-xs text-(--muted)">
                    {latestNoiseSession.options.estimatedVoices} estimated
                    voice(s) • music removal and surrounding-noise suppression
                    tuned for the current preset
                  </p>
                </div>
              </CardContent>
            </Card>
          </MotionSection>
        ) : null}

        <MotionSection delay={0.14}>
          <section className="grid gap-4">
            {filteredSessions.length > 0 ? (
              filteredSessions.map((session) => {
                const formatted =
                  formatTranscriptForDisplay(session.transcript) ||
                  session.transcript;

                return (
                  <Card key={session.id}>
                    <CardHeader>
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge variant="success">{session.source}</Badge>
                        <Badge variant="warning">{session.engine}</Badge>
                        <Badge>{session.modelId}</Badge>
                      </div>
                      <CardTitle className="mt-2 text-2xl">
                        {session.title}
                      </CardTitle>
                      <CardDescription>
                        {new Date(session.createdAt).toLocaleString()} •{" "}
                        {session.words} words
                        {session.fileName ? ` • ${session.fileName}` : ""}
                      </CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-4">
                      <div className="rounded-xl border border-(--stroke) bg-[#fbf8f2] p-4 text-sm leading-6 whitespace-pre-wrap">
                        {formatted}
                      </div>

                      <div className="space-y-2">
                        <p className="text-sm font-semibold">Summary</p>
                        <div className="flex flex-wrap gap-2">
                          {session.summary.length > 0 ? (
                            session.summary.map((line) => (
                              <span
                                key={line}
                                className="rounded-full border border-(--stroke) bg-[#fbf8f2] px-3 py-1 text-xs text-(--muted)"
                              >
                                {line}
                              </span>
                            ))
                          ) : (
                            <span className="rounded-full border border-(--stroke) bg-[#fbf8f2] px-3 py-1 text-xs text-(--muted)">
                              No summary available
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="flex flex-wrap gap-2">
                        <Button
                          variant="secondary"
                          onClick={() => copyMarkdown(session)}
                        >
                          <Copy className="mr-2 h-4 w-4" />
                          Copy markdown
                        </Button>
                        <Button
                          variant="secondary"
                          onClick={() => downloadMarkdown(session)}
                        >
                          <FileDown className="mr-2 h-4 w-4" />
                          Download
                        </Button>
                      </div>
                    </CardContent>
                  </Card>
                );
              })
            ) : (
              <Card>
                <CardContent className="p-5 text-sm text-(--muted)">
                  No sessions match your search yet. Record audio or upload a
                  file to populate the history.
                </CardContent>
              </Card>
            )}
          </section>
        </MotionSection>
      </div>
    </MotionPage>
  );
}
