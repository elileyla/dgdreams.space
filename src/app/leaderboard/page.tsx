"use client";

import { useEffect, useMemo, useState } from "react";
import { m } from "framer-motion";
import { Flame, RefreshCw, Star, Trophy, UserRound } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useAccount } from "wagmi";

import DashboardLayout from "@/components/DashboardLayout";
import { ALL_NETWORKS, NETWORK_COUNT } from "@/config/chains";
import { shortenAddress } from "@/lib/utils";

type Category = "streak" | "litevm";

interface LeaderboardEntry {
  rank: number;
  walletAddress: string;
  value: number;
  secondary: string;
  network: string;
}

interface LeaderboardStats {
  totalPlayers: number;
  totalValue: number;
  avgValue: number;
}

const CATEGORIES: {
  id: Category;
  label: string;
  icon: typeof Flame;
  unit: string;
  sub: string;
}[] = [
  { id: "streak", label: "Streak", icon: Flame, unit: "days", sub: "Consecutive days" },
  // "litevm" is what the API and the table still call it; the tab says what it
  // actually ranks, which is total points.
  { id: "litevm", label: "Points", icon: Star, unit: "points", sub: "Total points" },
];

const ALL_NETWORKS_LABEL = "All Networks";

// The filter is "All" + the one canonical network list — so the dropdown
// holds NETWORK_COUNT + 1 options, and the count it implies is always the
// same 21 the landing and dashboard show. Never hard-code the count here.
const NETWORKS = [
  { name: ALL_NETWORKS_LABEL, shortName: "All", logo: "" },
  ...ALL_NETWORKS.map((n) => ({
    name: n.name,
    shortName: n.shortName,
    logo: n.logo,
  })),
];

/**
 * Ranks.
 *
 * One list. A short podium for the top three, then rows — rank, wallet, value.
 * The old page stacked category tabs, three tinted stat cards, a category
 * summary strip, a podium and a list, each with its own colour, so the answer
 * to "where am I?" was five cards down.
 */
