"use client";

import { useCallback, useEffect, useState } from "react";
import { useAccount, useConfig, useReadContract, useWriteContract } from "wagmi";
import { getPublicClient } from "@wagmi/core";
import { isAddress } from "viem";
import { Award, Loader2, Sparkles, Zap } from "lucide-react";

import FiveInOne from "@/components/FiveInOne";
import CounterSolo from "@/components/CounterSolo";
import NetworkStatusCard from "@/components/ritual/NetworkStatusCard";
import { NIKBASE_CONTRACTS, getNetworkConfig } from "@/config/chains";
import { canStillRunTask } from "@/lib/preflight";
import { useActiveNetwork } from "@/lib/activeNetwork";
import { SOULBOUND_ABI, SOULBOUND_ADDR, tierLabel } from "@/lib/soulbound";

const NIKBASE_ABI = [
  {
    inputs: [{ name: "user", type: "address" }],
    name: "getActionCounts",
    outputs: [
      { name: "actCount", type: "uint256" },
      { name: "dose", type: "uint256" },
      { name: "mood", type: "uint256" },
      { name: "sanitize", type: "uint256" },
      { name: "counter", type: "uint256" },
      { name: "spin", type: "uint256" },
    ],
    stateMutability: "view",
    type: "function",
  },
] as const;

/**
 * The ritual, in depth.
 *
 * The three missions live in the dashboard hero. This is the rest of it: the run that
 * does all six in one pass, the standalone counter, and the badge.
 *
 * Everything here follows the one network picked in the hero. The old build
 * had a preview modal, a per-card network grid and a dropdown, so "which
 * chain am I on?" had four different answers on one screen. It has one now.
 */
