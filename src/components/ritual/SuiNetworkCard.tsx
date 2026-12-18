"use client";

/**
 * SuiNetworkCard — the Sui mainnet daily ritual.
 *
 * Mirrors SolanaNetworkCard: streak ring, Check-in/GM/GN segmented
 * control with done ticks, stats row, Run {selected} + Run all. No
 * badges on Sui — missions only, individual or Run all 3 in one PTB,
 * exactly like EVM/Solana.
 *
 * Loaded ONLY through SuiWalletBridge (next/dynamic, first Non-EVM tab
 * open). It imports dApp Kit hooks, so nothing in the Today tab may
 * import this file.
 *
 * Resilience: if the streak read fails after retries, missions stay
 * visible and enabled with an inline note + Retry — a flaky RPC must
 * never lock the user out of sending (the Move module itself aborts
 * duplicates). First-time users sign twice: `create` transfers the
 * Streak object inside Move, so it cannot feed missions in the same
 * PTB; create goes alone first, then the missions (see streakClient).
 */

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Image from "next/image";
import { ArrowRight, Check, Loader2, Wallet } from "lucide-react";
import {
  useCurrentAccount,
  useDAppKit,
  useWalletConnection,
  useWallets,
  type UiWallet,
} from "@mysten/dapp-kit-react";

import ProgressRing from "@/components/ui/ProgressRing";
import SegmentedControl from "@/components/ui/SegmentedControl";
import UtcCountdown from "@/components/ui/UtcCountdown";
import { useUtcDay } from "@/hooks/useUtcDay";
import { MISSIONS, type MissionId } from "@/lib/ritual";
import { SUI_PACKAGE_CONFIGURED, suiTxUrl } from "@/config/sui";
import {
  MISSION_BIT,
  describeSuiError,
  fetchStreakState,
  isDuplicateMissionError,
  sendMissions,
  type StreakState,
} from "@/components/sui/streakClient";

