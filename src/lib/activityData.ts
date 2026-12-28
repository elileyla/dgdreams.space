/**
 * Activity Score data fetching — client-side only, no API route, no keys.
 *
 * EVM networks are read with batched JSON-RPC (balance + nonce + NikBase
 * getUserData/getFlags in one POST) against the public RPCs already in
 * config/chains.ts, with endpoint failover and an 8s timeout per attempt.
 * Chains are checked through a small concurrency pool so 22 networks do
 * not stampede a weak machine or the public endpoints.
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
    streakDays: null,
    missionsTotal: null,
    totalPoints: null,
    today: null,
  };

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
    const [balance, signatures] = await Promise.all([
      solanaRpc<{ value: number }>("getBalance", [address]),
      solanaRpc<unknown[]>("getSignaturesForAddress", [
        address,
        { limit: 1000 },
      ]),
    ]);

    const activity: NetworkActivity = {
      ...SOLANA_BASE,
      balance: balance.value / 1e9,
      txCount: signatures.length,
      txCapped: signatures.length >= 1000,
    };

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
  streakDays: null,
  missionsTotal: null,
  totalPoints: null,
  today: null,
};

const SUI_GRAPHQL = "https://graphql.mainnet.sui.io/graphql";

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
      transactions(first:100, filter:{affectedAddress:$a}){
        pageInfo{ hasNextPage }
        nodes{ digest }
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
        transactions?: {
          pageInfo?: { hasNextPage?: boolean };
          nodes?: unknown[];
        };
      };
      errors?: { message?: string }[];
    };
    if (json.errors?.length) {
      throw new Error(json.errors[0].message ?? "Sui GraphQL error");
    }

    const txNodes = json.data?.transactions?.nodes ?? [];
    const activity: NetworkActivity = {
      ...SUI_BASE,
      balance:
        json.data?.address?.balance?.totalBalance !== undefined
          ? Number(json.data.address.balance.totalBalance) / 1e9
          : null,
      txCount: txNodes.length,
      txCapped: Boolean(json.data?.transactions?.pageInfo?.hasNextPage),
      streakDays: 0,
      missionsTotal: 0,
      totalPoints: 0,
      today: { checkIn: false, gm: false, gn: false },
    };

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
  streakDays: null,
  missionsTotal: null,
  totalPoints: null,
  today: null,
};

export async function fetchTonActivity(
  address: string,
): Promise<NetworkActivity> {
  const base = TON_MAINNET_RPC_ENDPOINTS[0];
  try {
    const [balanceRes, txRes] = await Promise.all([
      fetchWithTimeout(
        `${base}/getAddressBalance?address=${encodeURIComponent(address)}`,
        {},
        TON_RPC_TIMEOUT_MS,
      ),
      fetchWithTimeout(
        `${base}/getTransactions?address=${encodeURIComponent(address)}&limit=100`,
        {},
        TON_RPC_TIMEOUT_MS,
      ),
    ]);
    const balanceJson = (await balanceRes.json()) as {
      ok?: boolean;
      result?: string;
      error?: string;
    };
    if (!balanceJson.ok) {
      throw new Error(balanceJson.error ?? `toncenter HTTP ${balanceRes.status}`);
    }
    const txJson = (await txRes.json()) as {
      ok?: boolean;
      result?: unknown[];
    };
    const txs = txJson.ok && Array.isArray(txJson.result) ? txJson.result : [];

    const activity: NetworkActivity = {
      ...TON_BASE,
      balance: Number(balanceJson.result ?? 0) / 1e9,
      txCount: txs.length,
      txCapped: txs.length >= 100,
    };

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
