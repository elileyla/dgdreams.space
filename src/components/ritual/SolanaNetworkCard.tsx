"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Image from "next/image";
import { ArrowRight, Check, Loader2, Wallet } from "lucide-react";

import { BentoCard } from "@/components/ui/Bento";
import ProgressRing from "@/components/ui/ProgressRing";
import SegmentedControl from "@/components/ui/SegmentedControl";
import { NetworkMark } from "@/components/ritual/NetworkPicker";
import {
  SOLANA_PROGRAM_DEPLOYED,
  solanaDevnetNetwork,
  solanaExplorerTxUrl,
} from "@/config/solana";
import { MISSIONS, type MissionId } from "@/lib/ritual";
import { useUtcDay } from "@/hooks/useUtcDay";
import {
  useSolanaWalletState,
  type SolanaStreakSnapshot,
} from "@/components/solana/SolanaWalletContext";

function truncateAddress(address: string): string {
  return address.length > 12
    ? `${address.slice(0, 6)}…${address.slice(-6)}`
    : address;
}

/** Card-level read attempts before giving up until a manual Retry. */
const READ_ATTEMPTS = 3;
/** Spacing between card-level read attempts (the RPC layer already fails
 * over across endpoints inside each attempt). */
const READ_RETRY_DELAYS_MS = [2_500, 5_000];

/**
 * Solana on devnet: wallet connection + the three daily missions.
 *
 * The card lives in the dashboard's Non-EVM tab, beside the EVM "Today"
 * loop rather than inside it, and mirrors that hero's visual language:
 * streak ring, segmented mission control, blurb, stats row, one lime
 * primary button. Missions are the same ritual — Check-in 15, GM 25,
 * GN 25, once per UTC day — but live in the Solana streak program's
 * per-wallet PDA. MISSIONS order (checkIn, gm, gn) matches the program's
 * instruction indexes (0, 1, 2) and today_mask bits (0, 1, 2).
 *
 * Resilience rule: public devnet RPC endpoints are unreliable from some
 * networks, so a failed streak read must never hide the missions. When
 * the wallet is connected the mission controls always render; an unread
 * streak shows as "unknown" (no ticks, — stats) with the buttons live,
 * because sending goes through the wallet, not the read path. If the
 * program rejects a duplicate, that error plus a refresh settles it.
 */
