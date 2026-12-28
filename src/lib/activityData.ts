/**
 * Activity Score data fetching — client-side only, no API route, no keys.
 *
 * EVM networks are read with batched JSON-RPC (balance + nonce + NikBase
 * getUserData/getFlags in one POST) against the public RPCs already in
 * config/chains.ts, with endpoint failover and an 8s timeout per attempt.
 * Transaction history (active days / wallet age / contract diversity /
 * fees paid — the scored signals) comes from keyless explorer APIs in
 * parallel; native-token USD prices for the fees component come from
 * DefiLlama's keyless coins API (one batched request per check);
 * see the Explorer history section below. DGDreams streak/mission reads
 * are display-only and never scored. Chains are checked through a
 * small concurrency pool so 22 networks do not stampede a weak machine
 * or the public endpoints.
 *
 * Non-EVM reads avoid wallet libraries on initial load:
 * - Solana: plain JSON-RPC for balance/tx count; the streak PDA read is
 *   lazy-imported from the existing Solana chunk, only when a Solana
 *   address is actually checked.
 * - Sui: plain GraphQL fetch (balance, Streak object, tx page).
 * - TON: toncenter REST for balance/tx count; the streak contract read
 *   is lazy-imported from the existing TON chunk on demand.
 */

import { ALL_NETWORKS, type NetworkConfig } from "@/config/chains";
import {
  SOLANA_MAINNET_RPC_ENDPOINTS,
  SOLANA_RPC_TIMEOUT_MS,
} from "@/config/solana";
import { SUI_STREAK_TYPE } from "@/config/sui";
import { TON_MAINNET_RPC_ENDPOINTS, TON_RPC_TIMEOUT_MS } from "@/config/ton";
import type { NetworkActivity, TodayMissions } from "@/lib/activityScore";

const RPC_TIMEOUT_MS = 8_000;
const EVM_CONCURRENCY = 6;
/** getUserData(address) / getFlags(address) selectors (NikBase). */
const GET_USER_DATA = "0xffc9896b";
const GET_FLAGS = "0x817ad5d3";

async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs = RPC_TIMEOUT_MS,
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

function describeError(err: unknown): string {
  const msg = err instanceof Error ? err.message : String(err);
  if (/abort/i.test(msg)) return "RPC timed out";
  return msg.slice(0, 140) || "RPC request failed";
}


/* ──────────────────────── Explorer history ───────────────────────
 * Active days / wallet age / contract diversity need transaction
 * history, which plain RPC cannot give. Sources are keyless explorer
 * APIs read client-side (CORS-open):
 * - Blockscout API v2 (`/api/v2/addresses/{addr}/transactions`,
 *   50/page, next_page_params cursor) on each chain's Blockscout
 *   instance, bounded to 20 pages = latest 1,000 transactions, plus
 *   the legacy Etherscan-style API on the same host
 *   (`/api?module=account&action=txlist&sort=asc&offset=1`, verified
 *   keyless + CORS-open on the reachable instances) for the EXACT
 *   first transaction, so wallet age is exact even when the recent
 *   window is capped.
 * - Etherscan-style `txlist` where a keyless instance exists:
 *   Routescan for Ethereum, the l2scan API for DogeOS (same exact
 *   oldest-tx read).
 * Networks with only key-gated explorers (BNB/opBNB BscScan, X Layer
 * OKLink) or a custom explorer (GenLayer) get no history: those
 * components earn the neutral 30% (see activityScore.ts).
 * A failed/blocked history read degrades the same way — it never
 * fails the card.
 */

const HISTORY_PAGE_LIMIT = 20;
const HISTORY_TX_LIMIT = 1000;

interface HistoryMetrics {
  /** sum of fees paid, in the native token's smallest unit (wei / mist /
   *  nanotons), outgoing txs only where the sender pays; null when any
   *  outgoing tx lacked fee data (never guess a partial sum as exact) */
  feesNative: bigint | null;
  activeDays: number;
  walletAgeDays: number | null;
  /** true when walletAgeDays comes from the exact first transaction */
  walletAgeExact: boolean;
  contractDiversity: number | null;
  historyTxCount: number;
  historyCapped: boolean;
}

interface HistoryTx {
  /** unix seconds */
  ts: number;
  /** fee paid by this wallet for this tx, smallest native unit;
   *  undefined = not an outgoing/fee-paying tx, null = fee unknown */
  feeNative?: bigint | null;
  /** the other side(s) of the tx (lowercased), if known */
  counterparty: string | null;
  counterparties?: string[];
}

function metricsFromHistory(
  txs: HistoryTx[],
  capped: boolean,
  firstTxTs?: number | null,
  diversityReadable = true,
): HistoryMetrics {
  const valid = txs.filter((t) => Number.isFinite(t.ts) && t.ts > 0);
  const feesNative = valid.some((t) => t.feeNative === null)
    ? null
    : valid.reduce((sum, t) => sum + (t.feeNative ?? 0n), 0n);
  if (valid.length === 0) {
    return {
      feesNative: 0n,
      activeDays: 0,
      walletAgeDays: null,
      walletAgeExact: false,
      contractDiversity: diversityReadable ? 0 : null,
      historyTxCount: 0,
      historyCapped: false,
    };
  }
  const days = new Set(valid.map((t) => Math.floor(t.ts / 86_400)));
  const oldest =
    firstTxTs && firstTxTs > 0
      ? firstTxTs
      : valid.reduce((min, t) => Math.min(min, t.ts), Infinity);
  const counterparties = new Set<string>();
  for (const t of valid) {
    if (t.counterparty) counterparties.add(t.counterparty);
    for (const c of t.counterparties ?? []) counterparties.add(c);
  }
  return {
    feesNative,
    activeDays: days.size,
    walletAgeDays: Math.max(
      0,
      Math.floor((Date.now() / 1000 - oldest) / 86_400),
    ),
    // Exact when the first tx was read separately, or when the whole
    // history fit in the window (oldest-in-window IS the first tx).
    walletAgeExact: Boolean(firstTxTs && firstTxTs > 0) || !capped,
    contractDiversity: diversityReadable ? counterparties.size : null,
    historyTxCount: valid.length,
    historyCapped: capped,
  };
}

