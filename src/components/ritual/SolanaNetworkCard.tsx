"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Image from "next/image";
import { ArrowRight, Check, Loader2, Wallet } from "lucide-react";

import { BentoCard } from "@/components/ui/Bento";
import { NetworkMark } from "@/components/ritual/NetworkPicker";
import {
  SOLANA_PROGRAM_DEPLOYED,
  solanaDevnetNetwork,
  solanaExplorerTxUrl,
} from "@/config/solana";
import { MISSIONS } from "@/lib/ritual";
import {
  useSolanaWalletState,
  type SolanaStreakSnapshot,
} from "@/components/solana/SolanaWalletContext";

function truncateAddress(address: string): string {
  return address.length > 12
    ? `${address.slice(0, 6)}…${address.slice(-6)}`
    : address;
}

/**
 * Solana on devnet: wallet connection + the three daily missions.
 *
 * The card lives in the dashboard's Non-EVM tab, beside the EVM "Today"
 * loop rather than inside it.
 * Missions mirror the EVM ritual — Check-in 15, GM 25, GN 25, once per UTC
 * day — but live in the Solana streak program's per-wallet PDA, so the
 * done states and points shown here come from that account, never from
 * local state. Devnet only, and excluded from the public network count.
 * MISSIONS order (checkIn, gm, gn) matches the program's instruction
 * indexes (0, 1, 2) and today_mask bits (0, 1, 2).
 */
export default function SolanaNetworkCard() {
  const solana = useSolanaWalletState();
  const [pendingWallet, setPendingWallet] = useState<string | null>(null);
  const [localError, setLocalError] = useState<string | null>(null);
  const sawConnectingRef = useRef(false);
  const connectAttemptRef = useRef(false);

  const [snapshot, setSnapshot] = useState<SolanaStreakSnapshot | null>(null);
  const [loadingStreak, setLoadingStreak] = useState(false);
  const [streakError, setStreakError] = useState<string | null>(null);
  const [busyKey, setBusyKey] = useState<number | "all" | null>(null);
  const [missionError, setMissionError] = useState<string | null>(null);
  const [lastSignature, setLastSignature] = useState<string | null>(null);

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

  const refreshStreak = useCallback(async () => {
    if (!solana.fetchStreak || !SOLANA_PROGRAM_DEPLOYED) return;
    setLoadingStreak(true);
    try {
      const next = await solana.fetchStreak();
      setSnapshot(next);
      setStreakError(null);
    } catch (fetchError) {
      console.error("Solana streak fetch failed:", fetchError);
      setStreakError(
        "Could not read your Solana streak from devnet. Check your connection and retry."
      );
    } finally {
      setLoadingStreak(false);
    }
  }, [solana.fetchStreak]);

  // Read the streak PDA whenever the connected wallet changes; clear it on
  // disconnect so one wallet's streak never shows under another's address.
  useEffect(() => {
    setSnapshot(null);
    setMissionError(null);
    setLastSignature(null);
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

  const todayMask = snapshot?.todayMask ?? 0;
  const doneCount = MISSIONS.filter(
    (_, index) => (todayMask & (1 << index)) !== 0
  ).length;
  const remainingIndexes = MISSIONS.map((_, index) => index).filter(
    (index) => (todayMask & (1 << index)) === 0
  );
  const allDone = snapshot !== null && remainingIndexes.length === 0;

  const runMissions = async (indexes: number[], key: number | "all") => {
    if (!solana.runMissions || indexes.length === 0 || busyKey !== null) return;
    setBusyKey(key);
    setMissionError(null);
    try {
      const signature = await solana.runMissions(indexes);
      setLastSignature(signature);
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
      void refreshStreak();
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
        <div className="mt-4">
          {streakError ? (
            <p className="text-[13px]" role="alert" style={{ color: "var(--danger)" }}>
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
          ) : snapshot === null ? (
            <p
              className="flex items-center gap-2 text-[13px]"
              style={{ color: "var(--text-tertiary)" }}
            >
              <Loader2 className="w-4 h-4 animate-spin" />
              Reading your streak from devnet…
            </p>
          ) : (
            <>
              <div
                className="flex items-center gap-6 text-[14px] flex-wrap"
                style={{ color: "var(--text-tertiary)" }}
              >
                <span>
                  <span
                    className="font-mono font-medium tabular-nums"
                    style={{ color: "var(--text-primary)" }}
                  >
                    {snapshot.streakDays}
                  </span>{" "}
                  day streak
                </span>
                <span>
                  Points{" "}
                  <span
                    className="font-mono font-medium tabular-nums"
                    style={{ color: "var(--text-primary)" }}
                  >
                    {snapshot.totalPoints}
                  </span>
                </span>
                <span>
                  Today{" "}
                  <span
                    className="font-medium tabular-nums"
                    style={{ color: "var(--text-primary)" }}
                  >
                    {doneCount}/3
                  </span>
                </span>
                {loadingStreak ? (
                  <Loader2
                    className="w-3.5 h-3.5 animate-spin"
                    style={{ color: "var(--text-faint)" }}
                  />
                ) : null}
              </div>

              <div className="mt-4 flex flex-wrap items-center gap-2">
                {MISSIONS.map((mission, index) => {
                  const done = (todayMask & (1 << index)) !== 0;
                  const isBusy = busyKey === index || busyKey === "all";
                  return (
                    <button
                      key={mission.id}
                      type="button"
                      disabled={done || busyKey !== null}
                      onClick={() => void runMissions([index], index)}
                      aria-pressed={done}
                      title={
                        done
                          ? `${mission.label} is already on chain today`
                          : `${mission.blurb} — ${mission.points} points`
                      }
                      className="flex items-center gap-2 px-3.5 py-2 rounded-full text-[13px] font-semibold transition-colors disabled:cursor-default"
                      style={
                        done
                          ? {
                              background: "var(--mint-soft)",
                              border:
                                "1px solid color-mix(in srgb, var(--mint) 40%, transparent)",
                              color: "var(--mint)",
                            }
                          : {
                              background: "transparent",
                              border: "1px solid var(--border-default)",
                              color: "var(--text-bright)",
                              opacity: busyKey !== null ? 0.6 : 1,
                            }
                      }
                    >
                      {isBusy && !done ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : done ? (
                        <Check className="w-4 h-4" strokeWidth={2.25} />
                      ) : null}
                      {mission.label}
                      <span
                        className="font-mono text-[12px] tabular-nums"
                        style={{
                          color: done ? "var(--mint)" : "var(--text-faint)",
                        }}
                      >
                        {mission.points}
                      </span>
                    </button>
                  );
                })}

                <div className="ml-auto flex items-center gap-4">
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
                    disabled={allDone || busyKey !== null}
                    onClick={() => void runMissions(remainingIndexes, "all")}
                    className="btn-primary"
                    style={{ padding: "9px 18px", fontSize: "13px" }}
                  >
                    {busyKey !== null ? (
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

              <p
                className="mt-3 text-[12px] leading-relaxed"
                style={{ color: "var(--text-faint)" }}
              >
                {allDone
                  ? "Today is done on Solana. See you tomorrow."
                  : snapshot.accountExists
                    ? "Run all sends the remaining missions in one transaction. The day resets at 00:00 UTC."
                    : "Your first mission creates your streak account on devnet. The day resets at 00:00 UTC."}
              </p>
            </>
          )}

          {missionError ? (
            <p
              className="text-[13px] mt-3"
              role="alert"
              style={{ color: "var(--danger)" }}
            >
              {missionError}
            </p>
          ) : null}
        </div>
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
