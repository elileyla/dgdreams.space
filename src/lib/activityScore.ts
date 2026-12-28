/**
 * Activity Score — pure scoring for the /score page.
 *
 * Like the single-chain "activity score" sites (0–100 with tiers), but
 * computed per DGDreams network and rolled up across all of them.
 * Everything here is a pure function of already-fetched on-chain data;
 * fetching lives in lib/activityData.ts.
 *
 * The score measures REAL on-chain activity — the signals networks
 * themselves look at for airdrops and allowlists. DGDreams missions,
 * streaks and today's flags are shown on the cards as information only
 * and contribute NOTHING to the score.
 *
 * Per-network score (0–100), six components:
 *   Transaction volume   30  log-scaled tx count, saturates at 5,000
 *   Active days          25  distinct UTC days with transactions in the
 *                            fetched history, sqrt-scaled, saturates at 100
 *   Wallet age           15  days since the first transaction,
 *                            sqrt-scaled, saturates at 730
 *   Contract diversity   10  distinct counterparties interacted with,
 *                            log-scaled, saturates at 50
 *   Fees paid            10  USD value of network fees paid in the
 *                            fetched history, log-scaled, saturates $1,000
 *   Funded               10  native balance above zero
 *
 * Active days / age / diversity come from explorer transaction history
 * (see activityData.ts). Where history cannot be read keylessly (e.g.
 * Etherscan-family explorers, OKLink, GenLayer), an unreadable
 * component earns a neutral 30% of its max instead of being dropped
 * and rescaled — rescaling let the least-readable networks reach
 * Power user on tx count + dust alone. Neutral 30% caps such a
 * network near 58 (below Regular): missing data neither punishes like a
 * zero nor rewards like proof. Inactive wallets earn 0, not neutral.
 * History is fetched bounded (latest ~1,000 txs; Solana 5,000
 * signatures), so on a very active wallet active-days/diversity are
 * lower bounds and the card says so. Wallet age is read from the
 * exact first transaction wherever the explorer allows it, so it
 * stays exact even when the recent window is capped.
 *
 * Overall score (0–100), four components:
 *   Network coverage     30  share of checked networks with any activity
 *   Activity depth       30  mean per-network score across checked networks
 *   Best network         20  highest single-network score
 *   Active-days breadth  20  mean sqrt-scaled active days (saturates 100)
 *                            across networks whose history was readable
 */

export type NetworkKind = "evm" | "solana" | "sui" | "ton";

export interface TodayMissions {
  checkIn: boolean;
  gm: boolean;
  gn: boolean;
}

export interface NetworkActivity {
  /** stable key: chain id as string for EVM, else the kind */
  key: string;
  name: string;
  shortName: string;
  logo: string;
  color: string;
  kind: NetworkKind;
  isTestnet: boolean;
  symbol: string;
  status: "ok" | "error";
  error?: string;
  /** nonce (EVM) or counted signatures/txs; null when unreadable */
  txCount: number | null;
  /** true when txCount hit the read cap and is really "at least this" */
  txCapped?: boolean;
  /** native-token balance in whole units; null when unreadable */
  balance: number | null;
  /** distinct UTC days with txs in fetched history; null if no history */
  activeDays: number | null;
  /** days since first tx; null if none */
  walletAgeDays: number | null;
  /** true when walletAgeDays is from the exact first transaction,
   *  false when it is a lower bound from a capped history window */
  walletAgeExact?: boolean;
  /** distinct counterparties in fetched history; null if unreadable */
  contractDiversity: number | null;
  /** transactions the history metrics are based on; null if no history */
  historyTxCount: number | null;
  /** USD value of network fees paid in the fetched history window
   *  (lower bound when historyCapped); null when unreadable */
  feesPaidUsd: number | null;
  /** why fees are unreadable (testnet token, no price, no history…) */
  feesUnavailableReason?: string;
  /** true when older history exists beyond the fetched window */
  historyCapped?: boolean;
  /* DGDreams info only — displayed, never scored. */
  /** current streak days; null when the network has no readable streak */
  streakDays: number | null;
  /** lifetime DGDreams missions (actions); null when unreadable */
  missionsTotal: number | null;
  /** lifetime DGDreams points where the contract tracks them */
  totalPoints: number | null;
  /** today's mission flags; null when unreadable */
  today: TodayMissions | null;
}

