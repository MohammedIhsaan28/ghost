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
import { MotionPage, MotionSection } from "@/components/ui/motion";
import { loadNoiseSessions } from "@/lib/speech/noise-store";
import { formatTranscriptForDisplay } from "@/lib/speech/text";
import {
  exportTranscriptSessionMarkdown,
  loadTranscriptSessions,
  type TranscriptSession,
} from "@/lib/speech/store";

export function HistoryClient() {
  const [query, setQuery] = useState("");
  const [sessions] = useState<TranscriptSession[]>(() =>
    loadTranscriptSessions(),
  );
  const [noiseSessions] = useState(() => loadNoiseSessions());
  const latestNoiseSession = noiseSessions[0];

  const filteredSessions = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();
    if (!normalizedQuery) return sessions;

    return sessions.filter((session) => {
      const analysisText = [
        session.analysis.summaryText,
        session.analysis.scene?.format,
        session.analysis.scene?.mood,
        session.analysis.scene?.environment,
        session.analysis.englishScore.communicationLevelLabel,
        session.analysis.modelChain.map((item) => item.name).join(" "),
      ]
        .filter(Boolean)
        .join(" ");

      return [
        session.title,
        session.transcript,
        session.source,
        session.engine,
        analysisText,
      ]
        .join(" ")
        .toLowerCase()
        .includes(normalizedQuery);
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
                Every processed clip now preserves the summary, score, model
                chain, and scene profile in local history.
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
                  placeholder="Search by transcript, summary, model, or scene"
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
              <CardContent className="space-y-4">
                <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                  <div className="rounded-xl border border-(--stroke) bg-[#fbf8f2] p-3">
                    <p className="text-xs text-(--muted)">SNR gain</p>
                    <p className="text-xl font-semibold">
                      {latestNoiseSession.metrics.snrGainDb.toFixed(2)} dB
                    </p>
                  </div>
                  <div className="rounded-xl border border-(--stroke) bg-[#fbf8f2] p-3">
                    <p className="text-xs text-(--muted)">Peak reduction</p>
                    <p className="text-xl font-semibold">
                      {latestNoiseSession.metrics.peakReductionPercent.toFixed(
                        1,
                      )}
                      %
                    </p>
                  </div>
                  <div className="rounded-xl border border-(--stroke) bg-[#fbf8f2] p-3">
                    <p className="text-xs text-(--muted)">Duration</p>
                    <p className="text-xl font-semibold">
                      {latestNoiseSession.durationSec.toFixed(1)}s
                    </p>
                  </div>
                  <div className="rounded-xl border border-(--stroke) bg-[#fbf8f2] p-3">
                    <p className="text-xs text-(--muted)">Speakers</p>
                    <p className="text-xl font-semibold">
                      {latestNoiseSession.scene?.speakerCount ??
                        latestNoiseSession.options.estimatedVoices}
                    </p>
                  </div>
                </div>

                <div className="rounded-xl border border-(--stroke) bg-[#fbf8f2] p-4 text-sm text-(--muted)">
                  <p className="font-semibold text-foreground">
                    {latestNoiseSession.scene?.format ||
                      formatSessionField(
                        latestNoiseSession.focusMode,
                        "target voice",
                      )}
                    {latestNoiseSession.scene
                      ? ` • ${latestNoiseSession.scene.mood}`
                      : ""}
                  </p>
                  <p className="mt-1">
                    {latestNoiseSession.summaryText ||
                      "The latest run is available, but no transcript summary was stored yet."}
                  </p>
                  {latestNoiseSession.scene ? (
                    <p className="mt-1">
                      Cast: {latestNoiseSession.scene.characters.join(", ")} •
                      Environment: {latestNoiseSession.scene.environment}
                    </p>
                  ) : null}
                </div>

                {latestNoiseSession.modelChain?.length ? (
                  <div className="grid gap-3 sm:grid-cols-3">
                    {latestNoiseSession.modelChain.map((item) => (
                      <div
                        key={`${item.role}-${item.name}`}
                        className="rounded-xl border border-(--stroke) bg-[#fbf8f2] p-3"
                      >
                        <p className="text-xs text-(--muted)">{item.role}</p>
                        <p className="font-semibold">{item.name}</p>
                      </div>
                    ))}
                  </div>
                ) : null}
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
                const score = session.analysis.englishScore;
                const scene = session.analysis.scene;

                return (
                  <Card key={session.id}>
                    <CardHeader>
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge variant="success">{session.source}</Badge>
                        <Badge variant="warning">{session.engine}</Badge>
                        <Badge>{session.modelId}</Badge>
                        {session.analysis.summaryModel ? (
                          <Badge>{session.analysis.summaryModel}</Badge>
                        ) : null}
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
                      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                        <div className="rounded-xl border border-(--stroke) bg-[#fbf8f2] p-3">
                          <p className="text-xs text-(--muted)">Fluency</p>
                          <p className="text-xl font-semibold">
                            {score.fluency}
                          </p>
                        </div>
                        <div className="rounded-xl border border-(--stroke) bg-[#fbf8f2] p-3">
                          <p className="text-xs text-(--muted)">Vocabulary</p>
                          <p className="text-xl font-semibold">
                            {score.vocabulary}
                          </p>
                        </div>
                        <div className="rounded-xl border border-(--stroke) bg-[#fbf8f2] p-3">
                          <p className="text-xs text-(--muted)">
                            Communication
                          </p>
                          <p className="text-xl font-semibold">
                            {score.communication}
                          </p>
                        </div>
                        <div className="rounded-xl border border-(--stroke) bg-[#fbf8f2] p-3">
                          <p className="text-xs text-(--muted)">Overall</p>
                          <p className="text-xl font-semibold">
                            {score.overall}
                          </p>
                        </div>
                      </div>

                      <div className="rounded-xl border border-(--stroke) bg-[#fbf8f2] p-4 text-sm leading-6 whitespace-pre-wrap">
                        {formatted}
                      </div>

                      <div className="grid gap-3 lg:grid-cols-2">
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

                        <div className="space-y-2">
                          <p className="text-sm font-semibold">Scene</p>
                          <div className="rounded-xl border border-(--stroke) bg-[#fbf8f2] p-3 text-sm text-(--muted)">
                            <p className="font-semibold text-foreground">
                              {scene.format} • {scene.mood}
                            </p>
                            <p className="mt-1">{scene.narrative}</p>
                            <p className="mt-1">
                              Cast: {scene.characters.join(", ")}
                            </p>
                          </div>
                        </div>
                      </div>

                      <div className="space-y-2">
                        <p className="text-sm font-semibold">Model chain</p>
                        <div className="grid gap-2 sm:grid-cols-3">
                          {session.analysis.modelChain.map((item) => (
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

function formatSessionField(value: unknown, fallback: string) {
  if (typeof value !== "string" || value.trim().length === 0) {
    return fallback;
  }
  return value.replace(/-/g, " ");
}