export function TasksSection() {
  const { address, isConnected, chainId } = useAccount();
  const { activeChainId } = useActiveNetwork();
  const wagmiConfig = useConfig();

  const network = getNetworkConfig(chainId ?? activeChainId);

  const validatedAddr =
    address && isAddress(address) ? (address as `0x${string}`) : undefined;

  /**
   * Which of today's missions are already on chain. A reverted eth_call —
   * the same simulation the wallet runs — means "already done today".
   * Ids are chain-qualified so a mission completed on one chain can never
   * look completed on another.
   */
  const [onChainDoneIds, setOnChainDoneIds] = useState<Set<string>>(new Set());
  const [probeNonce, setProbeNonce] = useState(0);

  useEffect(() => {
    let cancelled = false;
    const contract = network ? NIKBASE_CONTRACTS[network.id] : undefined;
    const pub = network
      ? getPublicClient(wagmiConfig, { chainId: network.id })
      : undefined;

    if (!isConnected || !validatedAddr || !network || !contract || !pub) {
      setOnChainDoneIds(new Set());
      return;
    }

    (async () => {
      const done = new Set<string>();
      await Promise.all(
        (
          [
            { id: "checkIn", method: "dailyCheckIn" },
            { id: "gm", method: "gm" },
            { id: "gn", method: "gn" },
          ] as const
        ).map(async (t) => {
          const ok = await canStillRunTask(pub, {
            account: validatedAddr,
            contract: contract as `0x${string}`,
            method: t.method,
          });
          if (!ok) done.add(`${network.id}:${t.id}`);
        })
      );
      if (!cancelled) setOnChainDoneIds(done);
    })();

    return () => {
      cancelled = true;
    };
  }, [isConnected, validatedAddr, network, wagmiConfig, probeNonce]);

  // ── the badge ────────────────────────────────────────────────────────
  const badgeAddress = network ? SOULBOUND_ADDR[network.id] : undefined;
  const validatedBadge =
    badgeAddress && isAddress(badgeAddress)
      ? (badgeAddress as `0x${string}`)
      : undefined;

  const nikBase = network ? NIKBASE_CONTRACTS[network.id] : undefined;
  const validatedNikBase =
    nikBase && isAddress(nikBase) ? (nikBase as `0x${string}`) : undefined;

  const { data: badgeCounts } = useReadContract({
    address: validatedNikBase,
    abi: NIKBASE_ABI,
    functionName: "getActionCounts",
    args: validatedAddr ? [validatedAddr] : undefined,
    query: { enabled: !!validatedNikBase && !!validatedAddr, refetchInterval: 30_000 },
  });

  const { data: badgeTokenId } = useReadContract({
    address: validatedBadge,
    abi: SOULBOUND_ABI,
    functionName: "userTokenId",
    args: validatedAddr ? [validatedAddr] : undefined,
    query: { enabled: !!validatedBadge && !!validatedAddr },
  });
  const hasBadge = badgeTokenId !== undefined && badgeTokenId > 0;

  const { data: badgeData } = useReadContract({
    address: validatedBadge,
    abi: SOULBOUND_ABI,
    functionName: "tokenData",
    args: hasBadge && badgeTokenId ? [badgeTokenId] : undefined,
    query: { enabled: hasBadge && !!validatedBadge && !!badgeTokenId },
  });

  const badgeTier = badgeData ? Number(badgeData[0]) : 0;
  const badgeStreak = badgeData ? Number(badgeData[1]) : 0;

  const doneActions = Math.max(
    badgeCounts ? Number(badgeCounts[0]) : 0,
    onChainDoneIds.size
  );
  const badgeUnlocked = doneActions >= 3;

  // Hero header numbers: missions done today (capped at 3, same count the
  // badge card uses) and today's UTC date for the header line.
  const doneToday = Math.min(doneActions, 3);
  const todayLabel = new Date().toLocaleDateString("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
    timeZone: "UTC",
  });

  const { writeContract: writeMint, isPending: mintPending } = useWriteContract();
  const { writeContract: writeUpgrade, isPending: upgradePending } = useWriteContract();

  const handleMint = useCallback(() => {
    if (!validatedBadge) return;
    writeMint({ address: validatedBadge, abi: SOULBOUND_ABI, functionName: "mint" });
  }, [validatedBadge, writeMint]);

  const handleUpgrade = useCallback(() => {
    if (!validatedBadge) return;
    writeUpgrade({ address: validatedBadge, abi: SOULBOUND_ABI, functionName: "upgrade" });
  }, [validatedBadge, writeUpgrade]);

  return (
    <div className="space-y-5 sm:space-y-6">
      {/* One frame: Daily missions + Networks + Run all six. A single
          outer card with the 3px lime→mint→cyan hairline on top (like the
          dashboard hero); the three sections inside are divided by soft
          hairlines, not separate floating cards. Counter and Badge stay
          outside, below the frame. */}
      <div
        className="rounded-[20px] overflow-hidden"
        style={{
          background: "var(--bg-card)",
          border: "1px solid var(--border-default)",
        }}
      >
        <div
          aria-hidden
          className="h-[3px] shrink-0"
          style={{
            background:
              "linear-gradient(90deg, var(--accent), var(--mint), var(--cyan))",
          }}
        />

        {/* 01 · Daily missions hero: title, today's date, the big count
            and the progress bar. */}
        <section className="p-6 sm:p-8">
          <p className="kicker mb-2">01 · Daily missions</p>
          <div className="flex items-start justify-between gap-6 flex-wrap">
            <div className="min-w-0">
              <h1
                className="text-2xl sm:text-3xl font-black tracking-tight"
                style={{ color: "var(--text-bright)" }}
              >
                Daily missions
              </h1>
            <p
              className="text-sm mt-2 leading-relaxed"
              style={{ color: "var(--text-secondary)" }}
            >
              {todayLabel} · {network?.name ?? "pick a network in the sidebar"} —
              Check-in, GM and GN, once a day.
            </p>
          </div>
          <div className="text-right shrink-0">
            <div className="flex items-baseline gap-1 justify-end font-mono tabular-nums">
              <span
                className="text-3xl sm:text-4xl font-bold leading-none"
                style={{ color: "var(--text-bright)" }}
              >
                {doneToday}
              </span>
              <span
                className="text-xl font-bold"
                style={{ color: "var(--text-tertiary)" }}
              >
                /3
              </span>
            </div>
            <p
              className="text-[13px] mt-1.5"
              style={{ color: "var(--text-tertiary)" }}
            >
              missions done today
            </p>
          </div>
        </div>
        <div className="mt-6">
          <div className="progress-bar">
            <div
              className="progress-fill"
              style={{ width: `${(doneToday / 3) * 100}%` }}
            />
          </div>
          <div className="flex items-center justify-between gap-4 mt-2.5 flex-wrap">
            <span
              className="font-mono text-[12px]"
              style={{ color: "var(--text-tertiary)" }}
            >
              CHECK-IN · GM · GN
            </span>
            <span
              className="text-[13px]"
              style={{ color: "var(--text-secondary)" }}
            >
              {doneToday === 3
                ? "All three done — mint your badge below."
                : !isConnected
                  ? "Connect a wallet to start."
                  : `${3 - doneToday} to go — run them all in one press below.`}
            </span>
          </div>
        </div>
        </section>

        <div aria-hidden className="hairline" />

        {/* 02 · Networks — the same strip, without its own card chrome. */}
        <section className="p-6 sm:p-8">
          <p className="kicker mb-3">02 · Networks</p>
          <NetworkStatusCard bare />
        </section>

        <div aria-hidden className="hairline" />

        {/* 03 · Run all six — the runner, without its own card chrome. */}
        <section className="p-6 sm:p-8">
          <p className="kicker mb-3">03 · Run all six</p>
          <FiveInOne
            flat
            network={network}
            isConnected={isConnected}
            account={address}
            doneTaskIds={onChainDoneIds}
            onFinished={() => setProbeNonce((n) => n + 1)}
          />
        </section>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 sm:gap-6">
        <CounterSolo
          network={network}
          isConnected={isConnected}
          account={validatedAddr}
        />

        <section
          className="rounded-[20px] p-5 sm:p-6 flex flex-col"
          style={{
            background: "var(--bg-card)",
            border: "1px solid var(--border-default)",
          }}
        >
          <header className="flex items-center gap-3">
            <span
              className="w-9 h-9 rounded-[12px] flex items-center justify-center flex-shrink-0"
              style={{
                background: "var(--accent-muted)",
                border: "1px solid color-mix(in srgb, var(--accent) 40%, transparent)",
                color: "var(--accent-text)",
              }}
            >
              <Award className="w-[18px] h-[18px]" strokeWidth={1.75} />
            </span>
            <div className="min-w-0">
              <h3
                className="text-[16px] font-semibold"
                style={{ color: "var(--text-bright)" }}
              >
                Badge
              </h3>
              <p className="text-[14px] mt-0.5" style={{ color: "var(--text-secondary)" }}>
                Yours for good, once the streak earns it.
              </p>
            </div>
          </header>

          <div className="mt-5">
            {hasBadge ? (
              <>
                <div className="flex items-baseline gap-2">
                  <span
                    className="text-[32px] font-bold leading-none tabular-nums"
                    style={{ color: "var(--text-bright)" }}
                  >
                    {badgeStreak}
                  </span>
                  <span className="text-[14px]" style={{ color: "var(--text-tertiary)" }}>
                    day streak
                  </span>
                </div>
                <p
                  className="mt-2 text-[14px]"
                  style={{ color: "var(--text-secondary)" }}
                >
                  <span className="mark">{tierLabel(badgeTier)}</span> tier, minted on{" "}
                  {network?.name ?? "this network"}.
                </p>
              </>
            ) : (
              <p
                className="text-[14px] leading-relaxed"
                style={{ color: "var(--text-secondary)" }}
              >
                {!isConnected
                  ? "Connect a wallet to unlock the soulbound badge."
                  : !validatedBadge
                    ? `No badge contract on ${network?.name ?? "this network"} yet.`
                    : badgeUnlocked
                      ? "All three missions are done. Mint it — you only pay gas."
                      : `Finish Check in, GM and GN to unlock the mint (${Math.min(doneActions, 3)}/3).`}
              </p>
            )}

            {!hasBadge && isConnected && validatedBadge ? (
              <div className="mt-4 progress-bar">
                <div
                  className="progress-fill"
                  style={{ width: `${(Math.min(doneActions, 3) / 3) * 100}%` }}
                />
              </div>
            ) : null}
          </div>

          <div className="mt-auto pt-5">
            {!isConnected ? (
              <p className="text-[14px]" style={{ color: "var(--text-tertiary)" }}>
                Connect your wallet in the sidebar to unlock the mint.
              </p>
            ) : !validatedBadge ? null : hasBadge ? (
              <button onClick={handleUpgrade} disabled={upgradePending} className="btn-ghost">
                {upgradePending ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Zap className="w-4 h-4" />
                )}
                {upgradePending ? "Upgrading" : "Upgrade tier"}
              </button>
            ) : (
              <button
                onClick={handleMint}
                disabled={!badgeUnlocked || mintPending}
                title={
                  badgeUnlocked
                    ? "Mint your soulbound badge (gas only)"
                    : "Complete all three missions first"
                }
                className="btn-primary"
              >
                {mintPending ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Sparkles className="w-4 h-4" />
                )}
                {mintPending ? "Minting" : "Mint badge"}
              </button>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
