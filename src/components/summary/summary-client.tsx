"use client";

import { useMemo, useState } from "react";
import { motion } from "framer-motion";
import {
  Bot,
  MessageCircle,
  Sparkles,
  Theater,
  TrendingDown,
  TrendingUp,
  Waves,
} from "lucide-react";

import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { MotionPage, MotionSection } from "@/components/ui/motion";
import {
  loadTranscriptSessions,
  type TranscriptSession,
} from "@/lib/speech/store";
import { buildSummaryInsights } from "@/lib/speech/summary-insights";

function sentimentTone(sentiment: "positive" | "neutral" | "negative") {
  if (sentiment === "positive") {
    return {
      label: "Positive momentum",
      icon: TrendingUp,
      classes: "border-[#b8e4dd] bg-[#e7f8f4] text-[#0f5e56]",
    };
  }

  if (sentiment === "negative") {
    return {
      label: "Tension or concern",
      icon: TrendingDown,
      classes: "border-[#efc2b8] bg-[#ffefeb] text-[#982f1e]",
    };
  }

  return {
    label: "Balanced and neutral",
    icon: Waves,
    classes: "border-[#d6d7e4] bg-[#f1f3fb] text-[#3a4461]",
  };
}

function scorePercent(score: number) {
  return Math.round((score + 1) * 50);
}