export default function SolanaNetworkCard() {
  const solana = useSolanaWalletState();
  const [pendingWallet, setPendingWallet] = useState<string | null>(null);
  const [localError, setLocalError] = useState<string | null>(null);
  const sawConnectingRef = useRef(false);
  const connectAttemptRef = useRef(false);

  const [selected, setSelected] = useState<MissionId>("gm");
  const [snapshot, setSnapshot] = useState<SolanaStreakSnapshot | null>(null);
  const [loadingStreak, setLoadingStreak] = useState(false);
  const [streakError, setStreakError] = useState<string | null>(null);
  const [busyKey, setBusyKey] = useState<number | "all" | null>(null);
  const [missionError, setMissionError] = useState<string | null>(null);
  const [lastSignature, setLastSignature] = useState<string | null>(null);
  // Missions this card just sent successfully. They stay ticked even if
  // the follow-up read fails or lags behind the confirmed transaction;
  // cleared once a read shows them on chain.
  const [optimisticMask, setOptimisticMask] = useState(0);
  const optimisticMaskRef = useRef(0);
  // Bumped whenever the wallet changes so a slow read for the previous
  // wallet can never land under the new one's address.
  const fetchSeqRef = useRef(0);

  const { countdown } = useUtcDay();

  const readyWallets = solana.wallets.filter(
    (wallet) =>
      wallet.readyState === "Installed" || wallet.readyState === "Loadable"
  );
  const busy = solana.connecting || solana.disconnecting || pendingWallet !== null;
  const error = localError ?? solana.error;

  // Selecting a wallet and connecting are two steps in wallet-adapter: the
  // selection has to land in provider state before connect() knows which
  // adapter to talk to. autoConnect may also start the connection itself —
  // if it does (connecting flips true), don't fire a second prompt when it
  // settles.
  useEffect(() => {
    if (!pendingWallet) return;

    if (solana.connected) {
      setPendingWallet(null);
      sawConnectingRef.current = false;
      connectAttemptRef.current = false;
      return;
    }

    if (solana.connecting) {
      sawConnectingRef.current = true;
      return;
    }

    if (solana.selectedWalletName !== pendingWallet) return;

    if (sawConnectingRef.current) {
      setPendingWallet(null);
      sawConnectingRef.current = false;
      connectAttemptRef.current = false;
      return;
    }

    if (connectAttemptRef.current) return;
    connectAttemptRef.current = true;

    let cancelled = false;
    solana
      .connect()
      .catch((connectError: unknown) => {
        if (!cancelled) {
          setLocalError(
            connectError instanceof Error
              ? connectError.message
              : "Could not connect the Solana wallet."
          );
        }
      })
      .finally(() => {
        if (!cancelled) {
          setPendingWallet(null);
          sawConnectingRef.current = false;
          connectAttemptRef.current = false;
        }
      });

    return () => {
      cancelled = true;
    };
  }, [
    pendingWallet,
    solana.connected,
    solana.connecting,
    solana.selectedWalletName,
    solana.connect,
  ]);

  const refreshStreak = useCallback(
    async (maxAttempts: number = READ_ATTEMPTS) => {
      if (!solana.fetchStreak || !SOLANA_PROGRAM_DEPLOYED) return;
      const seq = fetchSeqRef.current;
      setLoadingStreak(true);
      try {
        for (let attempt = 0; attempt < maxAttempts; attempt++) {
          try {
            const next = await solana.fetchStreak();
            if (!next) throw new Error("Solana bridge not ready yet");
            if (fetchSeqRef.current !== seq) return;
            setSnapshot(next);
            setStreakError(null);
            // The chain now shows everything we sent optimistically —
            // the snapshot is authoritative again.
            if ((next.todayMask & optimisticMaskRef.current) === optimisticMaskRef.current) {
              optimisticMaskRef.current = 0;
              setOptimisticMask(0);
            }
            return;
          } catch (fetchError) {
            if (fetchSeqRef.current !== seq) return;
            if (attempt === maxAttempts - 1) {
              console.error("Solana streak fetch failed:", fetchError);
              setStreakError(
                "Couldn't load today's status from devnet — you can still run missions."
              );
            } else {
              await new Promise((resolve) =>
                setTimeout(
                  resolve,
                  READ_RETRY_DELAYS_MS[attempt] ?? 5_000
                )
              );
              if (fetchSeqRef.current !== seq) return;
            }
          }
        }
      } finally {
        if (fetchSeqRef.current === seq) setLoadingStreak(false);
      }
    },
    [solana.fetchStreak]
  );

  // Read the streak PDA whenever the connected wallet changes; clear it on
  // disconnect so one wallet's streak never shows under another's address.
  useEffect(() => {
    fetchSeqRef.current += 1;
    setSnapshot(null);
    setStreakError(null);
    setMissionError(null);
    setLastSignature(null);
    optimisticMaskRef.current = 0;
    setOptimisticMask(0);
    if (solana.connected && solana.address) {
      void refreshStreak();
    }
  }, [solana.connected, solana.address, refreshStreak]);

  const handleSelectWallet = (walletName: string) => {
    setLocalError(null);
    sawConnectingRef.current = false;
    connectAttemptRef.current = false;
    setPendingWallet(walletName);
    solana.select(walletName);
  };

  const handleDisconnect = async () => {
    setLocalError(null);
    try {
      await solana.disconnect();
    } catch (disconnectError) {
      setLocalError(
        disconnectError instanceof Error
          ? disconnectError.message
          : "Could not disconnect the Solana wallet."
      );
    }
  };

  // Known state comes from the chain read; optimistic bits cover missions
  // just sent while a refresh is pending, failed, or lagging. With neither,
  // the state is "unknown": no ticks, — stats, buttons live.
  const known = snapshot !== null;
  const displayMask = (snapshot?.todayMask ?? 0) | optimisticMask;
  const doneCount = MISSIONS.filter(
    (_, index) => (displayMask & (1 << index)) !== 0
  ).length;
  const remainingIndexes = MISSIONS.map((_, index) => index).filter(
    (index) => (displayMask & (1 << index)) === 0
  );
  const allDone = displayMask === 0b111;
  const activeIndex = Math.max(
    0,
    MISSIONS.findIndex((mission) => mission.id === selected)
  );
  const active = MISSIONS[activeIndex];
  const activeDone = (displayMask & (1 << activeIndex)) !== 0;
  // Points: chain total plus any just-sent missions the read hasn't
  // caught up with. Unknown until the first successful read.
  const displayPoints = snapshot
    ? snapshot.totalPoints +
      MISSIONS.reduce(
        (sum, mission, index) =>
          (optimisticMask & (1 << index)) !== 0 &&
          (snapshot.todayMask & (1 << index)) === 0
            ? sum + mission.points
            : sum,
        0
      )
    : null;

  const runMissions = async (indexes: number[], key: number | "all") => {
    if (!solana.runMissions || indexes.length === 0 || busyKey !== null) return;
    setBusyKey(key);
    setMissionError(null);
    try {
      const signature = await solana.runMissions(indexes);
      setLastSignature(signature);
      // Tick what just landed immediately; the refresh below confirms it,
      // and if that read fails these ticks stay rather than erroring out.
      const sentMask = indexes.reduce((mask, index) => mask | (1 << index), 0);
      optimisticMaskRef.current |= sentMask;
      setOptimisticMask(optimisticMaskRef.current);
    } catch (runError) {
      setMissionError(
        runError instanceof Error
          ? runError.message
          : "Transaction failed on devnet. Nothing was recorded — try again."
      );
    } finally {
      setBusyKey(null);
      // Refresh either way: after success the mask/points moved; after a
      // duplicate-mission rejection the chain knows more than this card.
      void refreshStreak(2);
    }
  };

  return (
    <BentoCard
      title="Solana"
      icon={<NetworkMark network={solanaDevnetNetwork} size={18} />}
      action={
        <span
          className="text-[11px] font-semibold uppercase tracking-wide px-2 py-1 rounded-full"
          style={{
            background: "var(--mint-soft)",
            border:
              "1px solid color-mix(in srgb, var(--mint) 40%, transparent)",
            color: "var(--mint)",
          }}
        >
          Devnet
        </span>
      }
    >
      <div className="flex flex-wrap items-start gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <NetworkMark network={solanaDevnetNetwork} size={32} />
          <div className="min-w-0">
            <p
              className="text-[14px] font-semibold"
              style={{ color: "var(--text-bright)" }}
            >
              Solana <span style={{ color: "var(--text-faint)" }}>· SOL</span>
            </p>
            <p className="text-[12px]" style={{ color: "var(--text-tertiary)" }}>
              {solana.connected && solana.address
                ? `Connected · ${truncateAddress(solana.address)}`
                : "Missions are live on devnet."}
            </p>
          </div>
        </div>

        <div className="ml-auto flex flex-wrap items-center gap-1.5">
          {!solana.available ? (
            <span
              className="flex items-center gap-2 px-3 py-2 rounded-[10px] text-[12px] font-medium"
              style={{
                border: "1px solid var(--border-default)",
                color: "var(--text-tertiary)",
              }}
            >
              <Loader2 className="w-4 h-4 animate-spin" />
              Loading wallet…
            </span>
          ) : solana.connected ? (
            <button
              type="button"
              onClick={() => void handleDisconnect()}
              disabled={busy || busyKey !== null}
              className="flex items-center gap-2 px-3 py-2 rounded-[10px] text-[12px] font-semibold transition-colors disabled:cursor-wait disabled:opacity-60"
              style={{
                background: "var(--accent-muted)",
                border:
                  "1px solid color-mix(in srgb, var(--accent) 40%, transparent)",
                color: "var(--text-bright)",
              }}
              title={solana.address ?? undefined}
            >
              {solana.disconnecting ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Wallet className="w-4 h-4" strokeWidth={1.75} />
              )}
              {solana.address ? truncateAddress(solana.address) : "Connected"}
              <span style={{ color: "var(--text-tertiary)" }}>Disconnect</span>
            </button>
          ) : readyWallets.length > 0 ? (
            readyWallets.map((wallet) => {
              const isPending = pendingWallet === wallet.name;
              return (
                <button
                  key={wallet.name}
                  type="button"
                  onClick={() => handleSelectWallet(wallet.name)}
                  disabled={busy}
                  aria-pressed={solana.selectedWalletName === wallet.name}
                  className="flex items-center gap-2 pl-2 pr-3 py-2 rounded-[10px] text-[12px] font-medium transition-colors disabled:cursor-wait disabled:opacity-60"
                  style={{
                    background:
                      solana.selectedWalletName === wallet.name
                        ? "var(--accent-muted)"
                        : "transparent",
                    border: `1px solid ${
                      solana.selectedWalletName === wallet.name
                        ? "color-mix(in srgb, var(--accent) 40%, transparent)"
                        : "var(--border-default)"
                    }`,
                    color: "var(--text-tertiary)",
                  }}
                >
                  {isPending || solana.connecting ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : wallet.icon ? (
                    <Image
                      src={wallet.icon}
                      alt=""
                      width={20}
                      height={20}
                      unoptimized
                      style={{ objectFit: "contain", width: "20px", height: "20px" }}
                    />
                  ) : (
                    <Wallet className="w-4 h-4" strokeWidth={1.75} />
                  )}
                  Connect {wallet.name}
                </button>
              );
            })
          ) : (
            <span
              className="px-3 py-2 rounded-[10px] text-[12px] font-medium"
              style={{
                border: "1px solid var(--border-default)",
                color: "var(--text-tertiary)",
              }}
            >
              No Solana wallet detected
            </span>
          )}
        </div>
      </div>

      {solana.connected && SOLANA_PROGRAM_DEPLOYED ? (
        <>
          {/* ── the number and the three missions, mirroring TodayHero ── */}
          <div className="mt-6 flex flex-col sm:flex-row sm:items-center gap-6 lg:gap-10">
            <ProgressRing
              value={snapshot ? Math.min(snapshot.streakDays, 7) : 0}
              max={7}
              size={132}
              stroke={8}
              caption="day streak"
            >
              <span
                className="font-mono font-medium leading-none tabular-nums"
                style={{
                  fontSize: 48,
                  letterSpacing: "-0.05em",
                  color: "var(--text-bright)",
                }}
              >
                {snapshot ? snapshot.streakDays : "—"}
              </span>
            </ProgressRing>

            <div className="min-w-0 flex-1 w-full">
              <SegmentedControl
                options={MISSIONS.map((mission, index) => ({
                  value: mission.id,
                  label: mission.label,
                  state:
                    (displayMask & (1 << index)) !== 0
                      ? ("done" as const)
                      : ("idle" as const),
                }))}
                value={selected}
                onChange={setSelected}
                ariaLabel="Choose a mission"
              />
              <p
                className="mt-3 text-[14px] leading-relaxed max-w-md"
                style={{ color: "var(--text-secondary)" }}
              >
                {activeDone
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
                    {known || optimisticMask !== 0 ? `${doneCount}/3` : "—/3"}
                  </span>
                </span>
                <span>
                  Points{" "}
                  <span
                    className="font-mono font-medium tabular-nums"
                    style={{ color: "var(--text-primary)" }}
                  >
                    {displayPoints ?? "—"}
                  </span>
                </span>
                <span>
                  Resets in{" "}
                  <span
                    className="font-mono font-medium tabular-nums"
                    style={{ color: "var(--text-primary)" }}
                  >
                    {countdown}
                  </span>
                </span>
                {loadingStreak ? (
                  <Loader2
                    className="w-3.5 h-3.5 animate-spin"
                    style={{ color: "var(--text-faint)" }}
                    aria-label="Reading your streak from devnet"
                  />
                ) : null}
              </div>

              <p
                className="mt-4 text-[12px] leading-relaxed"
                style={{ color: "var(--text-faint)" }}
              >
                Check in 15, GM 25, GN 25 — run them one by one, or all
                three in a single transaction. The day resets at 00:00 UTC.
              </p>
            </div>
          </div>

          {/* ── one status line, the actions ──
              A failed read downgrades to this note; the missions above
              stay live because sending goes through the wallet. */}
          <div className="mt-6 flex items-end justify-between gap-4 flex-wrap">
            {missionError ? (
              <p
                className="text-[14px] max-w-sm"
                role="alert"
                style={{ color: "var(--danger)" }}
              >
                {missionError}
              </p>
            ) : streakError ? (
              <p className="text-[14px] max-w-sm" style={{ color: "var(--text-secondary)" }}>
                {streakError}{" "}
                <button
                  type="button"
                  onClick={() => void refreshStreak()}
                  className="font-semibold underline underline-offset-2"
                  style={{ color: "var(--text-bright)" }}
                >
                  Retry
                </button>
              </p>
            ) : (
              <p
                className="text-[14px] max-w-sm"
                style={{ color: "var(--text-faint)" }}
              >
                {allDone
                  ? "Today is done on Solana. See you tomorrow."
                  : known && snapshot && !snapshot.accountExists
                    ? "Your first mission creates your streak account on devnet."
                    : "Three missions. One transaction. That's the whole habit."}
              </p>
            )}

            <div className="flex items-center gap-3 flex-wrap">
              {lastSignature ? (
                <a
                  href={solanaExplorerTxUrl(lastSignature)}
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
                disabled={activeDone || allDone || busyKey !== null}
                onClick={() => void runMissions([activeIndex], activeIndex)}
                className="btn-ghost"
              >
                {busyKey === activeIndex ? (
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

              <button
                type="button"
                disabled={allDone || busyKey !== null}
                onClick={() => void runMissions(remainingIndexes, "all")}
                className="btn-primary min-w-[140px]"
              >
                {busyKey === "all" ? (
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
                  <>
                    Run all
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>
            </div>
          </div>
        </>
      ) : (
        <p className="text-[14px] mt-4" style={{ color: "var(--text-secondary)" }}>
          {solana.connected
            ? "Wallet connected. Missions go live here once the streak program is deployed to devnet."
            : "Check-in 15, GM 25, GN 25 — the same daily ritual, on Solana devnet. The day resets at 00:00 UTC."}{" "}
          <span style={{ color: "var(--text-faint)" }}>
            {readyWallets.length === 0 && solana.available && !solana.connected
              ? "Install Phantom or Solflare to connect."
              : solana.connected
                ? ""
                : "Connect a Solana wallet to run today's missions."}
          </span>
        </p>
      )}

      {error ? (
        <p
          className="text-[12px] mt-3"
          role="alert"
          style={{ color: "var(--danger)" }}
        >
          {error}
        </p>
      ) : null}
    </BentoCard>
  );
}