/* ─────────────────────── Native-token prices ─────────────────────
 * Fees are summed in the native token, then valued in USD at today's
 * price (historical prices per tx would need an indexer; today's price
 * is the honest, reproducible approximation and is labeled as such).
 * One batched DefiLlama request covers every network, cached briefly
 * so retries/re-checks do not refetch. Any failure → fees unreadable
 * → neutral 30%, never a broken card.
 */

const PRICE_CACHE_MS = 60_000;
let priceCache: { at: number; prices: Promise<Map<string, number>> } | null =
  null;

/** CoinGecko id per EVM chain id; absent = no USD price (Tempo TMP,
 *  testnet tokens) → fees component is neutral there. */
const EVM_PRICE_IDS: Record<number, string> = {
  1: "ethereum",
  8453: "ethereum",
  130: "ethereum",
  4663: "ethereum",
  57073: "ethereum",
  42161: "ethereum",
  10: "ethereum",
  1868: "ethereum",
  999: "hyperliquid",
  99901: "hyperliquid",
  1440000: "ripple",
  5042: "usd-coin",
  56: "binancecoin",
  204: "binancecoin",
  196: "okb",
};

const ALL_PRICE_IDS = [
  ...new Set([...Object.values(EVM_PRICE_IDS), "sui", "the-open-network"]),
];

function fetchNativePrices(): Promise<Map<string, number>> {
  if (priceCache && Date.now() - priceCache.at < PRICE_CACHE_MS) {
    return priceCache.prices;
  }
  const prices = (async () => {
    const map = new Map<string, number>();
    try {
      const ids = ALL_PRICE_IDS.map((id) => `coingecko:${id}`).join(",");
      const res = await fetchWithTimeout(
        `https://coins.llama.fi/prices/current/${ids}`,
        { headers: { accept: "application/json" } },
      );
      if (!res.ok) return map;
      const json = (await res.json()) as {
        coins?: Record<string, { price?: number }>;
      };
      for (const [key, coin] of Object.entries(json.coins ?? {})) {
        if (typeof coin.price === "number" && coin.price > 0) {
          map.set(key.replace(/^coingecko:/, ""), coin.price);
        }
      }
    } catch {
      /* price API down — fees degrade to neutral */
    }
    return map;
  })();
  priceCache = { at: Date.now(), prices };
  return prices;
}

interface FeeConversion {
  /** CoinGecko id of the native token; null = no USD value (testnet) */
  priceId: string | null;
  decimals: number;
  /** label shown when fees cannot be valued */
  unavailableReason: string;
}

async function applyFees(
  activity: NetworkActivity,
  history: HistoryMetrics,
  conversion: FeeConversion,
): Promise<void> {
  if (history.feesNative === null) {
    activity.feesUnavailableReason = "fee data incomplete on this explorer";
    return;
  }
  if (!conversion.priceId) {
    activity.feesUnavailableReason = conversion.unavailableReason;
    return;
  }
  if (history.feesNative === 0n) {
    activity.feesPaidUsd = 0;
    return;
  }
  const price = (await fetchNativePrices()).get(conversion.priceId);
  if (price === undefined) {
    activity.feesUnavailableReason = "native-token price unavailable";
    return;
  }
  // BigInt sum converted once at the end: whole units via integer
  // division, remainder as a fraction, so large wei sums stay exact.
  const unit = 10n ** BigInt(conversion.decimals);
  const whole = history.feesNative / unit;
  const remainder = history.feesNative % unit;
  activity.feesPaidUsd =
    (Number(whole) + Number(remainder) / Number(unit)) * price;
}

function applyHistory(
  activity: NetworkActivity,
  history: HistoryMetrics | null,
): void {
  if (!history) return;
  // Explorer says "no transactions" but the nonce disagrees: the
  // indexer is behind or the address is unknown to it — treat history
  // as unreadable rather than scoring real activity as zero.
  if (history.historyTxCount === 0 && (activity.txCount ?? 0) > 0) return;
  activity.activeDays = history.activeDays;
  activity.walletAgeDays = history.walletAgeDays;
  activity.walletAgeExact = history.walletAgeExact;
  activity.contractDiversity = history.contractDiversity;
  activity.historyTxCount = history.historyTxCount;
  activity.historyCapped = history.historyCapped;
}

/** Blockscout instance base URL per chain id (API v2, keyless). */
const BLOCKSCOUT_BASES: Record<number, string> = {
  8453: "https://base.blockscout.com",
  999: "https://hyperscan.xyz",
  130: "https://unichain.blockscout.com",
  4217: "https://tempo.blockscout.com",
  4663: "https://robinhoodchain.blockscout.com",
  57073: "https://explorer.inkonchain.com",
  5042: "https://arc-scan.org",
  42161: "https://arbitrum.blockscout.com",
  10: "https://optimism.blockscout.com",
  1868: "https://soneium.blockscout.com",
  1440000: "https://explorer.xrplevm.org",
  99901: "https://elysium.kinetiq.xyz/explorer",
  91342: "https://sepolia.giwa.io",
  4441: "https://explorer.testnet.liteforge.zeeve.net",
  1913: "https://testnet-explorer.simplechain.com",
  450815: "https://explorer-testnet.maroo.io",
};

