/**
 * Activity Score — pure scoring for the /score page.
 *
 * Like the single-chain "activity score" sites (0–100 with tiers), but
 * computed per DGDreams network and rolled up across all of them.
 * Everything here is a pure function of already-fetched on-chain data;
 * fetching lives in lib/activityData.ts.
 *
 * Per-network score (0–100), five components:
 *   Transaction volume   30  log-scaled nonce/tx count, saturates at 1,000
 *   DGDreams missions    25  log-scaled lifetime missions, saturates at 90
 *                            (≈30 full days of Check-in + GM + GN)
 *   Streak               20  sqrt-scaled streak days, saturates at 30
 *   Today's missions     15  5 points per mission done today (UTC)
 *   Funded               10  native balance above zero
 *
 * Networks where a component cannot be read (e.g. GenLayer has no
 * NikBase contract, so no streak/missions) drop that component and the
 * remaining ones are rescaled to 100 — a network is never punished for
 * data that does not exist, and the breakdown shows what was measured.
 *
 * Overall score (0–100), four components:
 *   Network coverage     30  share of checked networks with any activity
 *   Activity depth       30  mean per-network score across checked networks
 *   Streak consistency   20  best streak anywhere, sqrt-scaled to 30 days
 *   Today's missions     20  share of readable missions done today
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
  /** any sign of life: a transaction, a mission, or a balance */
  active: boolean;
  todayDone: number | null;
}

const logScale = (value: number, saturation: number) =>
  Math.min(1, Math.log10(1 + Math.max(0, value)) / Math.log10(1 + saturation));

export function scoreNetwork(a: NetworkActivity): NetworkScore {
  const todayDone = a.today
    ? Number(a.today.checkIn) + Number(a.today.gm) + Number(a.today.gn)
    : null;

  const parts: ScorePart[] = [
    {
      id: "tx",
      label: "Transaction volume",
      earned: a.txCount === null ? null : 30 * logScale(a.txCount, 1000),
      max: 30,
      detail:
        a.txCount === null
          ? "not readable"
          : `${a.txCount.toLocaleString()}${a.txCapped ? "+" : ""} transactions`,
    },
    {
      id: "missions",
      label: "DGDreams missions",
      earned:
        a.missionsTotal === null ? null : 25 * logScale(a.missionsTotal, 90),
      max: 25,
      detail:
        a.missionsTotal === null
          ? "no readable mission contract"
          : `${a.missionsTotal.toLocaleString()} lifetime missions`,
    },
    {
      id: "streak",
      label: "Streak",
      earned:
        a.streakDays === null
          ? null
          : 20 * Math.sqrt(Math.min(1, a.streakDays / 30)),
      max: 20,
      detail:
        a.streakDays === null
          ? "no readable streak"
          : `${a.streakDays} day${a.streakDays === 1 ? "" : "s"}`,
    },
    {
      id: "today",
      label: "Today's missions",
      earned: todayDone === null ? null : todayDone * 5,
      max: 15,
      detail: todayDone === null ? "not readable" : `${todayDone}/3 done today`,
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

  const readable = parts.filter((p) => p.earned !== null);
  const earned = readable.reduce((sum, p) => sum + (p.earned ?? 0), 0);
  const available = readable.reduce((sum, p) => sum + p.max, 0);
  const score =
    a.status !== "ok" || available === 0
      ? 0
      : Math.round((100 * earned) / available);

  return {
    score,
    tier: tierForScore(score),
    parts,
    active:
      (a.txCount ?? 0) > 0 || (a.missionsTotal ?? 0) > 0 || (a.balance ?? 0) > 0,
    todayDone,
  };
}

export interface OverallScore {
  score: number;
  tier: ScoreTier;
  parts: ScorePart[];
  checked: number;
  activeNetworks: number;
  bestStreak: number;
  todayDone: number;
  todayReadable: number;
  /** highest-scoring networks, best first */
  top: { activity: NetworkActivity; score: NetworkScore }[];
}

export function scoreOverall(
  results: { activity: NetworkActivity; score: NetworkScore }[],
): OverallScore {
  const ok = results.filter((r) => r.activity.status === "ok");
  const checked = ok.length;
  const activeNetworks = ok.filter((r) => r.score.active).length;
  const bestStreak = ok.reduce(
    (best, r) => Math.max(best, r.activity.streakDays ?? 0),
    0,
  );
  const todayReadable = ok.filter((r) => r.score.todayDone !== null).length;
  const todayDone = ok.reduce((sum, r) => sum + (r.score.todayDone ?? 0), 0);
  const meanScore =
    checked === 0
      ? 0
      : ok.reduce((sum, r) => sum + r.score.score, 0) / checked;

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
      id: "streak",
      label: "Streak consistency",
      earned: 20 * Math.sqrt(Math.min(1, bestStreak / 30)),
      max: 20,
      detail: `best streak ${bestStreak} day${bestStreak === 1 ? "" : "s"}`,
    },
    {
      id: "today",
      label: "Today's missions",
      earned:
        todayReadable === 0
          ? null
          : 20 * (todayDone / (3 * todayReadable)),
      max: 20,
      detail: `${todayDone}/${3 * todayReadable} readable missions today`,
    },
  ];

  const readable = parts.filter((p) => p.earned !== null);
  const earned = readable.reduce((sum, p) => sum + (p.earned ?? 0), 0);
  const available = readable.reduce((sum, p) => sum + p.max, 0);
  const score = available === 0 ? 0 : Math.round((100 * earned) / available);

  return {
    score,
    tier: tierForScore(score),
    parts,
    checked,
    activeNetworks,
    bestStreak,
    todayDone,
    todayReadable,
    top: [...ok].sort((a, b) => b.score.score - a.score.score).slice(0, 5),
  };
}
