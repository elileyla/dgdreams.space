"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Image from "next/image";
import { m } from "framer-motion";
import {
  Activity,
  AlertTriangle,
  Check,
  ChevronDown,
  Copy,
  Gauge,
  Info,
  RefreshCw,
  Search,
  Wallet,
  X,
} from "lucide-react";
import { useAccount } from "wagmi";
import DashboardLayout from "@/components/DashboardLayout";
import ProgressRing from "@/components/ui/ProgressRing";
import { TOTAL_NETWORK_COUNT } from "@/config/chains";
import {
  fetchEvmActivity,
  fetchOneEvmActivity,
  fetchSolanaActivity,
  fetchSuiActivity,
  fetchTonActivity,
} from "@/lib/activityData";
import {
  SCORE_TIERS,
  formatFeesUsd,
  scoreNetwork,
  scoreOverall,
  type NetworkActivity,
  type ScorePart,
} from "@/lib/activityScore";
import { MISSIONS } from "@/lib/ritual";

type Filter = "all" | "active" | "established";
type Sort = "score" | "name" | "tx";

const EVM_ADDRESS = /^0x[0-9a-fA-F]{40}$/;
const SOLANA_ADDRESS = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
const SUI_ADDRESS = /^0x[0-9a-fA-F]{64}$/;
// TON friendly (48 chars, base64url) or raw (workchain:64 hex).
const TON_ADDRESS =
  /^(-1|0):[0-9a-fA-F]{64}$|^[A-Za-z0-9_-]{48}$/;

function formatBalance(balance: number | null, symbol: string): string {
  if (balance === null) return "—";
  if (balance === 0) return `0 ${symbol}`;
  if (balance < 0.000001) return `<0.000001 ${symbol}`;
  const text =
    balance >= 1000
      ? balance.toLocaleString(undefined, { maximumFractionDigits: 0 })
      : balance >= 1
        ? balance.toFixed(3)
        : balance.toPrecision(2);
  return `${text} ${symbol}`;
}

function formatAge(days: number): string {
  if (days < 1) return "today";
  if (days < 30) return `${days}d`;
  if (days < 365) return `${Math.floor(days / 30)}mo`;
  const years = days / 365;
  return `${years >= 10 ? Math.floor(years) : years.toFixed(1)}y`;
}