/** Keyless Etherscan-style txlist API base per chain id. */
const ETHERSCAN_STYLE_BASES: Record<number, string> = {
  1: "https://api.routescan.io/v2/network/mainnet/evm/1/etherscan/api",
  6281971: "https://dogeos-testnet.l2scan.co/api",
};

interface BlockscoutTx {
  hash?: string;
  timestamp?: string;
  from?: { hash?: string } | null;
  to?: { hash?: string } | null;
  /** explorer's total fee in wei (verified = gas_used × gas_price);
   *  on some L2s this may exclude the L1 data fee */
  fee?: { type?: string; value?: string } | null;
  gas_used?: string;
  gas_price?: string;
}

function bigintOrNull(value: string | undefined): bigint | null {
  if (value === undefined || value === "") return null;
  try {
    return BigInt(value);
  } catch {
    return null;
  }
}

async function fetchBlockscoutFirstTxTs(
  base: string,
  address: string,
): Promise<number | null> {
  try {
    const res = await fetchWithTimeout(
      `${base}/api?module=account&action=txlist&address=${address}` +
        `&page=1&offset=1&sort=asc`,
      { headers: { accept: "application/json" } },
    );
    if (!res.ok) return null;
    const json = (await res.json()) as {
      result?: EtherscanStyleTx[] | string;
    };
    if (!Array.isArray(json.result) || !json.result[0]) return null;
    return Number(json.result[0].timeStamp) || null;
  } catch {
    return null;
  }
}

async function fetchBlockscoutHistory(
  base: string,
  address: string,
): Promise<HistoryMetrics | null> {
  const self = address.toLowerCase();
  const firstTxPromise = fetchBlockscoutFirstTxTs(base, address);
  const txs: HistoryTx[] = [];
  const seenHashes = new Set<string>();
  let params: Record<string, unknown> | null = null;
  let capped = false;

  for (let page = 0; page < HISTORY_PAGE_LIMIT; page++) {
    const query = params
      ? `?${new URLSearchParams(
          Object.entries(params).map(([k, v]) => [k, String(v)]),
        ).toString()}`
      : "";
    const res = await fetchWithTimeout(
      `${base}/api/v2/addresses/${address}/transactions${query}`,
      { headers: { accept: "application/json" } },
    );
    if (!res.ok) {
      return page === 0
        ? null
        : metricsFromHistory(txs, true, await firstTxPromise);
    }
    const json = (await res.json()) as {
      items?: BlockscoutTx[];
      next_page_params?: Record<string, unknown> | null;
    };
    if (!Array.isArray(json.items)) return null;
    for (const item of json.items) {
      if (item.hash) {
        if (seenHashes.has(item.hash)) continue;
        seenHashes.add(item.hash);
      }
      const from = item.from?.hash?.toLowerCase() ?? null;
      const to = item.to?.hash?.toLowerCase() ?? null;
      const other = from === self ? to : from;
      // Sender pays the fee; incoming txs cost this wallet nothing.
      let feeNative: bigint | null | undefined;
      if (from === self) {
        feeNative = bigintOrNull(item.fee?.value);
        if (feeNative === null) {
          const gasUsed = bigintOrNull(item.gas_used);
          const gasPrice = bigintOrNull(item.gas_price);
          feeNative =
            gasUsed !== null && gasPrice !== null ? gasUsed * gasPrice : null;
        }
      }
      txs.push({
        ts: item.timestamp ? Date.parse(item.timestamp) / 1000 : NaN,
        counterparty: other === self ? null : other,
        feeNative,
      });
    }
    params = json.next_page_params ?? null;
    if (!params) break;
    if (page === HISTORY_PAGE_LIMIT - 1) capped = true;
  }
  return metricsFromHistory(txs, capped, await firstTxPromise);
}

interface EtherscanStyleTx {
  timeStamp?: string;
  from?: string;
  to?: string;
  gasUsed?: string;
  gasPrice?: string;
}

async function fetchEtherscanStyleHistory(
  base: string,
  address: string,
): Promise<HistoryMetrics | null> {
  const self = address.toLowerCase();
  const url = (sort: string, offset: number) =>
    `${base}?module=account&action=txlist&address=${address}` +
    `&page=1&offset=${offset}&sort=${sort}`;
  const [descRes, ascRes] = await Promise.all([
    // One extra row tells us exactly whether older history exists
    // beyond the window (some instances cap offset at 1,000 — the
    // NOTOK reply is handled below by retrying at the cap).
    fetchWithTimeout(url("desc", HISTORY_TX_LIMIT + 1), {
      headers: { accept: "application/json" },
    }),
    // Oldest transaction separately, so wallet age stays exact even
    // when the recent-history window is capped.
    fetchWithTimeout(url("asc", 1), {
      headers: { accept: "application/json" },
    }).catch(() => null),
  ]);
  if (!descRes.ok) return null;
  let desc = (await descRes.json()) as {
    status?: string;
    message?: string;
    result?: EtherscanStyleTx[] | string;
  };
  if (!Array.isArray(desc.result) && /offset/i.test(String(desc.result ?? ""))) {
    const retryRes = await fetchWithTimeout(url("desc", HISTORY_TX_LIMIT), {
      headers: { accept: "application/json" },
    });
    if (!retryRes.ok) return null;
    desc = (await retryRes.json()) as typeof desc;
  }
  if (!Array.isArray(desc.result)) {
    // "No transactions found" is a real empty history, not a failure.
    if (/no transactions/i.test(desc.message ?? "")) {
      return metricsFromHistory([], false);
    }
    return null;
  }
  const capped = desc.result.length > HISTORY_TX_LIMIT;
  const txs: HistoryTx[] = desc.result
    .slice(0, HISTORY_TX_LIMIT)
    .map((tx) => {
      const from = tx.from?.toLowerCase() ?? null;
      const to = tx.to?.toLowerCase() || null;
      const other = from === self ? to : from;
      let feeNative: bigint | null | undefined;
      if (from === self) {
        const gasUsed = bigintOrNull(tx.gasUsed);
        const gasPrice = bigintOrNull(tx.gasPrice);
        feeNative =
          gasUsed !== null && gasPrice !== null ? gasUsed * gasPrice : null;
      }
      return {
        ts: Number(tx.timeStamp),
        counterparty: other === self ? null : other,
        feeNative,
      };
    });
  let firstTxTs: number | null = null;
  if (ascRes?.ok) {
    const asc = (await ascRes.json()) as { result?: EtherscanStyleTx[] };
    if (Array.isArray(asc.result) && asc.result[0]) {
      firstTxTs = Number(asc.result[0].timeStamp) || null;
    }
  }
  return metricsFromHistory(
    txs,
    // With the +1 probe this is exact; on offset-capped instances a
    // full window is treated as capped (lower-bound labeling).
    capped || txs.length >= HISTORY_TX_LIMIT,
    firstTxTs,
  );
}