export function SummaryClient() {
  const [sessions] = useState<TranscriptSession[]>(() =>
    loadTranscriptSessions(),
  );
  const [selectedSessionId, setSelectedSessionId] = useState<string>(
    sessions[0]?.id ?? "",
  );

  const selectedSession =
    sessions.find((session) => session.id === selectedSessionId) ??
    sessions[0] ??
    null;

  const insights = useMemo(
    () => (selectedSession ? buildSummaryInsights(selectedSession) : null),
    [selectedSession],
  );

  const sentiment = insights ? sentimentTone(insights.overallSentiment) : null;
  const SentimentIcon = sentiment?.icon;

  return (
    <MotionPage>
      <div className="mx-auto grid w-[min(1180px,94vw)] gap-5 py-6">
        <MotionSection>
          <Card>
            <CardHeader>
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="success">Summary Studio</Badge>
                <Badge variant="warning">Character dialogue split</Badge>
                <Badge variant="default">Environment + sentiment</Badge>
                <Badge variant="default">Advanced strategy lab</Badge>
              </div>
              <CardTitle className="mt-2 text-3xl sm:text-4xl">
                Animated conversation summary from cleaned speech.
              </CardTitle>
              <CardDescription>
                This page converts saved transcript sessions into split
                character dialogue with scene setting, sentiment analysis, and
                practical strategy guidance.
              </CardDescription>
            </CardHeader>
          </Card>
        </MotionSection>

        <MotionSection delay={0.06}>
          <Card>
            <CardHeader>
              <CardTitle>Choose Session</CardTitle>
              <CardDescription>
                Select any processed session from Studio/Noise Lab to generate
                animated dialogue insights.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {sessions.length > 0 ? (
                <select
                  value={selectedSession?.id ?? ""}
                  onChange={(event) => setSelectedSessionId(event.target.value)}
                  className="w-full rounded-xl border border-(--stroke) bg-[#fbf8f2] px-3 py-2 text-sm"
                >
                  {sessions.map((session) => (
                    <option key={session.id} value={session.id}>
                      {session.title} •{" "}
                      {new Date(session.createdAt).toLocaleString()}
                    </option>
                  ))}
                </select>
              ) : (
                <p className="text-sm text-(--muted)">
                  No saved transcript sessions found yet. Process audio in
                  Studio or Noise Lab first.
                </p>
              )}
            </CardContent>
          </Card>
        </MotionSection>

        {selectedSession && insights ? (
          <>
            <MotionSection delay={0.12}>
              <section className="grid gap-5 lg:grid-cols-[1.2fr_0.8fr]">
                <Card className="overflow-hidden">
                  <CardHeader>
                    <CardTitle className="inline-flex items-center gap-2">
                      <Theater className="h-5 w-5" />
                      Animated Scene: {insights.mode}
                    </CardTitle>
                    <CardDescription>
                      Environment: {insights.environment} • Mood:{" "}
                      {insights.mood}
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div className="relative overflow-hidden rounded-2xl border border-(--stroke) bg-[radial-gradient(circle_at_20%_20%,#fff8ee_0,#f4eadb_38%,#e9dfce_100%)] p-4">
                      <div className="pointer-events-none absolute -top-8 -right-8 h-36 w-36 rounded-full bg-[#f9ceb5]/60 blur-2xl" />
                      <div className="pointer-events-none absolute -bottom-10 -left-10 h-40 w-40 rounded-full bg-[#b8e4dd]/55 blur-2xl" />

                      <div className="relative z-10 grid gap-3 sm:grid-cols-2">
                        {selectedSession.analysis.scene.characters.map(
                          (character, index) => (
                            <motion.div
                              key={character}
                              initial={{ opacity: 0, y: 10 }}
                              animate={{ opacity: 1, y: 0 }}
                              transition={{
                                delay: index * 0.08,
                                duration: 0.4,
                              }}
                              className="rounded-xl border border-(--stroke) bg-white/70 p-3 backdrop-blur"
                            >
                              <div className="flex items-center gap-3">
                                <motion.div
                                  animate={{ y: [0, -6, 0] }}
                                  transition={{
                                    duration: 2 + index * 0.3,
                                    repeat: Infinity,
                                    ease: "easeInOut",
                                  }}
                                  className="flex h-10 w-10 items-center justify-center rounded-full bg-[#ffe8d6]"
                                >
                                  <Bot className="h-5 w-5" />
                                </motion.div>
                                <div>
                                  <p className="font-semibold">{character}</p>
                                  <p className="text-xs text-(--muted)">
                                    Anime-inspired speaker
                                  </p>
                                </div>
                              </div>
                            </motion.div>
                          ),
                        )}
                      </div>
                    </div>

                    <div className="space-y-3">
                      {insights.dialogue.map((line, index) => {
                        const bubbleTone =
                          line.sentiment === "positive"
                            ? "bg-[#e7f8f4] border-[#b8e4dd]"
                            : line.sentiment === "negative"
                              ? "bg-[#ffefeb] border-[#efc2b8]"
                              : "bg-[#f2f4fb] border-[#d6d7e4]";

                        return (
                          <motion.div
                            key={line.id}
                            initial={{
                              opacity: 0,
                              x: index % 2 === 0 ? -18 : 18,
                            }}
                            animate={{ opacity: 1, x: 0 }}
                            transition={{ delay: index * 0.05, duration: 0.35 }}
                            className={`rounded-xl border p-3 ${bubbleTone}`}
                          >
                            <div className="flex items-center justify-between gap-3">
                              <p className="text-sm font-semibold">
                                {line.speaker}
                              </p>
                              <span className="text-xs uppercase tracking-[0.12em] text-(--muted)">
                                {line.energy} energy
                              </span>
                            </div>
                            <p className="mt-2 text-sm leading-6">
                              {line.text}
                            </p>
                          </motion.div>
                        );
                      })}
                    </div>
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader>
                    <CardTitle>Sentiment Analysis</CardTitle>
                    <CardDescription>
                      Mood score inferred from transcript language in the
                      cleaned-audio session.
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    {sentiment && SentimentIcon ? (
                      <div
                        className={`rounded-xl border p-3 ${sentiment.classes}`}
                      >
                        <div className="flex items-center gap-2 text-sm font-semibold">
                          <SentimentIcon className="h-4 w-4" />
                          {sentiment.label}
                        </div>
                        <p className="mt-1 text-sm">
                          Global sentiment score:{" "}
                          {scorePercent(insights.sentimentScore)} / 100
                        </p>
                      </div>
                    ) : null}

                    <div className="rounded-xl border border-(--stroke) bg-[#fbf8f2] p-3">
                      <p className="text-xs text-(--muted)">
                        Conversation mode
                      </p>
                      <p className="font-semibold capitalize">
                        {insights.mode}
                      </p>
                    </div>

                    <div className="rounded-xl border border-(--stroke) bg-[#fbf8f2] p-3">
                      <p className="text-xs text-(--muted)">Environment</p>
                      <p className="font-semibold capitalize">
                        {insights.environment}
                      </p>
                    </div>

                    <div className="rounded-xl border border-(--stroke) bg-[#fbf8f2] p-3">
                      <p className="text-xs text-(--muted)">Key topics</p>
                      <div className="mt-2 flex flex-wrap gap-2">
                        {insights.keyTopics.length > 0 ? (
                          insights.keyTopics.map((topic) => (
                            <span
                              key={topic}
                              className="rounded-full border border-(--stroke) bg-white px-2 py-1 text-xs"
                            >
                              {topic}
                            </span>
                          ))
                        ) : (
                          <span className="text-sm text-(--muted)">
                            No dominant topics detected.
                          </span>
                        )}
                      </div>
                    </div>

                    {selectedSession.analysis.downloadUrls?.cleanedAudio ? (
                      <div className="rounded-xl border border-(--stroke) bg-[#fbf8f2] p-3">
                        <p className="text-xs text-(--muted)">
                          Cleaned audio reference
                        </p>
                        <audio
                          controls
                          src={
                            selectedSession.analysis.downloadUrls.cleanedAudio
                          }
                          className="mt-2 w-full"
                        />
                      </div>
                    ) : null}
                  </CardContent>
                </Card>
              </section>
            </MotionSection>

            <MotionSection delay={0.18}>
              <section className="grid gap-5 lg:grid-cols-2">
                <Card>
                  <CardHeader>
                    <CardTitle className="inline-flex items-center gap-2">
                      <MessageCircle className="h-5 w-5" />
                      Conversation Beats
                    </CardTitle>
                    <CardDescription>
                      Structured flow so speakers can quickly understand the
                      full conversation.
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-2">
                    {insights.conversationBeats.map((beat) => (
                      <div
                        key={beat}
                        className="rounded-xl border border-(--stroke) bg-[#fbf8f2] px-3 py-2 text-sm"
                      >
                        {beat}
                      </div>
                    ))}
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader>
                    <CardTitle className="inline-flex items-center gap-2">
                      <Sparkles className="h-5 w-5" />
                      Advanced Strategy Lab
                    </CardTitle>
                    <CardDescription>
                      Extra intelligent features for better decision-making
                      after each conversation.
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    <div className="rounded-xl border border-(--stroke) bg-[#fbf8f2] p-3">
                      <p className="text-xs text-(--muted)">
                        Next best question
                      </p>
                      <p className="mt-1 text-sm font-semibold">
                        {insights.nextBestQuestion}
                      </p>
                    </div>

                    <div className="rounded-xl border border-(--stroke) bg-[#fbf8f2] p-3">
                      <p className="text-xs text-(--muted)">Response booster</p>
                      <p className="mt-1 text-sm">{insights.responseBooster}</p>
                    </div>

                    <div className="rounded-xl border border-(--stroke) bg-[#fbf8f2] p-3">
                      <p className="text-xs text-(--muted)">Risk signals</p>
                      <ul className="mt-2 space-y-1 text-sm">
                        {insights.riskSignals.map((risk) => (
                          <li key={risk}>{risk}</li>
                        ))}
                      </ul>
                    </div>
                  </CardContent>
                </Card>
              </section>
            </MotionSection>
          </>
        ) : null}
      </div>
    </MotionPage>
  );
}