export default function ActivityScorePage() {
  const { address: connectedAddress, isConnected } = useAccount();
  const [evmAddress, setEvmAddress] = useState("");
  const [solanaAddress, setSolanaAddress] = useState("");
  const [suiAddress, setSuiAddress] = useState("");
  const [tonAddress, setTonAddress] = useState("");
  const [showNonEvm, setShowNonEvm] = useState(false);
  const [results, setResults] = useState<Map<string, NetworkActivity>>(
    new Map(),
  );
  const [expected, setExpected] = useState(0);
  const [checking, setChecking] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter>("all");
  const [sort, setSort] = useState<Sort>("score");
  const [copied, setCopied] = useState(false);
  const runId = useRef(0);
  const prefilledRef = useRef<string | null>(null);
  const checkedRef = useRef<{
    evm: string;
    solana: string;
    sui: string;
    ton: string;
  } | null>(null);

  // Prefill from the connected wallet; checking stays an explicit action
  // so opening the page never fires 25 networks' worth of RPC traffic.
  useEffect(() => {
    if (
      isConnected &&
      connectedAddress &&
      (!evmAddress || evmAddress === prefilledRef.current)
    ) {
      prefilledRef.current = connectedAddress;
      setEvmAddress(connectedAddress);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isConnected, connectedAddress]);

  const upsert = useCallback((activity: NetworkActivity) => {
    setResults((prev) => new Map(prev).set(activity.key, activity));
  }, []);

  const check = useCallback(async () => {
    const evm = evmAddress.trim();
    const solana = solanaAddress.trim();
    const sui = suiAddress.trim();
    const ton = tonAddress.trim();
    if (!evm && !solana && !sui && !ton) {
      setFormError("Enter at least one wallet address.");
      return;
    }
    if (evm && !EVM_ADDRESS.test(evm)) {
      setFormError("That EVM address does not look valid (0x + 40 hex chars).");
      return;
    }
    if (solana && !SOLANA_ADDRESS.test(solana)) {
      setFormError("That Solana address does not look valid (base58).");
      return;
    }
    if (sui && !SUI_ADDRESS.test(sui)) {
      setFormError("That Sui address does not look valid (0x + 64 hex chars).");
      return;
    }
    if (ton && !TON_ADDRESS.test(ton)) {
      setFormError("That TON address does not look valid.");
      return;
    }
    checkedRef.current = { evm, solana, sui, ton };
    setFormError(null);
    setCopied(false);
    const id = ++runId.current;
    setResults(new Map());
    setExpected(
      (evm ? TOTAL_NETWORK_COUNT - 3 : 0) +
        (solana ? 1 : 0) +
        (sui ? 1 : 0) +
        (ton ? 1 : 0),
    );
    setChecking(true);

    const jobs: Promise<unknown>[] = [];
    if (evm) {
      jobs.push(
        fetchEvmActivity(evm, (a) => {
          if (runId.current === id) upsert(a);
        }),
      );
    }
    if (solana) {
      jobs.push(
        fetchSolanaActivity(solana).then((a) => {
          if (runId.current === id) upsert(a);
        }),
      );
    }
    if (sui) {
      jobs.push(
        fetchSuiActivity(sui).then((a) => {
          if (runId.current === id) upsert(a);
        }),
      );
    }
    if (ton) {
      jobs.push(
        fetchTonActivity(ton).then((a) => {
          if (runId.current === id) upsert(a);
        }),
      );
    }
    await Promise.allSettled(jobs);
    if (runId.current === id) setChecking(false);
  }, [evmAddress, solanaAddress, suiAddress, tonAddress, upsert]);

  const retry = useCallback(
    async (activity: NetworkActivity) => {
      // Retry the addresses that were actually checked, not whatever
      // is in the inputs now; a newer check supersedes this retry.
      const checked = checkedRef.current;
      if (!checked) return;
      const id = runId.current;
      let fresh: NetworkActivity | null = null;
      if (activity.kind === "evm" && checked.evm) {
        fresh = await fetchOneEvmActivity(activity.key, checked.evm);
      } else if (activity.kind === "solana" && checked.solana) {
        fresh = await fetchSolanaActivity(checked.solana);
      } else if (activity.kind === "sui" && checked.sui) {
        fresh = await fetchSuiActivity(checked.sui);
      } else if (activity.kind === "ton" && checked.ton) {
        fresh = await fetchTonActivity(checked.ton);
      }
      if (fresh && runId.current === id) upsert(fresh);
    },
    [upsert],
  );

  const scored = useMemo(
    () =>
      [...results.values()].map((activity) => ({
        activity,
        score: scoreNetwork(activity),
      })),
    [results],
  );
  const overall = useMemo(() => scoreOverall(scored), [scored]);
  const hasResults = results.size > 0;

  const visible = useMemo(() => {
    const filtered = scored.filter(({ activity, score }) => {
      if (filter === "active") return activity.status === "ok" && score.active;
      if (filter === "established") {
        return (
          activity.status === "ok" &&
          ((activity.activeDays ?? 0) >= 10 ||
            (activity.walletAgeDays ?? 0) >= 180)
        );
      }
      return true;
    });
    return filtered.sort((a, b) => {
      if (sort === "name") return a.activity.name.localeCompare(b.activity.name);
      if (sort === "tx") {
        return (b.activity.txCount ?? -1) - (a.activity.txCount ?? -1);
      }
      return b.score.score - a.score.score;
    });
  }, [scored, filter, sort]);

  const copyResult = useCallback(async () => {
    const lines = [
      `DGDreams Activity Score: ${overall.score}/100 — ${overall.tier.label}`,
      `Active on ${overall.activeNetworks}/${overall.checked} checked networks · best network ${overall.bestNetworkScore}/100 · ${overall.totalActiveDays} active days`,
      ...overall.top.map(
        ({ activity, score }) => `${activity.name}: ${score.score}/100`,
      ),
      "https://dgdreams.space/score",
    ];
    try {
      await navigator.clipboard.writeText(lines.join("\n"));
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      /* clipboard unavailable — nothing to fall back to */
    }
  }, [overall]);

  return (
    <DashboardLayout wide title="Activity Score" subtitle="// wallet activity">
      <div className="max-w-6xl mx-auto space-y-4 px-4 sm:px-0">
        <header className="glass-panel rounded-xl p-5">
          <div className="flex items-center gap-3">
            <div
              className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
              style={{
                background: "color-mix(in srgb, var(--accent) 12%, transparent)",
                border: "1px solid color-mix(in srgb, var(--accent) 30%, transparent)",
              }}
            >
              <Gauge className="w-5 h-5" style={{ color: "var(--accent-text)" }} />
            </div>
            <div className="flex-1 min-w-0">
              <h1 className="text-base font-semibold text-[var(--text-bright)]">
                Activity Score
              </h1>
              <p className="text-[12px] text-[var(--text-tertiary)]">
                How active is a wallet really, across all{" "}
                {TOTAL_NETWORK_COUNT} DGDreams networks? Scored on real
                on-chain activity — the signals networks themselves look
                at.
              </p>
            </div>
          </div>

          <form
            className="mt-4 flex w-full flex-col gap-3"
            onSubmit={(e) => {
              e.preventDefault();
              void check();
            }}
          >
            <div className="flex flex-col sm:flex-row gap-2 w-full">
              <label className="flex-1 flex items-center gap-2 rounded-lg px-3 py-2.5"
                style={{
                  background: "var(--bg-card)",
                  border: "1px solid var(--border-default)",
                }}
              >
                <Wallet className="w-4 h-4 shrink-0 text-[var(--text-tertiary)]" />
                <input
                  value={evmAddress}
                  onChange={(e) => setEvmAddress(e.target.value)}
                  placeholder="EVM wallet address (0x…)"
                  spellCheck={false}
                  autoComplete="off"
                  className="flex-1 min-w-0 bg-transparent outline-none text-sm font-mono text-[var(--text-primary)] placeholder:text-[var(--text-faint)]"
                />
              </label>
              <button
                type="submit"
                disabled={checking}
                className="shrink-0 flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-lg text-sm font-semibold transition-opacity hover:opacity-85 disabled:opacity-40"
                style={{
                  background: "var(--accent)",
                  color: "var(--accent-contrast)",
                }}
              >
                {checking ? (
                  <RefreshCw className="w-4 h-4 animate-spin" />
                ) : (
                  <Search className="w-4 h-4" />
                )}
                {checking
                  ? `Checking ${results.size}/${expected}…`
                  : "Check activity"}
              </button>
            </div>

            <button
              type="button"
              onClick={() => setShowNonEvm((v) => !v)}
              className="flex w-fit items-center gap-1 text-[12px] text-[var(--accent-text)] hover:opacity-80"
              aria-expanded={showNonEvm}
            >
              <ChevronDown
                className={`w-3.5 h-3.5 transition-transform ${showNonEvm ? "rotate-180" : ""}`}
              />
              Add Solana, Sui and TON addresses
            </button>

            {showNonEvm && (
              <div className="grid sm:grid-cols-3 gap-2">
                {(
                  [
                    ["Solana address", solanaAddress, setSolanaAddress],
                    ["Sui address (0x…)", suiAddress, setSuiAddress],
                    ["TON address", tonAddress, setTonAddress],
                  ] as const
                ).map(([label, value, setter]) => (
                  <input
                    key={label}
                    value={value}
                    onChange={(e) => setter(e.target.value)}
                    placeholder={label}
                    spellCheck={false}
                    autoComplete="off"
                    className="rounded-lg px-3 py-2.5 text-sm font-mono outline-none text-[var(--text-primary)] placeholder:text-[var(--text-faint)]"
                    style={{
                      background: "var(--bg-card)",
                      border: "1px solid var(--border-default)",
                    }}
                  />
                ))}
              </div>
            )}

            {formError && (
              <p className="text-[12px]" style={{ color: "var(--warning)" }}>
                {formError}
              </p>
            )}
            <p className="block w-full text-[12px] text-[var(--text-tertiary)]">
              Read-only: addresses are checked against public RPCs and
              explorer APIs in your browser. Nothing is signed and no
              wallet connection is needed.
            </p>
          </form>
        </header>

        {hasResults && (
          <OverallCard
            overall={overall}
            checking={checking}
            checkedCount={results.size}
            expected={expected}
            copied={copied}
            onCopy={() => void copyResult()}
          />
        )}

        {hasResults && (
          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                ["all", "All networks"],
                ["active", "Active"],
                ["established", "Established"],
              ] as [Filter, string][]
            ).map(([id, label]) => (
              <button
                key={id}
                title={
                  id === "established"
                    ? "At least 10 active days or a wallet age of 180+ days"
                    : undefined
                }
                onClick={() => setFilter(id)}
                className="px-3 py-1.5 rounded-lg text-xs transition-opacity hover:opacity-85"
                style={
                  filter === id
                    ? {
                        background: "var(--accent)",
                        color: "var(--accent-contrast)",
                        fontWeight: 600,
                      }
                    : {
                        background: "var(--bg-card)",
                        border: "1px solid var(--border-default)",
                        color: "var(--text-secondary)",
                      }
                }
              >
                {label}
              </button>
            ))}
            <label className="ml-auto flex items-center gap-2 text-[12px] text-[var(--text-tertiary)]">
              Sort
              <select
                value={sort}
                onChange={(e) => setSort(e.target.value as Sort)}
                className="rounded-lg px-2 py-1.5 text-xs outline-none text-[var(--text-primary)]"
                style={{
                  background: "var(--bg-card)",
                  border: "1px solid var(--border-default)",
                }}
              >
                <option value="score">Score</option>
                <option value="tx">Transactions</option>
                <option value="name">Name</option>
              </select>
            </label>
          </div>
        )}

        {hasResults && (
          <section className="grid sm:grid-cols-2 xl:grid-cols-3 gap-3">
            {visible.map(({ activity, score }) => (
              <NetworkCard
                key={activity.key}
                activity={activity}
                score={score}
                onRetry={() => retry(activity)}
              />
            ))}
            {visible.length === 0 && (
              <p className="text-sm text-[var(--text-tertiary)] py-6 text-center sm:col-span-2 xl:col-span-3">
                No networks match this filter yet.
              </p>
            )}
          </section>
        )}

        <HowItWorks />
      </div>
    </DashboardLayout>
  );
}

