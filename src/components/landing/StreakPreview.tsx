"use client";

import { useEffect, useState } from "react";
import { BADGE_TIERS } from "@/lib/soulbound";
import { CheckCircle2, Circle, Flame, Trophy } from "lucide-react";

// Example progress only. The reset timer uses the actual UTC clock.
const RITUALS = [
  { label: "Check-in", done: true },
  { label: "GM", done: true },
  { label: "GN", done: false },
];

function useTimeToUtcMidnight() {
  const [label, setLabel] = useState("--:--:--");
  useEffect(() => {
    const tick = () => {
      const now = new Date();
      const midnight = new Date(now);
      midnight.setUTCHours(24, 0, 0, 0);
      const ms = Math.max(0, midnight.getTime() - now.getTime());
      const h = Math.floor(ms / 3_600_000);
      const m = Math.floor((ms % 3_600_000) / 60_000);
      const s = Math.floor((ms % 60_000) / 1000);
      const pad = (n: number) => String(n).padStart(2, "0");
      setLabel(`${pad(h)}:${pad(m)}:${pad(s)}`);
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, []);
  return label;
}

export default function StreakPreview() {
  const countdown = useTimeToUtcMidnight();
  const done = RITUALS.filter((r) => r.done).length;
  const streakDays = 6;
  const nextBadge = BADGE_TIERS.find((tier) => tier.threshold > streakDays);
  const remaining = nextBadge ? nextBadge.threshold - streakDays : 0;
  const progress = nextBadge ? streakDays / nextBadge.threshold : 1;
  const ring = 2 * Math.PI * 26;
  const ringOffset = ring * (1 - progress);

  return (
    <div
      className="surface streak-preview-card w-full max-w-md p-4 sm:p-6 text-left"
      aria-label="Streak preview"
      style={{ boxShadow: "var(--shadow-md), 0 0 32px rgba(198, 242, 78, 0.12)" }}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <span className="kicker">Today&apos;s ritual · Preview</span>
        <span className="badge badge-live">
          <span className="status-dot status-dot-green" />
          Resets 00:00 UTC
        </span>
      </div>

      <div className="mt-5 flex items-center gap-5">
        <div className="relative shrink-0" aria-hidden>
          <svg width="72" height="72" viewBox="0 0 72 72">
            <defs>
              <linearGradient id="dg-streak-ring" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="var(--accent)" />
                <stop offset="100%" stopColor="var(--mint)" />
              </linearGradient>
            </defs>
            <circle cx="36" cy="36" r="26" fill="none" stroke="var(--bg-strong)" strokeWidth="6" />
            <circle
              cx="36"
              cy="36"
              r="26"
              fill="none"
              stroke="url(#dg-streak-ring)"
              strokeWidth="6"
              strokeLinecap="round"
              strokeDasharray={ring}
              strokeDashoffset={ringOffset}
              transform="rotate(-90 36 36)"
              style={{ filter: "drop-shadow(0 0 6px rgba(198, 242, 78, 0.5))" }}
            />
          </svg>
          <span
            className="absolute inset-0 grid place-items-center text-[20px] font-bold"
            style={{ color: "var(--text-bright)" }}
          >
            {streakDays}d
          </span>
        </div>
        <div>
          <p className="font-bold text-[16px]" style={{ color: "var(--text-bright)" }}>
            <Flame
              className="mr-1 inline w-4 h-4"
              strokeWidth={2}
              style={{ color: "var(--accent)" }}
            />
            {streakDays}-day streak
          </p>
          <p className="mt-1 text-[14px] leading-relaxed" style={{ color: "var(--text-secondary)" }}>
            {nextBadge
              ? `${remaining} more ${remaining === 1 ? "day" : "days"} to ${nextBadge.label}`
              : "Highest tier reached"}
          </p>
          <div className="progress-bar mt-3" aria-hidden>
            <div className="progress-fill" style={{ width: `${(progress) * 100}%` }} />
          </div>
        </div>
      </div>

      <ul className="mt-5 grid gap-2">
        {RITUALS.map((r) => (
          <li
            key={r.label}
            className="flex items-center justify-between rounded-[12px] px-3 py-2.5 text-[14px] font-medium"
            style={{
              background: "var(--bg-subtle)",
              border: "1px solid var(--border-default)",
              color: r.done ? "var(--text-bright)" : "var(--text-secondary)",
            }}
          >
            <span className="flex items-center gap-2">
              {r.done ? (
                <CheckCircle2 className="w-4 h-4" style={{ color: "var(--success)" }} />
              ) : (
                <Circle className="w-4 h-4" style={{ color: "var(--text-faint)" }} />
              )}
              {r.label}
            </span>
            <span className="font-mono text-[12px]" style={{ color: "var(--text-secondary)" }}>
              {r.done ? "Done" : "To do"}
            </span>
          </li>
        ))}
      </ul>

      <div
        className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-[12px] px-3 py-2.5 text-[13px]"
        style={{ background: "var(--bg-subtle)", color: "var(--text-secondary)" }}
      >
        <span>
          New day in <span className="font-mono font-semibold" style={{ color: "var(--text-bright)" }}>{countdown}</span>
        </span>
        <span className="font-mono">{done}/{RITUALS.length} done</span>
      </div>

      <a href="#badges" className="btn-ghost mt-4 w-full">
        <Trophy aria-hidden className="w-4 h-4" />
        Explore badge tiers
      </a>
    </div>
  );
}