async function fetchEvmHistory(
  network: NetworkConfig,
  address: string,
): Promise<HistoryMetrics | null> {
  try {
    const blockscout = BLOCKSCOUT_BASES[network.id];
    if (blockscout) return await fetchBlockscoutHistory(blockscout, address);
    const etherscanStyle = ETHERSCAN_STYLE_BASES[network.id];
    if (etherscanStyle) {
      return await fetchEtherscanStyleHistory(etherscanStyle, address);
    }
    return null;
  } catch {
    return null;
  }
}

/* ───────────────────────────── EVM ───────────────────────────── */

interface JsonRpcReply {
  id?: number;
  result?: unknown;
  error?: { message?: string };
}

function padAddress(address: string): string {
  return address.toLowerCase().replace(/^0x/, "").padStart(64, "0");
}

function hexToNumber(hex: unknown): number | null {
  if (typeof hex !== "string" || !hex.startsWith("0x")) return null;
  try {
    return Number(BigInt(hex));
  } catch {
    return null;
  }
}

/** Split an eth_call return into 32-byte words as bigints. */
function decodeWords(hex: unknown): bigint[] | null {
  if (typeof hex !== "string" || !hex.startsWith("0x") || hex.length < 66) {
    return null;
  }
  const body = hex.slice(2);
  const words: bigint[] = [];
  for (let i = 0; i + 64 <= body.length; i += 64) {
    words.push(BigInt(`0x${body.slice(i, i + 64)}`));
  }
  return words;
}

async function evmBatch(
  rpcUrl: string,
  calls: { method: string; params: unknown[] }[],
): Promise<(JsonRpcReply | null)[]> {
  const payload = calls.map((call, i) => ({
    jsonrpc: "2.0",
    id: i,
    method: call.method,
    params: call.params,
  }));
  const res = await fetchWithTimeout(rpcUrl, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw new Error(`RPC HTTP ${res.status}`);
  const json: unknown = await res.json();
  if (Array.isArray(json)) {
    const byId = new Map<number, JsonRpcReply>();
    for (const reply of json as JsonRpcReply[]) {
      if (typeof reply?.id === "number") byId.set(reply.id, reply);
    }
    return calls.map((_, i) => byId.get(i) ?? null);
  }
  // Some public RPCs reject batches and answer with a single error object.
  throw new Error("RPC does not accept batched requests");
}

async function evmSingle(
  rpcUrl: string,
  call: { method: string; params: unknown[] },
): Promise<JsonRpcReply> {
  const res = await fetchWithTimeout(rpcUrl, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 0, ...call }),
  });
  if (!res.ok) throw new Error(`RPC HTTP ${res.status}`);
  return (await res.json()) as JsonRpcReply;
}

