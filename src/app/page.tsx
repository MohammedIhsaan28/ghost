import Link from "next/link";
import {
  ArrowUpRight,
  AudioLines,
  Bot,
  Clock3,
  Code2,
  ScrollText,
  Sparkles,
  Settings2,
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

const featureCards = [
  {
    title: "Studio",
    href: "/studio",
    icon: AudioLines,
    description:
      "Record, clean up, transcribe, and auto-save microphone or file sessions.",
    cta: "Open Studio",
  },
  {
    title: "History",
    href: "/history",
    icon: Clock3,
    description:
      "Browse saved sessions with formatted transcripts and exports.",
    cta: "Review History",
  },
  {
    title: "Noise Lab",
    href: "/noise",
    icon: Waves,
    description:
      "Denoise microphone or uploaded audio and export clean WAV files.",
    cta: "Open Noise Lab",
  },
  {
    title: "Summary",
    href: "/summary",
    icon: ScrollText,
    description:
      "Animate character dialogue, sentiment, and environment from cleaned transcript sessions.",
    cta: "Open Summary",
  },
  {
    title: "Settings",
    href: "/settings",
    icon: Settings2,
    description:
      "Switch models, toggle cleanup, and keep the workflow tuned for noisy audio.",
    cta: "Tune Preferences",
  },
];

const integrationCards = [
  {
    label: "GitHub",
    title: "Markdown exports ready for issues and READMEs",
    description:
      "Copy transcripts as structured markdown and drop them into GitHub conversations.",
    href: "https://github.com",
    icon: Code2,
  },
  {
    label: "Hugging Face",
    title: "Model-aware notes for cards and demos",
    description:
      "The selected Whisper model and cleanup settings are tracked for sharing and review.",
    href: "https://huggingface.co/Xenova/whisper-small.en",
    icon: Bot,
  },
  {
    label: "Hackathon",
    title: "A polished end-to-end demo loop",
    description:
      "Noise reduction, local persistence, and readable summaries keep the product presentable.",
    href: "/studio",
    icon: Sparkles,
  },
];

export default function HomePage() {
  return (
    <MotionPage>
      <div className="mx-auto grid w-[min(1180px,94vw)] gap-5 py-6">
        <MotionSection>
          <Card className="overflow-hidden">
            <CardHeader>
              <div className="flex flex-wrap items-center gap-2">
                <Badge className="w-fit" variant="success">
                  Echo Desk
                </Badge>
                <Badge variant="warning">Noise cleanup</Badge>
                <Badge variant="default">Whisper Small</Badge>
                <Badge variant="default">GitHub + Hugging Face</Badge>
              </div>
              <CardTitle className="mt-2 text-3xl sm:text-5xl">
                A voice workspace built to win a hackathon.
              </CardTitle>
              <CardDescription className="max-w-3xl text-base sm:text-lg">
                Transcribe speech, clean up noisy recordings, save sessions
                locally, and turn the output into markdown that is ready for
                GitHub or model notes.
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-wrap items-center gap-3">
              <Link href="/studio">
                <Button className="h-11 px-5">
                  <Sparkles className="mr-2 h-4 w-4" /> Launch Studio
                </Button>
              </Link>
              <Link href="/noise">
                <Button variant="secondary" className="h-11 px-5">
                  <Waves className="mr-2 h-4 w-4" /> Try Noise Lab
                </Button>
              </Link>
              <Link href="/history">
                <Button variant="secondary" className="h-11 px-5">
                  View Saved Sessions
                </Button>
              </Link>
              <Link href="/summary">
                <Button variant="secondary" className="h-11 px-5">
                  Open Summary
                </Button>
              </Link>
            </CardContent>
          </Card>
        </MotionSection>

        <MotionSection delay={0.06}>
          <section className="grid gap-5 md:grid-cols-2 lg:grid-cols-4">
            {featureCards.map((card) => {
              const Icon = card.icon;

              return (
                <Card key={card.href} className="h-full">
                  <CardHeader>
                    <div className="mb-2 inline-flex h-10 w-10 items-center justify-center rounded-xl border border-(--stroke) bg-[#fbf8f2]">
                      <Icon className="h-5 w-5" />
                    </div>
                    <CardTitle>{card.title}</CardTitle>
                    <CardDescription>{card.description}</CardDescription>
                  </CardHeader>
                  <CardContent>
                    <Link href={card.href}>
                      <Button variant="secondary">{card.cta}</Button>
                    </Link>
                  </CardContent>
                </Card>
              );
            })}
          </section>
        </MotionSection>

        <MotionSection delay={0.12}>
          <section className="grid gap-5 lg:grid-cols-3">
            {integrationCards.map((item) => {
              const Icon = item.icon;
              const external = item.href.startsWith("http");

              return (
                <Card key={item.title} className="h-full">
                  <CardHeader>
                    <div className="flex items-center gap-2 text-xs uppercase tracking-[0.16em] text-(--accent-alt)">
                      <Icon className="h-4 w-4" />
                      {item.label}
                    </div>
                    <CardTitle className="text-xl">{item.title}</CardTitle>
                    <CardDescription>{item.description}</CardDescription>
                  </CardHeader>
                  <CardContent>
                    {external ? (
                      <a
                        href={item.href}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-2 text-sm font-semibold text-[#145850]"
                      >
                        Open link
                        <ArrowUpRight className="h-4 w-4" />
                      </a>
                    ) : (
                      <Link
                        href={item.href}
                        className="inline-flex items-center gap-2 text-sm font-semibold text-[#145850]"
                      >
                        Open Studio
                        <ArrowUpRight className="h-4 w-4" />
                      </Link>
                    )}
                  </CardContent>
                </Card>
              );
            })}
          </section>
        </MotionSection>
      </div>
    </MotionPage>
  );
}