type LoadStatus = "idle" | "loading" | "ready" | "unknown";

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export default function SuiNetworkCard() {
  const dAppKit = useDAppKit();
  const wallets = useWallets();
  const connection = useWalletConnection();
  const account = useCurrentAccount();

  const { day } = useUtcDay();
  const [selected, setSelected] = useState<MissionId>("gm");
  const [chainState, setChainState] = useState<StreakState | null>(null);
  const [loadStatus, setLoadStatus] = useState<LoadStatus>("idle");
  const [optimistic, setOptimistic] = useState<ReadonlySet<MissionId>>(
    new Set(),
  );
  const [busy, setBusy] = useState<"single" | "all" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [lastDigest, setLastDigest] = useState<string | null>(null);
  const [connectingName, setConnectingName] = useState<string | null>(null);

  const address = account?.address ?? null;
  const connected = connection.isConnected && address !== null;
  const connecting = connection.isConnecting || connection.isReconnecting;

  // Guards against a slow read for wallet A landing after switching to B.
  const readSeq = useRef(0);

  const refresh = useCallback(async () => {
    if (!address) return;
    const seq = ++readSeq.current;
    setLoadStatus((prev) => (prev === "ready" ? prev : "loading"));

    // Up to 3 attempts (immediate, +2.5s, +5s) on top of the per-endpoint
    // failover inside fetchStreakState.
    const delays = [0, 2_500, 5_000];
    for (const delay of delays) {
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
    if (seq === readSeq.current) {
      // Unknown, not broken: missions stay enabled, note + Retry shows.
      setLoadStatus("unknown");
    }
  }, [address]);

  // Read on connect and on UTC day rollover; clear per-day optimism then.
  useEffect(() => {
    setOptimistic(new Set());
    setError(null);
    setLastDigest(null);
    if (connected && address) {
      void refresh();
    } else {
      readSeq.current++;
      setChainState(null);
      setLoadStatus("idle");
    }
    // refresh is keyed by address; day triggers the rollover re-read.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [connected, address, day]);

  const onConnect = useCallback(
    async (wallet: UiWallet) => {
      setError(null);
      setConnectingName(wallet.name);
      try {
        await dAppKit.connectWallet({ wallet });
      } catch (err) {
        setError(describeSuiError(err));
      } finally {
        setConnectingName(null);
      }
    },
    [dAppKit],
  );

  const onDisconnect = useCallback(() => {
    void dAppKit.disconnectWallet().catch(() => {});
  }, [dAppKit]);

  /* ── derived mission state ── */

  const chainDone = useMemo(() => {
    const done = new Set<MissionId>();
    if (chainState?.exists && chainState.lastDay === day) {
      for (const mission of MISSIONS) {
        if (chainState.todayMask & (1 << MISSION_BIT[mission.id])) {
          done.add(mission.id);
        }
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

  // A streak whose last day is before yesterday is already broken; the
  // Move module resets it on the next mission, so show what it becomes.
  const streak =
    chainState?.exists && chainState.lastDay >= day - 1
      ? chainState.streakDays
      : 0;
  const points = chainState?.exists ? chainState.totalPoints : 0;

  const active = MISSIONS.find((m) => m.id === selected) ?? MISSIONS[0];
  const activeDone = done.has(active.id);

  const run = useCallback(
    async (missions: MissionId[], kind: "single" | "all") => {
      if (!address || busy || missions.length === 0) return;
      setBusy(kind);
      setError(null);
      setOptimistic((prev) => new Set([...prev, ...missions]));
      try {
        const digest = await sendMissions(
          (transaction) => dAppKit.signAndExecuteTransaction({ transaction }),
          address,
          missions,
          chainState?.objectId ?? null,
        );
        setLastDigest(digest);
        // Keep the optimistic ticks; the re-read confirms them on chain.
        void refresh();
      } catch (err) {
        if (isDuplicateMissionError(err)) {
          setError(describeSuiError(err));
          if (kind === "all") {
            // One duplicate aborts the whole Run-all PTB, so the other
            // missions did NOT land — drop their optimistic ticks and
            // let the re-read show what is actually done.
            setOptimistic((prev) => {
              const next = new Set(prev);
              for (const m of missions) {
                if (!chainDone.has(m)) next.delete(m);
              }
              return next;
            });
          }
          // Single mission: already on chain today, the tick was right.
          void refresh();
        } else {
          setOptimistic((prev) => {
            const next = new Set(prev);
            for (const m of missions) {
              if (!chainDone.has(m)) next.delete(m);
            }
            return next;
          });
          setError(describeSuiError(err));
        }
      } finally {
        setBusy(null);
      }
    },
    [address, busy, dAppKit, refresh, chainDone, chainState],
  );

  const shortAddress = address
    ? `${address.slice(0, 6)}…${address.slice(-4)}`
    : null;

  return (
    <section
      className="rounded-[24px] overflow-hidden"
      style={{
        background: "var(--bg-card)",
        border: "1px solid var(--border-default)",
        boxShadow: "var(--shadow-md)",
      }}
      aria-label="Sui"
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
              src="/logos/sui.svg"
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
                Sui · SUI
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
                onClick={onDisconnect}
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
              ariaLabel="Choose a Sui mission"
            />
            <p
              className="mt-3 text-[14px] leading-relaxed max-w-md"
              style={{ color: "var(--text-secondary)" }}
            >
              {connected
                ? activeDone
                  ? `${active.label} is already on chain today. Pick another one, or enjoy the streak.`
                  : `${active.blurb} — one transaction, ${active.points} points.`
                : "Connect a Sui wallet to run today's missions and start a streak."}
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
                Couldn&apos;t read your streak from Sui RPC — missions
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

            {!SUI_PACKAGE_CONFIGURED ? (
              <p
                className="mt-3 text-[12px] leading-relaxed"
                style={{ color: "var(--warning)" }}
              >
                Sui package not configured yet — missions unlock once the
                streak package is published.
              </p>
            ) : null}

            <p
              className="mt-4 text-[12px] leading-relaxed"
              style={{ color: "var(--text-faint)" }}
            >
              Check in 15, GM 25, GN 25 — the same daily ritual, on Sui
              mainnet. The day resets at 00:00 UTC.
            </p>
          </div>
        </div>

        {/* ── error line + actions ── */}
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
              {!connected
                ? "No account, no email. Just a wallet."
                : allDone
                  ? "Today is done. See you tomorrow."
                  : "Three missions. One transaction with Run all, or one by one."}
            </p>
          )}

          <div className="flex items-center gap-3 flex-wrap">
            {lastDigest ? (
              <a
                href={suiTxUrl(lastDigest)}
                target="_blank"
                rel="noopener noreferrer"
                className="text-[12px] font-mono hover:underline"
                style={{ color: "var(--text-faint)" }}
              >
                last tx ↗
              </a>
            ) : null}

            {!connected ? (
              wallets.length > 0 ? (
                wallets.map((wallet) => (
                  <button
                    key={wallet.name}
                    type="button"
                    onClick={() => void onConnect(wallet)}
                    disabled={connecting || connectingName !== null}
                    className="btn-primary min-w-[172px]"
                  >
                    {connectingName === wallet.name ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        Connecting
                      </>
                    ) : (
                      <>
                        {wallet.icon ? (
                          // Wallet icons are data URIs from the Wallet
                          // Standard; next/image cannot optimize those.
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={wallet.icon}
                            alt=""
                            width={16}
                            height={16}
                            className="rounded-[4px]"
                          />
                        ) : (
                          <Wallet className="w-4 h-4" />
                        )}
                        Connect {wallet.name}
                      </>
                    )}
                  </button>
                ))
              ) : (
                <p
                  className="text-[14px]"
                  style={{ color: "var(--text-secondary)" }}
                >
                  No Sui wallet detected — install{" "}
                  <a
                    href="https://slush.app"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-semibold underline underline-offset-2"
                    style={{ color: "var(--accent-text)" }}
                  >
                    Slush
                  </a>
                  .
                </p>
              )
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => void run(remaining, "all")}
                  disabled={
                    busy !== null || allDone || !SUI_PACKAGE_CONFIGURED
                  }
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
                  disabled={
                    busy !== null || activeDone || !SUI_PACKAGE_CONFIGURED
                  }
                  className="btn-primary min-w-[172px]"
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
                      Run {active.label}
                      <ArrowRight className="w-4 h-4" />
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
