"use client";

import { useEffect, useState } from "react";
import { useAccount } from "wagmi";
import { useConnectModal } from "@rainbow-me/rainbowkit";
import { ArrowRight, Check, Loader2, Wallet } from "lucide-react";

import ProgressRing from "@/components/ui/ProgressRing";
import WeekDots from "@/components/ui/WeekDots";
import SegmentedControl from "@/components/ui/SegmentedControl";
import { NetworkChip } from "@/components/ritual/NetworkPicker";
import { useRitual } from "@/hooks/useRitual";
import { useUtcDay } from "@/hooks/useUtcDay";
import { readWeekLog, type MissionId } from "@/lib/ritual";
import { getExplorerUrl } from "@/utils/transactions";

/** "Tuesday, 22 October" — the day, spelled out. */
function formatToday(now: Date): string {
  return now.toLocaleDateString("en-GB", {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: "UTC",
  });
}

/** "Good evening" — a greeting, not a status line. */
function greeting(now: Date): string {
  const hour = now.getUTCHours();
  if (hour < 5) return "Good night";
  if (hour < 12) return "Good morning";
  if (hour < 18) return "Good afternoon";
  return "Good evening";
}

interface TodayHeroProps {
  /** "full" is the page-height hero, "compact" is the smaller variant */
  variant?: "full" | "compact";
}

/**
 * TodayHero — the one card the whole product is built around.
 *
 * Date, the streak in a ring, the week strip, one segmented control for the
 * three missions, one lime button. Everything else on the page is a
 * consequence of what happens here.
 *
 * Step 4: a lime→mint→cyan hairline across the top of the card — the same
 * small accent the landing header uses — and the ring/segmented control
 * now glow. The date stays in Manrope: Monoton at this size would be
 * illegible, so the neon accent is reserved for the hero word on the
 * landing page, not for dates or labels here.
 */