async function fetchEvmNetwork(
  network: NetworkConfig,
  address: string,
): Promise<NetworkActivity> {
  const base: NetworkActivity = {
    key: String(network.id),
    name: network.name,
    shortName: network.shortName,
    logo: network.logo,
    color: network.color,
    kind: "evm",
    isTestnet: Boolean(network.isTestnet),
    symbol: network.nativeCurrency.symbol,
    status: "ok",
    txCount: null,
    balance: null,
    activeDays: null,
    walletAgeDays: null,
    contractDiversity: null,
    historyTxCount: null,
    feesPaidUsd: null,
    streakDays: null,
    missionsTotal: null,
    totalPoints: null,
    today: null,
  };

  // Explorer history runs in parallel with the RPC reads; it is
  // best-effort and resolves to null where no keyless API exists.
  const historyPromise = fetchEvmHistory(network, address);

  const contract = network.nikBaseContract;
  const calls: { method: string; params: unknown[] }[] = [
    { method: "eth_getBalance", params: [address, "latest"] },
    { method: "eth_getTransactionCount", params: [address, "latest"] },
  ];
  if (contract) {
    const arg = padAddress(address);
    calls.push(
      {
        method: "eth_call",
        params: [{ to: contract, data: `${GET_USER_DATA}${arg}` }, "latest"],
      },
      {
        method: "eth_call",
        params: [{ to: contract, data: `${GET_FLAGS}${arg}` }, "latest"],
      },
    );
  }

  const rpcUrls = [...new Set(network.rpcUrls.default.http)].slice(0, 3);
  let lastError: unknown = new Error("No RPC endpoint configured");

  for (const rpcUrl of rpcUrls) {
    try {
      let replies: (JsonRpcReply | null)[];
      try {
        replies = await evmBatch(rpcUrl, calls);
      } catch {
        // Batch rejected (or transport hiccup): fall back to single calls
        // against the same endpoint before failing over to the next one.
        replies = await Promise.all(
          calls.map((call) =>
            evmSingle(rpcUrl, call).catch(() => null),
          ),
        );
        if (replies.every((r) => r === null)) {
          throw new Error("RPC unreachable");
        }
      }

      const [balanceReply, nonceReply, userReply, flagsReply] = replies;
      const balanceWei = hexToNumber(balanceReply?.result);
      const nonce = hexToNumber(nonceReply?.result);
      if (balanceWei === null && nonce === null) {
        throw new Error(
          balanceReply?.error?.message ??
            nonceReply?.error?.message ??
            "RPC returned no data",
        );
      }

      const activity: NetworkActivity = {
        ...base,
        balance:
          balanceWei === null
            ? null
            : balanceWei / 10 ** network.nativeCurrency.decimals,
        txCount: nonce,
      };

      // NikBase reads are best-effort: a missing/older contract leaves
      // streak + missions unreadable instead of failing the whole card.
      const userWords = decodeWords(userReply?.result);
      if (userWords && userWords.length >= 3) {
        activity.streakDays = Number(userWords[0]);
        activity.missionsTotal = Number(userWords[2]);
      }
      const flagWords = decodeWords(flagsReply?.result);
      if (flagWords && flagWords.length >= 4) {
        // getFlags → (checkedIn, reception, gm, gn)
        activity.today = {
          checkIn: flagWords[0] !== 0n,
          gm: flagWords[2] !== 0n,
          gn: flagWords[3] !== 0n,
        };
      }
      const history = await historyPromise;
      applyHistory(activity, history);
      if (history && activity.historyTxCount !== null) {
        await applyFees(activity, history, {
          priceId: network.isTestnet
            ? null
            : (EVM_PRICE_IDS[network.id] ?? null),
          decimals: network.nativeCurrency.decimals,
          unavailableReason: network.isTestnet
            ? "testnet token has no dollar value"
            : "no USD price for the native token",
        });
      }
      if (activity.feesPaidUsd === null && !activity.feesUnavailableReason) {
        activity.feesUnavailableReason = "no keyless explorer history";
      }
      // Nonce counts outgoing only; explorer history also sees
      // incoming. The larger figure is the truer transaction volume.
      if (
        activity.historyTxCount !== null &&
        activity.historyTxCount > (activity.txCount ?? 0)
      ) {
        activity.txCount = activity.historyTxCount;
        activity.txCapped = Boolean(activity.historyCapped);
      }
      return activity;
    } catch (err) {
      lastError = err;
    }
  }

  return { ...base, status: "error", error: describeError(lastError) };
}

/** Run async work through a fixed-size pool, preserving input order. */
async function pooled<T, R>(
  items: T[],
  size: number,
  run: (item: T) => Promise<R>,
  onDone?: (index: number, result: R) => void,
): Promise<R[]> {
  const results = new Array<R>(items.length);
  let next = 0;
  const workers = Array.from({ length: Math.min(size, items.length) }, async () => {
    while (next < items.length) {
      const index = next++;
      results[index] = await run(items[index]);
      onDone?.(index, results[index]);
    }
  });
  await Promise.all(workers);
  return results;
}

export async function fetchEvmActivity(
  address: string,
  onNetwork?: (activity: NetworkActivity) => void,
): Promise<NetworkActivity[]> {
  return pooled(
    ALL_NETWORKS,
    EVM_CONCURRENCY,
    (network) => fetchEvmNetwork(network, address),
    (_index, activity) => onNetwork?.(activity),
  );
}

/** Re-check a single EVM network (error-card retry). */
export async function fetchOneEvmActivity(
  key: string,
  address: string,
): Promise<NetworkActivity | null> {
  const network = ALL_NETWORKS.find((n) => String(n.id) === key);
  return network ? fetchEvmNetwork(network, address) : null;
}

/* ──────────────────────────── Solana ─────────────────────────── */

const SOLANA_BASE: NetworkActivity = {
  key: "solana",
  name: "Solana",
  shortName: "SOL",
  logo: "/logos/solana.svg",
  color: "#9945FF",
  kind: "solana",
  isTestnet: false,
  symbol: "SOL",
  status: "ok",
  txCount: null,
  balance: null,
  activeDays: null,
  walletAgeDays: null,
  contractDiversity: null,
  historyTxCount: null,
  feesPaidUsd: null,
  streakDays: null,
  missionsTotal: null,
  totalPoints: null,
  today: null,
};

async function solanaRpc<T>(
  method: string,
  params: unknown[],
): Promise<T> {
  let lastError: unknown = new Error("No Solana RPC endpoint configured");
  for (const endpoint of SOLANA_MAINNET_RPC_ENDPOINTS) {
    try {
      const res = await fetchWithTimeout(
        endpoint,
        {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
        },
        SOLANA_RPC_TIMEOUT_MS,
      );
      if (!res.ok) throw new Error(`RPC HTTP ${res.status}`);
      const json = (await res.json()) as {
        result?: T;
        error?: { message?: string };
      };
      if (json.error) throw new Error(json.error.message ?? "RPC error");
      return json.result as T;
    } catch (err) {
      lastError = err;
    }
  }
  throw lastError;
}

