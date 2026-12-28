"use client";

/**
 * TonNetworkCard — the TON / GRAM mainnet daily ritual.
 *
 * Mirrors SolanaNetworkCard and SuiNetworkCard: streak ring, Check-in/GM/GN
 * segmented control with done ticks, stats row, Run {selected} + Run all 3.
 * Loaded ONLY through TonWalletBridge (next/dynamic, first Non-EVM tab open).
 *
 * The first mission transaction carries `stateInit` and deploys the user's
 * own streak contract; later missions just carry the mission payload.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Image from "next/image";
import { Check, Loader2, Wallet } from "lucide-react";
import { useIsConnectionRestored, useTonAddress, useTonConnectUI } from "@tonconnect/ui-react";

import ProgressRing from "@/components/ui/ProgressRing";
import SegmentedControl from "@/components/ui/SegmentedControl";
import UtcCountdown from "@/components/ui/UtcCountdown";
import { useUtcDay } from "@/hooks/useUtcDay";
import { MISSIONS, type MissionId } from "@/lib/ritual";
import { TON_DEPLOY_VALUE_NANO, TON_MISSION_VALUE_NANO, TON_NETWORK } from "@/config/ton";
import {
  MISSION_BIT,
  contractFor,
  describeTonError,
  fetchStreakState,
  isDuplicateMissionError,
  payloadFor,
  type StreakState,
} from "@/components/ton/streakClient";

type LoadStatus = "idle" | "loading" | "ready" | "unknown";

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export default function TonNetworkCard() {
  const [tonConnectUi] = useTonConnectUI();
  const address = useTonAddress();
  const restored = useIsConnectionRestored();
  const connected = restored && Boolean(address);

  const { day } = useUtcDay();
  const [selected, setSelected] = useState<MissionId>("gm");
  const [chainState, setChainState] = useState<StreakState | null>(null);
  const [loadStatus, setLoadStatus] = useState<LoadStatus>("idle");
  const [optimistic, setOptimistic] = useState<ReadonlySet<MissionId>>(new Set());
  const [busy, setBusy] = useState<"single" | "all" | null>(null);
  const [error, setError] = useState<string | null>(null);

  const readSeq = useRef(0);

  const refresh = useCallback(async () => {
    if (!address) return;
    const seq = ++readSeq.current;
    setLoadStatus((prev) => (prev === "ready" ? prev : "loading"));
    for (const delay of [0, 2_500, 5_000]) {
      if (delay) await sleep(delay);
      if (seq !== readSeq.current) return;
      try {
        const state = await fetchStreakState(address);
        if (seq !== readSeq.current) return;
        setChainState(state);
        setLoadStatus("ready");
        return;
      } catch {
        /* next attempt */
      }
    }
    if (seq === readSeq.current) setLoadStatus("unknown");
  }, [address]);

  useEffect(() => {
    setOptimistic(new Set());
    setError(null);
    if (connected && address) {
      void refresh();
    } else {
      readSeq.current++;
      setChainState(null);
      setLoadStatus("idle");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [connected, address, day]);

  /* ── derived mission state ── */

  const chainDone = useMemo(() => {
    const done = new Set<MissionId>();
    if (chainState?.exists && chainState.lastDay === day) {
      for (const mission of MISSIONS) {
        if (chainState.todayMask & (1 << MISSION_BIT[mission.id])) done.add(mission.id);
      }
    }
    return done;
  }, [chainState, day]);

  const done = useMemo(
    () => new Set<MissionId>([...chainDone, ...optimistic]),
    [chainDone, optimistic],
  );
  const doneCount = done.size;
  const allDone = doneCount >= MISSIONS.length;
  const remaining = MISSIONS.filter((m) => !done.has(m.id)).map((m) => m.id);

  const streak =
    chainState?.exists && chainState.lastDay >= day - 1 ? chainState.streakDays : 0;
  const points = chainState?.exists ? chainState.totalPoints : 0;

  const active = MISSIONS.find((m) => m.id === selected) ?? MISSIONS[0];
  const activeDone = done.has(active.id);

  const contract = useMemo(() => {
    try {
      return address ? contractFor(address) : null;
    } catch {
      return null;
    }
  }, [address]);

  const run = useCallback(
    async (missions: MissionId[], kind: "single" | "all") => {
      if (!address || !contract || busy || missions.length === 0) return;
      setBusy(kind);
      setError(null);
      // First mission deploys the contract via stateInit; later ones don't.
      // A local latch avoids sending stateInit twice during a "Run all" loop
      // before the async RPC read catches up.
      let needsDeploy = !chainState?.exists;
      for (const mission of missions) {
        setOptimistic((prev) => new Set([...prev, mission]));
        try {
          await tonConnectUi.sendTransaction({
            validUntil: Math.floor(Date.now() / 1000) + 300,
            network: TON_NETWORK,
            messages: [
              {
                address: contract.address.toString({ urlSafe: true, bounceable: true }),
                amount: needsDeploy ? TON_DEPLOY_VALUE_NANO : TON_MISSION_VALUE_NANO,
                payload: payloadFor(mission),
                ...(needsDeploy ? { stateInit: contract.stateInit } : {}),
              },
            ],
          });
          needsDeploy = false;
          // TON is async: give the message ~3s to land before re-reading.
          await sleep(3_000);
          await refresh();
        } catch (err) {
          if (isDuplicateMissionError(err)) continue;
          setOptimistic((prev) => {
            const next = new Set(prev);
            if (!chainDone.has(mission)) next.delete(mission);
            return next;
          });
          setError(describeTonError(err));
          break;
        }
      }
      await sleep(1_500);
      void refresh();
      setBusy(null);
    },
    [address, contract, busy, tonConnectUi, chainState, chainDone, refresh],
  );

  const shortAddress = address
    ? `${address.slice(0, 6)}…${address.slice(-4)}`
    : null;
  const contractUrl = contract
    ? `https://tonviewer.com/${contract.address.toString({ urlSafe: true, bounceable: true })}`
    : null;

  return (
    <section
      className="rounded-[24px] overflow-hidden"
      style={{
        background: "var(--bg-card)",
        border: "1px solid var(--border-default)",
        boxShadow: "var(--shadow-md)",
      }}
      aria-label="TON"
    >
      <div
        aria-hidden
        className="h-[3px] shrink-0"
        style={{
          background:
            "linear-gradient(90deg, var(--accent), var(--mint), var(--cyan))",
        }}
      />
      <div className="p-5 sm:p-7 lg:p-9 flex flex-col">
        {/* ── header row ── */}
        <div className="flex items-start justify-between gap-4 flex-wrap">
          <div className="flex items-center gap-3">
            <Image
              src="/logos/ton.svg"
              alt=""
              width={28}
              height={28}
              className="shrink-0"
            />
            <div>
              <p className="kicker">Non-EVM</p>
              <h2
                className="mt-1 text-[20px] sm:text-[32px] font-bold"
                style={{ color: "var(--text-bright)" }}
              >
                TON · GRAM
                <span
                  className="ml-2 text-[12px] font-semibold uppercase tracking-wide px-2 py-1 rounded-full align-middle"
                  style={{
                    background: "var(--mint-soft)",
                    border:
                      "1px solid color-mix(in srgb, var(--mint) 40%, transparent)",
                    color: "var(--mint)",
                  }}
                >
                  Mainnet
                </span>
              </h2>
            </div>
          </div>

          {connected && shortAddress ? (
            <div className="flex items-center gap-2">
              <span
                className="text-[12px] font-mono px-2.5 py-1.5 rounded-full"
                style={{
                  background: "var(--bg-subtle)",
                  border: "1px solid var(--border-default)",
                  color: "var(--text-secondary)",
                }}
                title={address ?? undefined}
              >
                {shortAddress}
              </span>
              <button
                type="button"
                onClick={() => void tonConnectUi.disconnect()}
                className="text-[12px] font-medium px-2.5 py-1.5 rounded-full transition-colors"
                style={{ color: "var(--text-tertiary)" }}
              >
                Disconnect
              </button>
            </div>
          ) : null}
        </div>

        {/* ── ring + missions ── */}
        <div className="mt-6 lg:mt-8 flex flex-col sm:flex-row sm:items-center gap-6 lg:gap-10">
          <ProgressRing
            value={Math.min(streak, 7)}
            max={7}
            size={168}
            stroke={8}
            caption="day streak"
          >
            <span
              className="font-mono font-medium leading-none tabular-nums"
              style={{
                fontSize: 72,
                letterSpacing: "-0.05em",
                color: "var(--text-bright)",
              }}
            >
              {connected && loadStatus !== "unknown" ? streak : "—"}
            </span>
          </ProgressRing>

          <div className="min-w-0 flex-1 w-full">
            <SegmentedControl
              options={MISSIONS.map((m) => ({
                value: m.id,
                label: m.label,
                state: done.has(m.id) ? "done" : "idle",
              }))}
              value={selected}
              onChange={setSelected}
              ariaLabel="Choose a TON mission"
            />
            <p
              className="mt-3 text-[14px] leading-relaxed max-w-md"
              style={{ color: "var(--text-secondary)" }}
            >
              {!connected
                ? "Connect a TON wallet to run today's missions and start a streak."
                : activeDone
                  ? `${active.label} is already on chain today. Pick another one, or enjoy the streak.`
                  : `${active.blurb} — one transaction, ${active.points} points.`}
            </p>

            <div
              className="mt-5 flex items-center gap-6 text-[14px] flex-wrap"
              style={{ color: "var(--text-tertiary)" }}
            >
              <span>
                Today{" "}
                <span
                  className="font-medium tabular-nums"
                  style={{ color: "var(--text-primary)" }}
                >
                  {doneCount}/3
                </span>
              </span>
              <span>
                Points{" "}
                <span
                  className="font-mono font-medium tabular-nums"
                  style={{ color: "var(--text-primary)" }}
                >
                  {connected && loadStatus !== "unknown" ? points : "—"}
                </span>
              </span>
              <span>
                Resets in <UtcCountdown />
              </span>
            </div>

            {loadStatus === "unknown" && connected ? (
              <p
                className="mt-3 text-[12px] leading-relaxed"
                style={{ color: "var(--warning)" }}
              >
                Couldn&apos;t read your streak from TON RPC — missions
                still work.{" "}
                <button
                  type="button"
                  onClick={() => void refresh()}
                  className="font-semibold underline underline-offset-2"
                >
                  Retry
                </button>
              </p>
            ) : null}

            <p
              className="mt-4 text-[12px] leading-relaxed"
              style={{ color: "var(--text-faint)" }}
            >
              Check in 15, GM 25, GN 25 — the same daily ritual, on TON
              mainnet with GRAM. First mission ~0.002 GRAM (&lt;0.2¢), then
              ~0.0005 GRAM (&lt;0.05¢). Resets at 00:00 UTC.
            </p>
          </div>
        </div>

        {/* ── error line + actions ── */}
        <div className="mt-auto pt-7 flex items-end justify-between gap-6 flex-wrap">
          {error ? (
            <p className="text-[14px] max-w-sm" style={{ color: "var(--danger)" }}>
              {error}
            </p>
          ) : (
            <p
              className="text-[14px] max-w-sm"
              style={{ color: "var(--text-faint)" }}
            >
              {!connected
                ? "No account, no email. Just a TON wallet."
                : allDone
                  ? "Today is done. See you tomorrow."
                  : "Three missions, three transactions — Run all sends them back to back."}
            </p>
          )}

          <div className="flex items-center gap-3 flex-wrap">
            {contractUrl && connected ? (
              <a
                href={contractUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="text-[12px] font-mono hover:underline"
                style={{ color: "var(--text-faint)" }}
              >
                contract ↗
              </a>
            ) : null}

            {!connected ? (
              <button
                type="button"
                onClick={() => void tonConnectUi.openModal()}
                disabled={!restored}
                className="btn-primary min-w-[172px]"
              >
                <Wallet className="w-4 h-4" />
                Connect TON wallet
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => void run(remaining, "all")}
                  disabled={busy !== null || allDone}
                  className="btn-ghost min-w-[132px] disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  {busy === "all" ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      Sending
                    </>
                  ) : allDone ? (
                    <>
                      <Check className="w-4 h-4" />
                      All done
                    </>
                  ) : (
                    "Run all"
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => void run([active.id], "single")}
                  disabled={busy !== null || activeDone}
                  className="btn-primary min-w-[172px] disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  {busy === "single" ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      Sending
                    </>
                  ) : activeDone ? (
                    <>
                      <Check className="w-4 h-4" />
                      {active.label} done
                    </>
                  ) : (
                    <>
                      {active.label} <Check className="w-4 h-4 opacity-60" />
                    </>
                  )}
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