export default function TodayHero({ variant = "full" }: TodayHeroProps) {
  const { isConnected } = useAccount();
  const { openConnectModal } = useConnectModal();
  const {
    network,
    missions,
    doneCount,
    allDone,
    streak,
    totalActions,
    busy,
    error,
    lastHash,
    runMission,
  } = useRitual();

  const [selected, setSelected] = useState<MissionId>("gm");
  const [weekLog, setWeekLog] = useState<Record<string, true>>({});
  const { countdown, day } = useUtcDay();

  // The week strip is a local record; refresh it whenever a mission lands.
  useEffect(() => {
    setWeekLog(readWeekLog());
  }, [doneCount]);

  // The date and greeting are wall-clock values: rendering them from
  // `new Date()` at module/prerender time bakes the BUILD date into the
  // static HTML (a hydration mismatch on every load) and keeps showing a
  // stale greeting until the edge cache expires. Render a placeholder on the
  // server, the real values only after mount, and re-derive them when the
  // UTC day flips so a page left open overnight rolls over too.
  const [today, setToday] = useState<Date | null>(null);
  useEffect(() => {
    setToday(new Date());
  }, [day]);
  const active = missions.find((m) => m.id === selected) ?? missions[0];
  const activeDone = active?.done ?? false;

  const onRun = () => {
    if (!isConnected) {
      openConnectModal?.();
      return;
    }
    void runMission(selected);
  };

  const ringMax = 7;
  const ringValue = Math.min(streak, ringMax);
  const full = variant === "full";

  return (
    <section
      className="rounded-[24px] overflow-hidden"
      style={{
        background: "var(--bg-card)",
        border: "1px solid var(--border-default)",
        boxShadow: "var(--shadow-md)",
      }}
      aria-label="Today"
    >
      <div
        aria-hidden
        className="h-[3px] shrink-0"
        style={{
          background:
            "linear-gradient(90deg, var(--accent), var(--mint), var(--cyan))",
        }}
      />
      <div className="p-5 sm:p-7 lg:p-9 h-full flex flex-col">
        {/* ── date row ── */}
        <div className="flex items-start justify-between gap-4 flex-wrap">
          <div>
            <p className="kicker">{today ? greeting(today) : "\u00A0"}</p>
            <h1
              className="mt-1 text-[20px] sm:text-[32px] font-bold"
              style={{ color: "var(--text-bright)" }}
            >
              {today ? formatToday(today) : "\u00A0"}
            </h1>
          </div>
          <NetworkChip />
        </div>

        {/* ── the number and the three missions ── */}
        <div className="mt-6 lg:mt-8 flex flex-col sm:flex-row sm:items-center gap-6 lg:gap-10">
          <ProgressRing
            value={ringValue}
            max={ringMax}
            size={full ? 168 : 132}
            stroke={8}
            caption="day streak"
          >
            {/* Plain text, not a motion span: the streak number is the
                first thing on the page and must paint with the HTML. */}
            <span
              className="font-mono font-medium leading-none tabular-nums"
              style={{
                fontSize: full ? 72 : 48,
                letterSpacing: "-0.05em",
                color: "var(--text-bright)",
              }}
            >
              {isConnected ? streak : "—"}
            </span>
          </ProgressRing>

          <div className="min-w-0 flex-1 w-full">
            <SegmentedControl
              options={missions.map((m) => ({
                value: m.id,
                label: m.label,
                state: m.done ? "done" : "idle",
              }))}
              value={selected}
              onChange={setSelected}
              ariaLabel="Choose a mission"
            />
            <p
              className="mt-3 text-[14px] leading-relaxed max-w-md"
              style={{ color: "var(--text-secondary)" }}
            >
              {isConnected
                ? activeDone
                  ? `${active.label} is already on chain today. Pick another one, or enjoy the streak.`
                  : `${active.blurb} — one transaction, ${active.points} points.`
                : "Connect a wallet to run today's missions and start a streak."}
            </p>

            <div
              className="mt-5 flex items-center gap-6 text-[14px] flex-wrap"
              style={{ color: "var(--text-tertiary)" }}
            >
              <span>
                Today{" "}
                <span className="font-medium tabular-nums" style={{ color: "var(--text-primary)" }}>
                  {doneCount}/3
                </span>
              </span>
              <span>
                Actions{" "}
                <span className="font-mono font-medium tabular-nums" style={{ color: "var(--text-primary)" }}>
                  {isConnected ? totalActions : 0}
                </span>
              </span>
              <span>
                Resets in{" "}
                <span className="font-mono font-medium tabular-nums" style={{ color: "var(--text-primary)" }}>
                  {countdown}
                </span>
              </span>
            </div>

            <div className="mt-6">
              <WeekDots completed={weekLog} />
              <p
                className="mt-4 text-[12px] leading-relaxed"
                style={{ color: "var(--text-faint)" }}
              >
                A full day is worth 65 points — Check in 15, GM 25, GN 25 —
                and a Bronze soulbound badge. The day resets at 00:00 UTC.
              </p>
            </div>
          </div>
        </div>

        {/* ── one error line, one button ──
            This is the ONE primary Connect on the page. The cards below
            (Run all six, Counter, Badge) do not repeat it — they show a
            disabled state and point back here instead. */}
        <div className="mt-auto pt-7 flex items-end justify-between gap-6 flex-wrap">
          {error ? (
            <p
              className="text-[14px] max-w-sm"
              style={{ color: "var(--danger)" }}
            >
              {error}
            </p>
          ) : (
            <p
              className="text-[14px] max-w-sm"
              style={{ color: "var(--text-faint)" }}
            >
              {isConnected
                ? allDone
                  ? "Today is done. See you tomorrow."
                  : "Three transactions. Once a day. That's the whole habit."
                : "No account, no email. Just a wallet."}
            </p>
          )}

          <div className="flex items-center gap-4">
            {lastHash && network ? (
              <a
                href={getExplorerUrl(network, lastHash, "tx")}
                target="_blank"
                rel="noopener noreferrer"
                className="text-[12px] font-mono hover:underline"
                style={{ color: "var(--text-faint)" }}
              >
                last tx ↗
              </a>
            ) : null}

            <button
              type="button"
              onClick={onRun}
              disabled={isConnected && (allDone || busy !== null)}
              className="btn-primary min-w-[172px]"
            >
              {busy ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Sending
                </>
              ) : !isConnected ? (
                <>
                  <Wallet className="w-4 h-4" />
                  Connect wallet
                </>
              ) : allDone ? (
                <>
                  <Check className="w-4 h-4" />
                  All done
                </>
              ) : activeDone ? (
                <>
                  <Check className="w-4 h-4" />
                  {active.label} done
                </>
              ) : (
                <>
                  Run {active.label}
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