export async function fetchSolanaActivity(
  address: string,
): Promise<NetworkActivity> {
  try {
    const balance = await solanaRpc<{ value: number }>("getBalance", [
      address,
    ]);
    // Page signatures back to the oldest (1,000 per call, bounded at
    // 5,000) so active days cover far more history and wallet age is
    // exact unless the bound is hit. Sequential pages, 8s timeouts.
    const signatures: {
      signature?: string;
      blockTime?: number | null;
      err?: unknown;
    }[] = [];
    let before: string | undefined;
    let sigCapped = false;
    for (let page = 0; page < 5; page++) {
      const batch = await solanaRpc<
        { signature?: string; blockTime?: number | null; err?: unknown }[]
      >("getSignaturesForAddress", [
        address,
        { limit: 1000, ...(before ? { before } : {}) },
      ]);
      signatures.push(...batch);
      if (batch.length < 1000) break;
      before = batch[batch.length - 1]?.signature;
      if (!before) break;
      if (page === 4) {
        // Exactly 5,000 could be the whole history — probe one more.
        const extra = await solanaRpc<unknown[]>(
          "getSignaturesForAddress",
          [address, { limit: 1, before }],
        ).catch(() => [1]);
        sigCapped = extra.length > 0;
      }
    }
    // Failed transactions are not activity.
    const successful = signatures.filter((sig) => !sig.err);

    const activity: NetworkActivity = {
      ...SOLANA_BASE,
      balance: balance.value / 1e9,
      txCount: successful.length,
      txCapped: sigCapped,
    };
    // Fees are not in signature data and reading every transaction
    // would be far too heavy, so that component is neutral on Solana.
    activity.feesUnavailableReason = "not readable on Solana";
    // Active days + age from signature blockTimes. Counterparty
    // diversity is not in signature data, so that component is neutral.
    applyHistory(
      activity,
      metricsFromHistory(
        successful.map((sig) => ({
          ts: sig.blockTime ?? NaN,
          counterparty: null,
        })),
        sigCapped,
        null,
        false,
      ),
    );

    // Streak PDA via the existing lazy Solana chunk — imported only now,
    // when a Solana address is actually being checked.
    try {
      const [{ fetchStreakState }, { PublicKey }] = await Promise.all([
        import("@/components/solana/streakProgram"),
        import("@solana/web3.js"),
      ]);
      const state = await fetchStreakState(new PublicKey(address));
      if (state.exists) {
        const today = Math.floor(Date.now() / 86_400_000);
        activity.streakDays = state.streakDays;
        activity.totalPoints = state.totalPoints;
        // Points are 15/25/25 per mission; estimate lifetime missions
        // from the average mission value for scoring purposes.
        activity.missionsTotal = Math.round(state.totalPoints / (65 / 3));
        activity.today =
          state.lastDay === today
            ? {
                checkIn: Boolean(state.todayMask & 1),
                gm: Boolean(state.todayMask & 2),
                gn: Boolean(state.todayMask & 4),
              }
            : { checkIn: false, gm: false, gn: false };
      } else {
        activity.streakDays = 0;
        activity.missionsTotal = 0;
        activity.totalPoints = 0;
        activity.today = { checkIn: false, gm: false, gn: false };
      }
    } catch {
      /* streak unreadable — balance/tx score still stands */
    }
    return activity;
  } catch (err) {
    return { ...SOLANA_BASE, status: "error", error: describeError(err) };
  }
}

/* ────────────────────────────── Sui ───────────────────────────── */

const SUI_BASE: NetworkActivity = {
  key: "sui",
  name: "Sui",
  shortName: "SUI",
  logo: "/logos/sui.svg",
  color: "#298DFF",
  kind: "sui",
  isTestnet: false,
  symbol: "SUI",
  status: "ok",
  txCount: null,
  balance: null,
  activeDays: null,
  walletAgeDays: null,
  contractDiversity: null,
  historyTxCount: null,
  feesPaidUsd: null,
  streakDays: null,
  missionsTotal: null,
  totalPoints: null,
  today: null,
};

const SUI_GRAPHQL = "https://graphql.mainnet.sui.io/graphql";

interface SuiTxNode {
  digest?: string;
  sender?: { address?: string } | null;
  effects?: {
    timestamp?: string;
    gasEffects?: {
      gasSummary?: {
        computationCost?: string | number;
        storageCost?: string | number;
        storageRebate?: string | number;
      } | null;
    } | null;
  } | null;
}

/** Net gas paid by the sender, in MIST: computation + storage − rebate. */
function suiFeeNative(node: SuiTxNode, self: string): bigint | null | undefined {
  if (node.sender?.address?.toLowerCase() !== self) return undefined;
  const gas = node.effects?.gasEffects?.gasSummary;
  if (!gas) return null;
  try {
    const fee =
      BigInt(gas.computationCost ?? 0) +
      BigInt(gas.storageCost ?? 0) -
      BigInt(gas.storageRebate ?? 0);
    return fee > 0n ? fee : 0n;
  } catch {
    return null;
  }
}
interface SuiTxPage {
  pageInfo?: { hasPreviousPage?: boolean; startCursor?: string | null };
  nodes?: SuiTxNode[];
}

