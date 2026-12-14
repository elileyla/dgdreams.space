"use client";

import { useEffect, useState } from "react";
import { useAccount } from "wagmi";
import { useConnectModal } from "@rainbow-me/rainbowkit";
import { ArrowRight, Check, Loader2, Wallet } from "lucide-react";

import Image from "next/image";
import Favorites from "../universe/Favorites";
import Cabin from "../universe/Cabin";
import FlightLog from "../universe/FlightLog";
import WeekDots from "@/components/ui/WeekDots";

import ActivityHistory from "./ActivityHistory";
import { BADGE_TIERS } from "@/lib/soulbound";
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

export default function TodayHero({ variant = "full" }: TodayHeroProps) {
  const { isConnected } = useAccount();
  const { openConnectModal } = useConnectModal();
  const {
    network,
    account,
    probing,
    contract,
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

  const [selected, setSelected] = useState<MissionId>("checkIn");
  const [weekLog, setWeekLog] = useState<Record<string, true>>({});
  const { countdown, day } = useUtcDay();

  // The week strip is a local record; refresh it whenever a mission lands.
  useEffect(() => {
    setWeekLog(readWeekLog());
  }, [doneCount, day]);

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

  const nextTier = BADGE_TIERS.find(t => t.threshold > streak);
  const ringMax = nextTier?.threshold ?? BADGE_TIERS[BADGE_TIERS.length - 1].threshold;
  const next = missions.find(m => !m.done);
  const guidance = !contract ? "Pick a live network to use daily missions."
    : !isConnected ? `Connect your wallet to ${network?.name ?? "this network"} to start. Each mission needs a separate confirmation.`
    : busy ? "Waiting for confirmation. You can follow the transaction in your wallet."
    : probing ? "Checking today’s activity…"
    : allDone ? "All three missions are complete. Come back after the UTC reset."
    : activeDone ? `${active.label} is complete. Select ${next?.label} to continue.`
    : `${active.blurb} on ${network?.name}. Review the gas fee in your wallet before confirming.`;
  return (
    <section className="orbit-dashboard" aria-label="Today" data-size={variant}>
      <Cabin key={account}/>
      <div className="today-panel p-4 sm:p-7 lg:p-8">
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

        <Favorites/>
        <div className="daily-overview">
          <div>Today<strong>{doneCount} / {missions.length}</strong></div>
          <div>Actions<strong>{isConnected ? totalActions : "—"}</strong></div>
          <div>UTC reset in<strong>{countdown}</strong></div>
        </div>
        <div className="orbit-grid" role="group" aria-label="Choose a mission">
          {missions.map(m => (
            <button type="button" key={m.id} data-kind={m.id}
              disabled={busy !== null} aria-pressed={selected === m.id}
              onClick={() => setSelected(m.id)}>
              <Image unoptimized src={"/orbit/"+m.id+".webp"} alt="" width={148} height={148}/>
              <strong>{m.label}</strong>
              <span>{m.done ? "✓ Done" : busy === m.id ? "Sending" : selected === m.id ? "Selected" : "Select"}</span>
            </button>
          ))}
        </div>
        <div className="orbit-run">
          <div aria-live="polite">
            <p className="orbit-tag">Dreamy / {active.label}</p>
            <p>{guidance}</p>
            {error && <p role="alert" style={{color:"var(--danger)"}}>{error}</p>}
            {isConnected && !busy && !probing && activeDone && next &&
              <button type="button" className="orbit-link" onClick={() => setSelected(next.id)}>Select {next.label} →</button>}
          </div>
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
              disabled={isConnected && (!contract || probing || allDone || activeDone || busy !== null)}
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
        <div className="orbit-week">
          <div>
            <strong>{isConnected ? streak : "—"} day streak</strong>
            <p>{!isConnected ? "Connect to see your streak" : nextTier ? nextTier.label + " · " + (ringMax - streak) + "d to go" : "Legend reached"}</p>
          </div>
          <WeekDots completed={weekLog} />
        </div>
        <FlightLog key={account} wallet={account}/>
        <ActivityHistory day={day} log={weekLog} />
      </div>
    </section>
  );
}