function OverallCard({
  overall,
  checking,
  checkedCount,
  expected,
  copied,
  onCopy,
}: {
  overall: ReturnType<typeof scoreOverall>;
  checking: boolean;
  checkedCount: number;
  expected: number;
  copied: boolean;
  onCopy: () => void;
}) {
  return (
    <m.section
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35 }}
      className="glass-panel rounded-xl p-5"
    >
      <div className="flex flex-col sm:flex-row items-center gap-5">
        <ProgressRing value={overall.score} max={100} size={132} stroke={9}>
          <span className="text-3xl font-bold font-mono text-[var(--text-bright)]">
            {overall.score}
          </span>
          <span className="text-[12px] text-[var(--text-tertiary)]">/100</span>
        </ProgressRing>

        <div className="flex-1 min-w-0 w-full">
          <div className="flex flex-wrap items-center gap-2">
            <Activity className="w-4 h-4" style={{ color: "var(--accent-text)" }} />
            <span className="text-base font-semibold text-[var(--text-bright)]">
              {overall.tier.label}
            </span>
            <span className="text-[12px] text-[var(--text-tertiary)]">
              {overall.tier.blurb}
            </span>
            <button
              onClick={onCopy}
              disabled={checking}
              title={checking ? "Wait for the check to finish" : undefined}
              className="ml-auto flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs transition-opacity hover:opacity-80"
              style={{
                background: "color-mix(in srgb, var(--accent) 10%, transparent)",
                border:
                  "1px solid color-mix(in srgb, var(--accent) 25%, transparent)",
                color: "var(--accent-text)",
              }}
            >
              {copied ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
              {copied ? "Copied" : "Copy result"}
            </button>
          </div>

          {/* tier scale */}
          <div className="flex gap-1 mt-3" aria-hidden>
            {SCORE_TIERS.map((tier, i) => (
              <div
                key={tier.id}
                className="h-1.5 flex-1 rounded-full"
                style={{
                  background:
                    overall.tier.id === tier.id
                      ? "var(--accent)"
                      : `color-mix(in srgb, var(--accent) ${12 + i * 8}%, transparent)`,
                }}
                title={`${tier.label} ${tier.range}`}
              />
            ))}
          </div>
          <div className="flex justify-between text-[11px] text-[var(--text-faint)] mt-1">
            <span>New</span>
            <span>Casual</span>
            <span>Active</span>
            <span>Regular</span>
            <span>Power</span>
          </div>

          <p className="text-[12px] text-[var(--text-tertiary)] mt-3">
            Active on {overall.activeNetworks}/{overall.checked} checked
            networks · best network {overall.bestNetworkScore}/100 ·{" "}
            {overall.totalActiveDays} active days across{" "}
            {overall.historyNetworks} readable networks
            {checking && ` · still checking (${checkedCount}/${expected})…`}
          </p>

          {overall.top.length > 0 && (
            <div className="flex flex-wrap gap-1.5 mt-3">
              {overall.top.map(({ activity, score }) => (
                <span
                  key={activity.key}
                  className="flex items-center gap-1.5 px-2 py-1 rounded-full text-[12px]"
                  style={{
                    background: "var(--bg-card)",
                    border: "1px solid var(--border-default)",
                    color: "var(--text-secondary)",
                  }}
                >
                  <Image
                    src={activity.logo}
                    alt=""
                    width={14}
                    height={14}
                    className="rounded-full"
                  />
                  {activity.name}
                  <strong className="font-mono text-[var(--accent-text)]">
                    {score.score}
                  </strong>
                </span>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="grid sm:grid-cols-2 gap-x-6 gap-y-3 mt-5 pt-4"
        style={{ borderTop: "1px solid var(--border-default)" }}
      >
        {overall.parts.map((part) => (
          <ScoreBar key={part.id} part={part} />
        ))}
      </div>
    </m.section>
  );
}

function ScoreBar({ part }: { part: ScorePart }) {
  const ratio = part.earned === null ? 0 : part.earned / part.max;
  return (
    <div>
      <div className="flex items-center justify-between gap-2">
        <span className="text-[12px] text-[var(--text-secondary)]">
          {part.label}
        </span>
        <span className="text-[12px] font-mono text-[var(--text-tertiary)]">
          {part.earned === null
            ? "—"
            : `${part.earned.toFixed(1)}/${part.max}`}
        </span>
      </div>
      <div
        className="h-1 rounded-full mt-1.5 overflow-hidden"
        style={{ background: "color-mix(in srgb, var(--accent) 10%, transparent)" }}
      >
        <m.div
          className="h-full rounded-full"
          style={{
            background:
              "linear-gradient(90deg, var(--accent), var(--mint))",
          }}
          initial={{ width: 0 }}
          animate={{ width: `${Math.round(ratio * 100)}%` }}
          transition={{ duration: 0.5, ease: "easeOut" }}
        />
      </div>
      <p className="text-[11px] text-[var(--text-faint)] mt-1">{part.detail}</p>
    </div>
  );
}

function NetworkCard({
  activity,
  score,
  onRetry,
}: {
  activity: NetworkActivity;
  score: ReturnType<typeof scoreNetwork>;
  onRetry: () => Promise<void>;
}) {
  const [open, setOpen] = useState(false);
  const [retrying, setRetrying] = useState(false);

  if (activity.status === "error") {
    return (
      <section
        className="glass-panel rounded-xl p-4"
        style={{ borderColor: "color-mix(in srgb, var(--warning) 35%, transparent)" }}
      >
        <CardHeader activity={activity} />
        <div className="flex items-start gap-2 mt-3">
          <AlertTriangle
            className="w-4 h-4 mt-0.5 shrink-0"
            style={{ color: "var(--warning)" }}
          />
          <p className="text-[12px] text-[var(--text-tertiary)] leading-relaxed">
            Could not read this network right now
            {activity.error ? ` (${activity.error})` : ""}. It is excluded
            from the overall score.
          </p>
        </div>
        <button
          onClick={() => {
            setRetrying(true);
            void onRetry().finally(() => setRetrying(false));
          }}
          disabled={retrying}
          className="mt-3 flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs transition-opacity hover:opacity-80 disabled:opacity-40"
          style={{
            background: "color-mix(in srgb, var(--accent) 10%, transparent)",
            border: "1px solid color-mix(in srgb, var(--accent) 25%, transparent)",
            color: "var(--accent-text)",
          }}
        >
          <RefreshCw className={`w-3 h-3 ${retrying ? "animate-spin" : ""}`} />
          Retry
        </button>
      </section>
    );
  }

  return (
    <section className="glass-panel rounded-xl p-4">
      <div className="flex items-start justify-between gap-2">
        <CardHeader activity={activity} />
        <div className="text-right shrink-0">
          <div className="text-xl font-bold font-mono leading-none text-[var(--text-bright)]">
            {score.score}
            <span className="text-[11px] font-normal text-[var(--text-faint)]">
              /100
            </span>
          </div>
          <div className="text-[11px] mt-1" style={{ color: "var(--accent-text)" }}>
            {score.tier.label}
          </div>
        </div>
      </div>

      <div
        className="h-1.5 rounded-full mt-3 overflow-hidden"
        style={{ background: "color-mix(in srgb, var(--accent) 10%, transparent)" }}
      >
        <m.div
          className="h-full rounded-full"
          style={{ background: "linear-gradient(90deg, var(--accent), var(--mint))" }}
          initial={{ width: 0 }}
          animate={{ width: `${score.score}%` }}
          transition={{ duration: 0.5, ease: "easeOut" }}
        />
      </div>

      <dl className="grid grid-cols-4 gap-2 mt-3 text-center">
        <Stat
          label="Transactions"
          value={
            activity.txCount === null
              ? "—"
              : `${activity.txCount.toLocaleString()}${activity.txCapped ? "+" : ""}`
          }
        />
        <Stat
          label="Active days"
          value={
            activity.activeDays === null
              ? "—"
              : `${activity.activeDays}${activity.historyCapped ? "+" : ""}`
          }
        />
        <Stat
          label="Wallet age"
          value={
            activity.walletAgeDays === null
              ? "—"
              : `${formatAge(activity.walletAgeDays)}${activity.historyCapped && !activity.walletAgeExact ? "+" : ""}`
          }
        />
        <Stat
          label="Fees paid"
          value={
            activity.feesPaidUsd === null
              ? "—"
              : `${formatFeesUsd(activity.feesPaidUsd)}${activity.historyCapped ? "+" : ""}`
          }
        />
      </dl>

      <p className="text-[11px] text-[var(--text-faint)] mt-3">
        Balance {formatBalance(activity.balance, activity.symbol)}
        {activity.streakDays !== null &&
          ` · DGDreams streak ${activity.streakDays}d`}
        {" · DGDreams missions are info only, not scored"}
      </p>
      {activity.today ? (
        <div className="flex gap-1.5 mt-2">
          {MISSIONS.map((mission) => {
            const done = activity.today?.[mission.id];
            return (
              <span
                key={mission.id}
                className="flex-1 flex items-center justify-center gap-1 px-2 py-1.5 rounded-lg text-[12px]"
                style={
                  done
                    ? {
                        background:
                          "color-mix(in srgb, var(--accent) 16%, transparent)",
                        border:
                          "1px solid color-mix(in srgb, var(--accent) 40%, transparent)",
                        color: "var(--accent-text)",
                        fontWeight: 600,
                      }
                    : {
                        background: "var(--bg-card)",
                        border: "1px solid var(--border-default)",
                        color: "var(--text-faint)",
                      }
                }
              >
                {done ? <Check className="w-3 h-3" /> : <X className="w-3 h-3" />}
                {mission.label}
              </span>
            );
          })}
        </div>
      ) : (
        <p className="text-[11px] text-[var(--text-faint)] mt-2">
          No readable DGDreams mission contract on this network.
        </p>
      )}

      <button
        onClick={() => setOpen((v) => !v)}
        className="flex items-center gap-1 text-[12px] text-[var(--accent-text)] hover:opacity-80 mt-3"
        aria-expanded={open}
      >
        <ChevronDown
          className={`w-3.5 h-3.5 transition-transform ${open ? "rotate-180" : ""}`}
        />
        Score breakdown
      </button>
      {open && (
        <div className="mt-3 flex flex-col gap-3">
          {score.parts.map((part) => (
            <ScoreBar key={part.id} part={part} />
          ))}
          {activity.historyCapped && activity.historyTxCount !== null && (
            <p className="text-[11px] text-[var(--text-faint)]">
              History based on latest{" "}
              {activity.historyTxCount.toLocaleString()} transactions —
              active days, diversity and fees paid are lower bounds
              {activity.walletAgeExact
                ? "; wallet age is from the exact first transaction."
                : ", and so is wallet age."}
            </p>
          )}
          {!score.historyReadable && (
            <p className="text-[11px] text-[var(--text-faint)]">
              No keyless explorer history on this network — unreadable
              components earn a neutral 30%, so this network caps near
              Regular until its history can be read.
            </p>
          )}
          {activity.totalPoints !== null && (
            <p className="text-[11px] text-[var(--text-faint)]">
              Lifetime DGDreams points (info only):{" "}
              {activity.totalPoints.toLocaleString()}
            </p>
          )}
        </div>
      )}
    </section>
  );
}

function CardHeader({ activity }: { activity: NetworkActivity }) {
  return (
    <div className="flex items-center gap-2.5 min-w-0">
      <Image
        src={activity.logo}
        alt={`${activity.name} logo`}
        width={28}
        height={28}
        className="rounded-full shrink-0"
      />
      <div className="min-w-0">
        <div className="text-sm font-semibold text-[var(--text-bright)] truncate">
          {activity.name}
        </div>
        <div className="text-[11px] uppercase tracking-wide text-[var(--text-faint)]">
          {activity.isTestnet ? "Testnet" : "Mainnet"}
          {activity.kind !== "evm" && " · Non-EVM"}
        </div>
      </div>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div
      className="rounded-lg px-1 py-2"
      style={{
        background: "var(--bg-card)",
        border: "1px solid var(--border-default)",
      }}
    >
      <div className="text-[13px] font-mono font-semibold text-[var(--text-primary)] truncate">
        {value}
      </div>
      <div className="text-[10px] uppercase tracking-wide text-[var(--text-faint)] mt-0.5">
        {label}
      </div>
    </div>
  );
}

function HowItWorks() {
  return (
    <section className="glass-panel rounded-xl p-5">
      <div className="flex items-center gap-2">
        <Info className="w-4 h-4" style={{ color: "var(--accent-text)" }} />
        <h2 className="text-sm font-semibold text-[var(--text-bright)]">
          How the score works
        </h2>
      </div>
      <div className="grid sm:grid-cols-2 gap-x-6 gap-y-3 mt-3 text-[12px] text-[var(--text-tertiary)] leading-relaxed">
        <p>
          <strong className="text-[var(--text-secondary)]">Per network (0–100):</strong>{" "}
          transaction volume 30 (log-scaled, saturates at 5,000), active
          days 25 (distinct days with transactions, saturates at 100),
          wallet age 15 (days since the first transaction, saturates at
          730), contract diversity 10 (distinct counterparties, saturates
          at 50), fees paid 10 (network fees in the fetched history,
          valued in USD at today's native-token price, saturates at
          $1,000), and a funded balance 10. Tiers run New → Casual →
          Active → Regular → Power user.
        </p>
        <p>
          <strong className="text-[var(--text-secondary)]">Overall (0–100):</strong>{" "}
          network coverage 30, activity depth 30, best network 20, and
          active-days breadth 20. DGDreams missions and streaks are shown
          for information only — they do not count toward the score.
        </p>
        <p>
          History comes from public explorer APIs, read live in your
          browser and bounded to the latest thousand transactions, so
          active days, diversity and fees paid are lower bounds on very
          active wallets. Testnet fees have no dollar value and Solana
          fees cannot be read cheaply, so those components are neutral
          there. Networks whose explorer needs an API key (for example
          BNB Chain, X Layer, GenLayer) give unreadable components a
          neutral 30% instead of rescaling — missing data neither
          punishes like a zero nor rewards like proof, and Power user
          needs readable history. A network whose RPC does not answer
          is excluded and can be retried.
        </p>
        <p>
          Everything is read live from public RPCs and explorers in your
          browser. The score is a snapshot of real on-chain activity, not
          a reward or an eligibility decision.
        </p>
      </div>
    </section>
  );
}