export async function fetchSuiActivity(
  address: string,
): Promise<NetworkActivity> {
  try {
    const query = `query($a:SuiAddress!){
      address(address:$a){
        balance(coinType:"0x2::sui::SUI"){ totalBalance }
        objects(first:50, filter:{type:"${SUI_STREAK_TYPE}"}){
          nodes{ contents{ json } }
        }
      }
      transactions(last:50, filter:{affectedAddress:$a}){
        pageInfo{ hasPreviousPage startCursor }
        nodes{ digest sender{ address } effects{ timestamp gasEffects{ gasSummary{ computationCost storageCost storageRebate } } } }
      }
      oldest: transactions(first:1, filter:{affectedAddress:$a}){
        nodes{ effects{ timestamp } }
      }
    }`;
    const res = await fetchWithTimeout(SUI_GRAPHQL, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ query, variables: { a: address } }),
    });
    if (!res.ok) throw new Error(`Sui GraphQL HTTP ${res.status}`);
    const json = (await res.json()) as {
      data?: {
        address?: {
          balance?: { totalBalance?: string };
          objects?: {
            nodes?: { contents?: { json?: Record<string, unknown> } }[];
          };
        };
        transactions?: SuiTxPage;
        oldest?: { nodes?: SuiTxNode[] };
      };
      errors?: { message?: string }[];
    };
    if (json.errors?.length) {
      throw new Error(json.errors[0].message ?? "Sui GraphQL error");
    }

    const txNodes = json.data?.transactions?.nodes ?? [];
    const txCapped = Boolean(
      json.data?.transactions?.pageInfo?.hasPreviousPage,
    );
    const activity: NetworkActivity = {
      ...SUI_BASE,
      balance:
        json.data?.address?.balance?.totalBalance !== undefined
          ? Number(json.data.address.balance.totalBalance) / 1e9
          : null,
      txCount: txNodes.length,
      txCapped,
      streakDays: 0,
      missionsTotal: 0,
      totalPoints: 0,
      today: { checkIn: false, gm: false, gn: false },
    };

    // History: page backwards through the latest 1,000 transactions for
    // active days; the separate oldest-tx read keeps wallet age exact.
    // Counterparty diversity is not exposed per-tx here, so it is neutral.
    try {
      const self = address.toLowerCase();
      const historyTxs: HistoryTx[] = txNodes.map((n) => ({
        ts: n.effects?.timestamp
          ? Date.parse(n.effects.timestamp) / 1000
          : NaN,
        counterparty: null,
        feeNative: suiFeeNative(n, self),
      }));
      let cursor = json.data?.transactions?.pageInfo?.startCursor;
      let hasPrevious = txCapped;
      for (
        let page = 1;
        page < HISTORY_PAGE_LIMIT && hasPrevious && cursor;
        page++
      ) {
        const pageRes = await fetchWithTimeout(SUI_GRAPHQL, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            query: `query($a:SuiAddress!,$c:String!){
              transactions(last:50, before:$c, filter:{affectedAddress:$a}){
                pageInfo{ hasPreviousPage startCursor }
                nodes{ sender{ address } effects{ timestamp gasEffects{ gasSummary{ computationCost storageCost storageRebate } } } }
              }
            }`,
            variables: { a: address, c: cursor },
          }),
        });
        if (!pageRes.ok) break;
        const pageJson = (await pageRes.json()) as {
          data?: { transactions?: SuiTxPage };
        };
        const pageData = pageJson.data?.transactions;
        for (const n of pageData?.nodes ?? []) {
          historyTxs.push({
            ts: n.effects?.timestamp
              ? Date.parse(n.effects.timestamp) / 1000
              : NaN,
            counterparty: null,
            feeNative: suiFeeNative(n, self),
          });
        }
        hasPrevious = Boolean(pageData?.pageInfo?.hasPreviousPage);
        cursor = pageData?.pageInfo?.startCursor;
      }
      const oldestTs = json.data?.oldest?.nodes?.[0]?.effects?.timestamp;
      const history = metricsFromHistory(
        historyTxs,
        hasPrevious,
        oldestTs ? Date.parse(oldestTs) / 1000 : null,
        false,
      );
      applyHistory(activity, history);
      if (activity.historyTxCount !== null) {
        await applyFees(activity, history, {
          priceId: "sui",
          decimals: 9,
          unavailableReason: "native-token price unavailable",
        });
      }
      // txCount was only the first page; the history window is a
      // better lower bound once we have paged further.
      if ((activity.historyTxCount ?? 0) > txNodes.length) {
        activity.txCount = activity.historyTxCount;
        activity.txCapped = hasPrevious;
      }
    } catch {
      /* history unreadable — tx/balance score still stands */
    }

    // A wallet may own several Streak objects; score the strongest one
    // (most points), matching the dashboard card's choice.
    const streaks = (json.data?.address?.objects?.nodes ?? [])
      .map((n) => n.contents?.json)
      .filter((j): j is Record<string, unknown> => Boolean(j))
      .sort(
        (a, b) => Number(b.total_points ?? 0) - Number(a.total_points ?? 0),
      );
    const best = streaks[0];
    if (best) {
      const today = Math.floor(Date.now() / 86_400_000);
      const mask = Number(best.today_mask ?? 0);
      activity.streakDays = Number(best.streak_days ?? 0);
      activity.totalPoints = Number(best.total_points ?? 0);
      activity.missionsTotal = Math.round(
        activity.totalPoints / (65 / 3),
      );
      activity.today =
        Number(best.last_day ?? 0) === today
          ? {
              checkIn: Boolean(mask & 1),
              gm: Boolean(mask & 2),
              gn: Boolean(mask & 4),
            }
          : { checkIn: false, gm: false, gn: false };
    }
    return activity;
  } catch (err) {
    return { ...SUI_BASE, status: "error", error: describeError(err) };
  }
}

/* ────────────────────────────── TON ───────────────────────────── */