export type ScoreTierId = "new" | "casual" | "active" | "regular" | "power";

export interface ScoreTier {
  id: ScoreTierId;
  label: string;
  range: string;
  blurb: string;
}

export const SCORE_TIERS: ScoreTier[] = [
  { id: "new", label: "New", range: "0–20", blurb: "Just getting started" },
  { id: "casual", label: "Casual user", range: "21–40", blurb: "Exploring the chain" },
  { id: "active", label: "Active user", range: "41–60", blurb: "Regular transactions" },
  { id: "regular", label: "Regular", range: "61–80", blurb: "Deep engagement" },
  { id: "power", label: "Power user", range: "81–100", blurb: "True native" },
];

export function tierForScore(score: number): ScoreTier {
  if (score >= 81) return SCORE_TIERS[4];
  if (score >= 61) return SCORE_TIERS[3];
  if (score >= 41) return SCORE_TIERS[2];
  if (score >= 21) return SCORE_TIERS[1];
  return SCORE_TIERS[0];
}

export interface ScorePart {
  id: string;
  label: string;
  /** points earned, or null when this component could not be read */
  earned: number | null;
  max: number;
  detail: string;
}

export interface NetworkScore {
  score: number;
  tier: ScoreTier;
  parts: ScorePart[];
  /** any sign of life: a transaction or a balance */
  active: boolean;
  /** DGDreams info only (not scored): missions done today, if readable */
  todayDone: number | null;
  /** true when history-based components were measured */
  historyReadable: boolean;
}

const logScale = (value: number, saturation: number) =>
  Math.min(1, Math.log10(1 + Math.max(0, value)) / Math.log10(1 + saturation));

const sqrtScale = (value: number, saturation: number) =>
  Math.sqrt(Math.min(1, Math.max(0, value) / saturation));

