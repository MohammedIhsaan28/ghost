"use client";

import { useState } from "react";

import { ArrowUpRight, Code2, Sparkles } from "lucide-react";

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
import { SPEECH_MODELS, type SpeechModelId } from "@/lib/speech/preferences";
import {
  DEFAULT_SPEECH_PREFERENCES,
  loadSpeechPreferences,
  saveSpeechPreferences,
} from "@/lib/speech/preferences";

export default function SettingsPage() {
  const [modelId, setModelId] = useState<SpeechModelId>(() => {
    return loadSpeechPreferences().modelId;
  });
  const [smartCleanup, setSmartCleanup] = useState(() => {
    return loadSpeechPreferences().smartCleanup;
  });
  const [savedAt, setSavedAt] = useState<string>("");

  function savePreferences() {
    saveSpeechPreferences({ modelId, smartCleanup });
    setSavedAt(new Date().toLocaleTimeString());
  }

  function restoreDefaults() {
    const defaults = DEFAULT_SPEECH_PREFERENCES;
    setModelId(defaults.modelId);
    setSmartCleanup(defaults.smartCleanup);
    saveSpeechPreferences(defaults);
    setSavedAt(new Date().toLocaleTimeString());
  }

  return (
    <MotionPage>
      <div className="mx-auto grid w-[min(1180px,94vw)] gap-5 py-6">
        <MotionSection>
          <Card>
            <CardHeader>
              <Badge className="w-fit" variant="success">
                Settings
              </Badge>
              <CardTitle className="mt-2 text-3xl">
                Workspace Preferences
              </CardTitle>
              <CardDescription>
                Tune the model, cleanup pipeline, and export helpers that power
                the studio.
              </CardDescription>
            </CardHeader>
          </Card>
        </MotionSection>

        <MotionSection delay={0.08}>
          <section className="grid gap-5 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>Transcription Defaults</CardTitle>
                <CardDescription>
                  These settings are saved locally and used for future sessions.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="space-y-2">
                  <p className="text-xs text-(--muted)">ASR model</p>
                  <div className="grid gap-2">
                    {SPEECH_MODELS.map((model) => (
                      <button
                        key={model.id}
                        type="button"
                        onClick={() => setModelId(model.id)}
                        className={
                          modelId === model.id
                            ? "rounded-xl border border-(--accent) bg-[#fff2e9] p-3 text-left transition-colors"
                            : "rounded-xl border border-(--stroke) bg-[#fbf8f2] p-3 text-left transition-colors hover:bg-[#fff6eb]"
                        }
                      >
                        <div className="flex items-center justify-between gap-3">
                          <div>
                            <p className="font-semibold">{model.label}</p>
                            <p className="text-sm text-(--muted)">
                              {model.description}
                            </p>
                          </div>
                          {model.recommended ? (
                            <Badge variant="success">Recommended</Badge>
                          ) : null}
                        </div>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="rounded-xl border border-(--stroke) bg-[#fbf8f2] p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="font-semibold">Smart cleanup</p>
                      <p className="text-sm text-(--muted)">
                        Normalizes volume and trims quiet edges before
                        transcription.
                      </p>
                    </div>
                    <Button
                      variant={smartCleanup ? "default" : "secondary"}
                      size="sm"
                      onClick={() => setSmartCleanup((value) => !value)}
                    >
                      {smartCleanup ? "Enabled" : "Disabled"}
                    </Button>
                  </div>
                </div>

                <div className="flex flex-wrap gap-2">
                  <Button onClick={savePreferences}>Save preferences</Button>
                  <Button variant="secondary" onClick={restoreDefaults}>
                    Restore defaults
                  </Button>
                </div>

                {savedAt ? (
                  <p className="text-sm text-(--muted)">Saved at {savedAt}.</p>
                ) : null}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Integration shortcuts</CardTitle>
                <CardDescription>
                  Handy entry points for sharing, writing up, and presenting the
                  project.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="rounded-xl border border-(--stroke) bg-[#fbf8f2] p-4">
                  <div className="flex items-center gap-2 text-sm font-semibold">
                    <Code2 className="h-4 w-4" />
                    GitHub-ready exports
                  </div>
                  <p className="mt-2 text-sm text-(--muted)">
                    Copy markdown, attach transcripts to issues, or download
                    session notes for a repo README.
                  </p>
                </div>

                <div className="rounded-xl border border-(--stroke) bg-[#fbf8f2] p-4">
                  <div className="flex items-center gap-2 text-sm font-semibold">
                    <Sparkles className="h-4 w-4" />
                    Hugging Face model notes
                  </div>
                  <p className="mt-2 text-sm text-(--muted)">
                    Keep model-specific metadata in markdown so a demo can be
                    moved into a model card quickly.
                  </p>
                  <a
                    href="https://huggingface.co/Xenova/whisper-small.en"
                    target="_blank"
                    rel="noreferrer"
                    className="mt-3 inline-flex items-center gap-2 text-sm font-semibold text-[#145850]"
                  >
                    Open the model on Hugging Face
                    <ArrowUpRight className="h-4 w-4" />
                  </a>
                </div>

                <div className="rounded-xl border border-(--stroke) bg-[#fbf8f2] p-4">
                  <div className="flex items-center gap-2 text-sm font-semibold">
                    <Sparkles className="h-4 w-4" />
                    Backend model chain
                  </div>
                  <p className="mt-2 text-sm text-(--muted)">
                    DeepFilterNet2 cleans the audio, Whisper handles speech
                    recognition, and the summarizer condenses the refined
                    transcript before the result is stored in history.
                  </p>
                </div>

                <div className="rounded-xl border border-(--stroke) bg-[#fbf8f2] p-4 text-sm text-(--muted)">
                  <p className="font-semibold text-foreground">
                    Designed for a polished demo loop
                  </p>
                  <p className="mt-2">
                    The studio auto-saves, the history page reads real content,
                    and the cleaner ASR pipeline handles rougher audio better.
                  </p>
                </div>
              </CardContent>
            </Card>
          </section>
        </MotionSection>
      </div>
    </MotionPage>
  );
}