const TON_BASE: NetworkActivity = {
  key: "ton",
  name: "TON",
  shortName: "GRAM",
  logo: "/logos/ton.svg",
  color: "#0098EA",
  kind: "ton",
  isTestnet: false,
  symbol: "GRAM",
  status: "ok",
  txCount: null,
  balance: null,
  activeDays: null,
  walletAgeDays: null,
  contractDiversity: null,
  historyTxCount: null,
  feesPaidUsd: null,
  streakDays: null,
  missionsTotal: null,
  totalPoints: null,
  today: null,
};

interface TonTx {
  utime?: number;
  /** total fee charged to this account, nanotons (storage + compute;
   *  on TON the account pays for incoming txs too, unlike EVM) */
  fee?: string;
  transaction_id?: { lt?: string; hash?: string } | null;
  in_msg?: { source?: string } | null;
  out_msgs?: { destination?: string }[] | null;
}

export async function fetchTonActivity(
  address: string,
): Promise<NetworkActivity> {
  const base = TON_MAINNET_RPC_ENDPOINTS[0];
  try {
    const balanceRes = await fetchWithTimeout(
      `${base}/getAddressBalance?address=${encodeURIComponent(address)}`,
      {},
      TON_RPC_TIMEOUT_MS,
    );
    const balanceJson = (await balanceRes.json()) as {
      ok?: boolean;
      result?: string;
      error?: string;
    };
    if (!balanceJson.ok) {
      throw new Error(balanceJson.error ?? `toncenter HTTP ${balanceRes.status}`);
    }
    // Page transactions back with the lt/hash cursor (100 per call,
    // bounded at 1,000; the cursor page repeats its last tx, deduped
    // by lt+hash) so active days cover more history and wallet age is
    // exact unless the bound is hit.
    const txs: TonTx[] = [];
    const seen = new Set<string>();
    let cursor: { lt: string; hash: string } | null = null;
    let txCapped = false;
    for (let page = 0; page < 10; page++) {
      const cursorQuery = cursor
        ? `&lt=${encodeURIComponent(cursor.lt)}&hash=${encodeURIComponent(cursor.hash)}`
        : "";
      const txRes = await fetchWithTimeout(
        `${base}/getTransactions?address=${encodeURIComponent(address)}&limit=100${cursorQuery}`,
        {},
        TON_RPC_TIMEOUT_MS,
      );
      const txJson = (await txRes.json()) as {
        ok?: boolean;
        result?: TonTx[];
      };
      if (!txJson.ok || !Array.isArray(txJson.result)) {
        // A failed read must not masquerade as zero transactions.
        if (page === 0) {
          throw new Error("toncenter getTransactions failed");
        }
        txCapped = true;
        break;
      }
      const batch = txJson.result;
      let added = 0;
      for (const tx of batch) {
        const id = `${tx.transaction_id?.lt ?? ""}:${tx.transaction_id?.hash ?? ""}`;
        if (seen.has(id)) continue;
        seen.add(id);
        txs.push(tx);
        added++;
      }
      if (batch.length < 100 || added === 0) break;
      const last = batch[batch.length - 1]?.transaction_id;
      if (!last?.lt || !last?.hash) break;
      cursor = { lt: last.lt, hash: last.hash };
      if (page === 9) {
        // Exactly 1,000 could be the whole history — probe one more.
        try {
          const probeRes = await fetchWithTimeout(
            `${base}/getTransactions?address=${encodeURIComponent(address)}&limit=2&lt=${encodeURIComponent(cursor.lt)}&hash=${encodeURIComponent(cursor.hash)}`,
            {},
            TON_RPC_TIMEOUT_MS,
          );
          const probeJson = (await probeRes.json()) as {
            ok?: boolean;
            result?: TonTx[];
          };
          txCapped =
            !probeJson.ok ||
            !Array.isArray(probeJson.result) ||
            probeJson.result.length > 1;
        } catch {
          txCapped = true;
        }
      }
    }

    const activity: NetworkActivity = {
      ...TON_BASE,
      balance: Number(balanceJson.result ?? 0) / 1e9,
      txCount: txs.length,
      txCapped,
    };
    const history = metricsFromHistory(
      txs.map((tx) => {
        const destinations = (tx.out_msgs ?? [])
          .map((m) => m.destination)
          .filter((d): d is string => Boolean(d));
        return {
          ts: tx.utime ?? NaN,
          counterparty: destinations[0] ?? tx.in_msg?.source ?? null,
          counterparties: destinations,
          feeNative: bigintOrNull(tx.fee),
        };
      }),
      txCapped,
    );
    applyHistory(activity, history);
    if (activity.historyTxCount !== null) {
      await applyFees(activity, history, {
        priceId: "the-open-network",
        decimals: 9,
        unavailableReason: "native-token price unavailable",
      });
    }

    // Streak contract read via the existing lazy TON chunk, on demand.
    try {
      const { fetchStreakState } = await import(
        "@/components/ton/streakClient"
      );
      const state = await fetchStreakState(address);
      const today = Math.floor(Date.now() / 86_400_000);
      activity.streakDays = state.exists ? state.streakDays : 0;
      activity.totalPoints = state.exists ? state.totalPoints : 0;
      activity.missionsTotal = state.exists
        ? Math.round(state.totalPoints / (65 / 3))
        : 0;
      activity.today =
        state.exists && state.lastDay === today
          ? {
              checkIn: Boolean(state.todayMask & 1),
              gm: Boolean(state.todayMask & 2),
              gn: Boolean(state.todayMask & 4),
            }
          : { checkIn: false, gm: false, gn: false };
    } catch {
      /* streak unreadable — balance/tx score still stands */
    }
    return activity;
  } catch (err) {
    return { ...TON_BASE, status: "error", error: describeError(err) };
  }
}

export type { TodayMissions };