export default function LeaderboardPage() {
  const { address, isConnected } = useAccount();
  const [category, setCategory] = useState<Category>("litevm");
  const [network, setNetwork] = useState(ALL_NETWORKS_LABEL);
  const [entries, setEntries] = useState<LeaderboardEntry[]>([]);
  const [stats, setStats] = useState<LeaderboardStats>({
    totalPlayers: 0,
    totalValue: 0,
    avgValue: 0,
  });
  const [loadedKey, setLoadedKey] = useState("");
  const [reloadKey, setReloadKey] = useState(0);

  const myAddress = useMemo(
    () => (isConnected && address ? address.toLowerCase() : undefined),
    [isConnected, address]
  );

  const fetchKey = `${category}|${network}|${reloadKey}`;
  const loading = loadedKey !== fetchKey;

  useEffect(() => {
    let cancelled = false;
    const key = fetchKey;
    (async () => {
      try {
        const res = await fetch(
          `/api/leaderboard?category=${category}&chain=${
            network === ALL_NETWORKS_LABEL ? "all" : encodeURIComponent(network)
          }`
        );
        const data = await res.json();
        if (!cancelled) {
          setEntries(data.entries || []);
          setStats(data.stats || { totalPlayers: 0, totalValue: 0, avgValue: 0 });
        }
      } catch {
        if (!cancelled) {
          setEntries([]);
          setStats({ totalPlayers: 0, totalValue: 0, avgValue: 0 });
        }
      } finally {
        if (!cancelled) setLoadedKey(key);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [category, network, reloadKey, fetchKey]);

  const myEntry = entries.find((e) => e.walletAddress.toLowerCase() === myAddress);
  const cat = CATEGORIES.find((c) => c.id === category)!;
  const top3 = entries.slice(0, 3);
  const rest = entries.slice(Math.min(entries.length, 3));

  return (
    <DashboardLayout title="Ranks">
      <div className="space-y-4 sm:space-y-6">
        {/* header */}
        <div>
          <p className="kicker">Every wallet, one board</p>
          <h1
            className="mt-1 text-[20px] sm:text-[32px] font-bold"
            style={{ color: "var(--text-bright)" }}
          >
            Ranks
          </h1>
        </div>

        {/* controls */}
        <div className="flex flex-col sm:flex-row sm:items-center gap-2">
          <div className="segmented">
            {CATEGORIES.map((c) => {
              const Icon = c.icon;
              const active = category === c.id;
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setCategory(c.id)}
                  aria-pressed={active}
                  className="flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-full text-[14px] font-medium transition-colors"
                  style={{
                    background: active ? "var(--accent)" : "transparent",
                    color: active ? "var(--accent-contrast)" : "var(--text-secondary)",
                  }}
                >
                  <Icon className="w-4 h-4" strokeWidth={1.75} />
                  {c.label}
                </button>
              );
            })}
          </div>

          <div className="sm:ml-auto flex items-center gap-2">
            <select
              value={network}
              onChange={(e) => setNetwork(e.target.value)}
              aria-label="Filter by network"
              className="input-terminal px-3 py-2 text-[14px] max-w-[190px]"
              style={{ borderRadius: "var(--r-sm)" }}
            >
              {NETWORKS.map((n) => (
                <option key={n.name} value={n.name}>
                  {n.name}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => setReloadKey((k) => k + 1)}
              title="Refresh"
              aria-label="Refresh"
              className="w-10 h-10 rounded-[12px] flex items-center justify-center transition-colors hover:bg-[var(--bg-strong)]"
              style={{ border: "1px solid var(--border-default)", color: "var(--text-tertiary)" }}
            >
              <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} strokeWidth={1.75} />
            </button>
          </div>
        </div>

        {/* the board */}
        <section
          className="rounded-[20px] overflow-hidden"
          style={{
            background: "var(--bg-card)",
            border: "1px solid var(--border-default)",
          }}
        >
          <header
            className="flex items-center gap-4 px-5 py-4 flex-wrap"
            style={{ borderBottom: "1px solid var(--border-default)" }}
          >
            <div className="min-w-0">
              <p className="text-[14px] font-semibold" style={{ color: "var(--text-bright)" }}>
                {cat.sub}
              </p>
              <p className="text-[12px] mt-0.5" style={{ color: "var(--text-tertiary)" }}>
                {network === ALL_NETWORKS_LABEL
                  ? `All ${NETWORK_COUNT} networks`
                  : network}{" "}
                · {stats.totalPlayers.toLocaleString()} wallets
              </p>
            </div>

            {isConnected ? (
              <div className="ml-auto text-right">
                <p className="text-[12px]" style={{ color: "var(--text-tertiary)" }}>
                  Your rank
                </p>
                <p
                  className="text-[20px] font-bold leading-tight tabular-nums"
                  style={{ color: "var(--text-bright)" }}
                >
                  {myEntry ? `#${myEntry.rank}` : "—"}
                </p>
              </div>
            ) : null}
          </header>

          {loading ? (
            <div className="p-5 space-y-2">
              {Array.from({ length: 6 }).map((_, i) => (
                <div key={i} className="h-12 rounded-[12px] skeleton" />
              ))}
            </div>
          ) : entries.length === 0 ? (
            /* A real empty state, not bare skeletons: the board is empty
               until a wallet finishes a mission, so say so and say how
               to get on it. Skeletons only ever show while loading. */
            <div className="px-5 py-14 text-center">
              <span
                className="mx-auto mb-4 flex h-11 w-11 items-center justify-center rounded-[14px]"
                style={{ background: "var(--bg-subtle)", color: "var(--text-tertiary)" }}
              >
                <Trophy className="h-5 w-5" strokeWidth={1.75} />
              </span>
              <p className="text-[16px] font-semibold" style={{ color: "var(--text-bright)" }}>
                No wallets on the board yet
              </p>
              <p className="mx-auto mt-2 max-w-sm text-[14px] leading-relaxed" style={{ color: "var(--text-secondary)" }}>
                {network === ALL_NETWORKS_LABEL
                  ? "Nobody has posted a score on any network yet. Finish Check in, GM and GN on any network and your wallet appears here."
                  : `Nothing recorded on ${network} yet. Finish a mission there and your wallet appears here.`}
              </p>
              <Link href="/tasks" className="btn-primary mt-6 inline-flex">
                Be the first — run today&apos;s ritual
              </Link>
              <p className="mt-3 text-[12px]" style={{ color: "var(--text-faint)" }}>
                One full day is 65 points · Bronze badge at day 1
              </p>
            </div>
          ) : (
            <>
              {/* top three, on one line */}
              {top3.length > 0 ? (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-px" style={{ background: "var(--border-default)" }}>
                  {top3.map((e, i) => {
                    const isMe =
                      myAddress !== undefined &&
                      e.walletAddress.toLowerCase() === myAddress;
                    return (
                      <m.div
                        key={e.walletAddress}
                        initial={{ opacity: 0, y: 8 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: i * 0.04, duration: 0.3 }}
                        className="px-5 py-5"
                        style={{ background: "var(--bg-card)" }}
                      >
                        <p className="text-[12px]" style={{ color: "var(--text-faint)" }}>
                          {i === 0 ? "First" : i === 1 ? "Second" : "Third"}
                        </p>
                        <p
                          className="mt-1 text-[16px] font-semibold truncate"
                          style={{ color: "var(--text-bright)" }}
                          title={e.walletAddress}
                        >
                          {isMe ? "You" : shortenAddress(e.walletAddress, 4)}
                        </p>
                        <p
                          className="mt-2 text-[32px] font-bold leading-none tabular-nums"
                          style={{ color: "var(--text-bright)" }}
                        >
                          {e.value.toLocaleString()}
                          <span
                            className="text-[14px] font-normal ml-1.5"
                            style={{ color: "var(--text-tertiary)" }}
                          >
                            {cat.unit}
                          </span>
                        </p>
                      </m.div>
                    );
                  })}
                </div>
              ) : null}

              {/* the rest */}
              {rest.length > 0 ? (
                <ul>
                  {rest.map((e) => {
                    const isMe =
                      myAddress !== undefined &&
                      e.walletAddress.toLowerCase() === myAddress;
                    return (
                      <li
                        key={e.walletAddress}
                        className="flex items-center gap-3 px-5 py-3"
                        style={{
                          borderTop: "1px solid var(--border-default)",
                          background: isMe ? "var(--accent-muted)" : "transparent",
                        }}
                      >
                        <span
                          className="w-8 text-[12px] tabular-nums flex-shrink-0"
                          style={{ color: "var(--text-faint)" }}
                        >
                          {e.rank}
                        </span>

                        <span className="flex-1 min-w-0">
                          <span
                            className="flex items-center gap-1.5 text-[14px] font-medium truncate"
                            style={{ color: "var(--text-primary)" }}
                            title={e.walletAddress}
                          >
                            {shortenAddress(e.walletAddress, 4)}
                            {isMe ? (
                              <span
                                className="inline-flex items-center gap-1 text-[12px] font-semibold flex-shrink-0"
                                style={{ color: "var(--accent-text)" }}
                              >
                                <UserRound className="w-3 h-3" strokeWidth={2} />
                                you
                              </span>
                            ) : null}
                          </span>
                          <span
                            className="block text-[12px] truncate mt-0.5"
                            style={{ color: "var(--text-faint)" }}
                          >
                            {e.secondary}
                            {e.network && e.network !== ALL_NETWORKS_LABEL ? ` · ${e.network}` : ""}
                          </span>
                        </span>

                        <span
                          className="text-[14px] font-semibold tabular-nums flex-shrink-0"
                          style={{ color: "var(--text-bright)" }}
                        >
                          {e.value.toLocaleString()}
                          <span
                            className="text-[12px] font-normal ml-1"
                            style={{ color: "var(--text-faint)" }}
                          >
                            {cat.unit}
                          </span>
                        </span>
                      </li>
                    );
                  })}
                </ul>
              ) : null}
            </>
          )}
        </section>

        <p className="text-[12px] text-center" style={{ color: "var(--text-faint)" }}>
          Read from the chain and the score table. Updates as wallets move.
        </p>
      </div>
    </DashboardLayout>
  );
}