/** $X.XX with thousands separators; sub-cent fees keep 4 decimals. */
export function formatFeesUsd(usd: number): string {
  if (usd > 0 && usd < 0.01) return `$${usd.toFixed(4)}`;
  return `$${usd.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function scoreNetwork(a: NetworkActivity): NetworkScore {
  const todayDone = a.today
    ? Number(a.today.checkIn) + Number(a.today.gm) + Number(a.today.gn)
    : null;
  const historySuffix = a.historyCapped
    ? ` (latest ${a.historyTxCount?.toLocaleString()} txs)`
    : "";

  const parts: ScorePart[] = [
    {
      id: "tx",
      label: "Transaction volume",
      earned: a.txCount === null ? null : 30 * logScale(a.txCount, 5000),
      max: 30,
      detail:
        a.txCount === null
          ? "not readable"
          : `${a.txCount.toLocaleString()}${a.txCapped ? "+" : ""} transactions`,
    },
    {
      id: "activeDays",
      label: "Active days",
      earned:
        a.activeDays === null ? null : 25 * sqrtScale(a.activeDays, 100),
      max: 25,
      detail:
        a.activeDays === null
          ? "no keyless explorer history"
          : `${a.activeDays} distinct day${a.activeDays === 1 ? "" : "s"}${historySuffix}`,
    },
    {
      id: "age",
      label: "Wallet age",
      earned:
        a.walletAgeDays === null
          ? null
          : 15 * sqrtScale(a.walletAgeDays, 730),
      max: 15,
      detail:
        a.walletAgeDays === null
          ? "no keyless explorer history"
          : a.walletAgeDays === 0
            ? "first transaction today"
            : `${a.historyCapped && !a.walletAgeExact ? "at least " : ""}${a.walletAgeDays} day${a.walletAgeDays === 1 ? "" : "s"} since first tx`,
    },
    {
      id: "diversity",
      label: "Contract diversity",
      earned:
        a.contractDiversity === null
          ? null
          : 10 * logScale(a.contractDiversity, 50),
      max: 10,
      detail:
        a.contractDiversity === null
          ? "not readable on this network"
          : `${a.contractDiversity} distinct counterpart${a.contractDiversity === 1 ? "y" : "ies"}${historySuffix}`,
    },
    {
      id: "fees",
      label: "Fees paid",
      earned:
        a.feesPaidUsd === null ? null : 10 * logScale(a.feesPaidUsd, 1000),
      max: 10,
      detail:
        a.feesPaidUsd === null
          ? (a.feesUnavailableReason ?? "not readable on this network")
          : `${formatFeesUsd(a.feesPaidUsd)}${a.historyCapped ? "+" : ""} in network fees${historySuffix}`,
    },
    {
      id: "funded",
      label: "Funded",
      earned: a.balance === null ? null : a.balance > 0 ? 10 : 0,
      max: 10,
      detail:
        a.balance === null
          ? "not readable"
          : a.balance > 0
            ? "holds native token"
            : "empty balance",
    },
  ];

  const isActive = (a.txCount ?? 0) > 0 || (a.balance ?? 0) > 0;
  for (const part of parts) {
    if (part.earned === null) {
      part.earned = isActive ? 0.3 * part.max : 0;
      part.detail += isActive ? " — neutral 30%" : "";
    }
  }
  const earned = parts.reduce((sum, p) => sum + (p.earned ?? 0), 0);
  const score = a.status !== "ok" ? 0 : Math.round(earned);

  return {
    score,
    tier: tierForScore(score),
    parts,
    active: (a.txCount ?? 0) > 0 || (a.balance ?? 0) > 0,
    todayDone,
    historyReadable: a.activeDays !== null,
  };
}

export interface OverallScore {
  score: number;
  tier: ScoreTier;
  parts: ScorePart[];
  checked: number;
  activeNetworks: number;
  /** highest single-network score */
  bestNetworkScore: number;
  /** sum of active days over networks whose history was readable */
  totalActiveDays: number;
  /** networks whose history was readable (active-days denominator) */
  historyNetworks: number;
  /** highest-scoring networks, best first */
  top: { activity: NetworkActivity; score: NetworkScore }[];
}

export function scoreOverall(
  results: { activity: NetworkActivity; score: NetworkScore }[],
): OverallScore {
  const ok = results.filter((r) => r.activity.status === "ok");
  const checked = ok.length;
  const activeNetworks = ok.filter((r) => r.score.active).length;
  const bestNetworkScore = ok.reduce(
    (best, r) => Math.max(best, r.score.score),
    0,
  );
  const withHistory = ok.filter((r) => r.activity.activeDays !== null);
  const totalActiveDays = withHistory.reduce(
    (sum, r) => sum + (r.activity.activeDays ?? 0),
    0,
  );
  const meanScore =
    checked === 0
      ? 0
      : ok.reduce((sum, r) => sum + r.score.score, 0) / checked;
  const meanActiveDaysScale =
    withHistory.length === 0
      ? null
      : withHistory.reduce(
          (sum, r) => sum + sqrtScale(r.activity.activeDays ?? 0, 100),
          0,
        ) / withHistory.length;

  const parts: ScorePart[] = [
    {
      id: "coverage",
      label: "Network coverage",
      earned: checked === 0 ? null : 30 * (activeNetworks / checked),
      max: 30,
      detail: `${activeNetworks}/${checked} checked networks active`,
    },
    {
      id: "depth",
      label: "Activity depth",
      earned: checked === 0 ? null : 30 * (meanScore / 100),
      max: 30,
      detail: `mean network score ${Math.round(meanScore)}`,
    },
    {
      id: "best",
      label: "Best network",
      earned: checked === 0 ? null : 20 * (bestNetworkScore / 100),
      max: 20,
      detail: `strongest network scores ${bestNetworkScore}/100`,
    },
    {
      id: "breadth",
      label: "Active-days breadth",
      // No readable history anywhere: neutral 30% like per-network
      // unreadable components, never rescaled away.
      earned:
        checked === 0
          ? null
          : meanActiveDaysScale === null
            ? 0.3 * 20
            : 20 * meanActiveDaysScale,
      max: 20,
      detail:
        withHistory.length === 0
          ? "no explorer history readable — neutral 30%"
          : `${totalActiveDays} active days across ${withHistory.length} readable networks`,
    },
  ];

  const earned = parts.reduce((sum, p) => sum + (p.earned ?? 0), 0);
  const score = checked === 0 ? 0 : Math.round(earned);

  return {
    score,
    tier: tierForScore(score),
    parts,
    checked,
    activeNetworks,
    bestNetworkScore,
    totalActiveDays,
    historyNetworks: withHistory.length,
    top: [...ok]
      .filter((r) => r.score.score > 0)
      .sort((a, b) => b.score.score - a.score.score)
      .slice(0, 5),
  };
}
