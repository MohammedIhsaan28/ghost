"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  AudioLines,
  Clock3,
  Home,
  ScrollText,
  Settings2,
  Waves,
} from "lucide-react";

import { cn } from "@/lib/utils";

const nav = [
  { href: "/", label: "Home", icon: Home },
  { href: "/studio", label: "Studio", icon: AudioLines },
  { href: "/summary", label: "Summary", icon: ScrollText },
  { href: "/noise", label: "Noise Lab", icon: Waves },
  { href: "/history", label: "History", icon: Clock3 },
  { href: "/settings", label: "Settings", icon: Settings2 },
];

export function TopNav() {
  const pathname = usePathname();

  return (
    <header className="sticky top-0 z-30 border-b border-(--stroke) bg-(--background)/85 backdrop-blur">
      <div className="mx-auto flex w-[min(1180px,94vw)] items-center justify-between py-3">
        <div>
          <p className="text-xs uppercase tracking-[0.18em] text-(--accent-alt)">
            Echo Desk
          </p>
          <p className="text-sm text-(--muted)">Voice Workspace</p>
        </div>
        <nav className="flex items-center gap-1">
          {nav.map((item) => {
            const Icon = item.icon;
            const active = pathname === item.href;

            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "inline-flex items-center gap-2 rounded-xl px-3 py-2 text-sm font-medium transition-colors",
                  active
                    ? "bg-[#fff1e7] text-[#8b3e17]"
                    : "text-foreground hover:bg-[#f1e7d9]",
                )}
              >
                <Icon className="h-4 w-4" />
                <span className="hidden sm:inline">{item.label}</span>
              </Link>
            );
          })}
        </nav>
      </div>
    </header>
  );
}
