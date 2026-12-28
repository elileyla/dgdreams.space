/**
 * TON streak client — address derivation, transaction payloads and RPC reads.
 *
 * Loaded ONLY through TonWalletBridge (next/dynamic, first Non-EVM tab open).
 * Nothing in the Today tab may import this file.
 *
 * There is no backend contract to deploy: each wallet's own streak contract
 * is derived deterministically from (code, initData(owner)) and deployed with
 * `stateInit` in its first mission transaction. Reads use toncenter API v2
 * with tonapi.io as a failover, with a hard 8s timeout per endpoint.
 */

import { Address, beginCell, Cell, contractAddress, storeStateInit } from "@ton/core";

import type { MissionId } from "@/lib/ritual";
import {
  TON_CODE_BOC_BASE64,
  TON_MISSION_OPCODE,
  TON_RPC_TIMEOUT_MS,
  TON_TONAPI_BASE,
  TON_MAINNET_RPC_ENDPOINTS,
} from "@/config/ton";

export const MISSION_BIT: Record<MissionId, number> = {
  checkIn: 0,
  gm: 1,
  gn: 2,
};

export interface StreakState {
  exists: boolean;
  lastDay: number;
  streakDays: number;
  totalPoints: number;
  todayMask: number;
}

const EMPTY_STATE: StreakState = {
  exists: false,
  lastDay: 0,
  streakDays: 0,
  totalPoints: 0,
  todayMask: 0,
};

function codeCell(): Cell {
  return Cell.fromBase64(TON_CODE_BOC_BASE64);
}

/** Storage layout matches Tolk's Storage struct (see streak.tolk). */
function initData(owner: Address): Cell {
  return beginCell()
    .storeAddress(owner)
    .storeInt(0, 64)
    .storeInt(0, 64)
    .storeInt(0, 64)
    .storeUint(0, 8)
    .endCell();
}

/** Derived contract address + stateInit cells for the first (deploying) tx. */
export function contractFor(ownerFriendly: string) {
  const owner = Address.parse(ownerFriendly);
  const code = codeCell();
  const data = initData(owner);
  return {
    address: contractAddress(0, { code, data }),
    // TonConnect expects one base64 BoC of the serialized StateInit cell.
    stateInit: beginCell()
      .store(storeStateInit({ code, data }))
      .endCell()
      .toBoc()
      .toString("base64"),
  };
}

export function payloadFor(mission: MissionId): string {
  return beginCell()
    .storeUint(TON_MISSION_OPCODE, 32)
    .storeUint(MISSION_BIT[mission], 8)
    .endCell()
    .toBoc()
    .toString("base64");
}

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`TON RPC timed out after ${ms}ms`)), ms);
    promise.then(
      (v) => { clearTimeout(timer); resolve(v); },
      (e: unknown) => { clearTimeout(timer); reject(e instanceof Error ? e : new Error(String(e))); },
    );
  });
}

function parseStackNum(item: unknown): number {
  if (Array.isArray(item)) {
    const raw = String(item[1] ?? "0");
    const n = raw.startsWith("0x") || raw.startsWith("-0x") ? BigInt(raw) : BigInt(raw);
    return Number(n);
  }
  const obj = item as { value?: string | number } | null;
  return Number(obj?.value ?? 0);
}

/** Returns null when the contract is not deployed yet, throws on RPC failure. */
async function readStateViaToncenter(address: string): Promise<StreakState | null> {
  const base = TON_MAINNET_RPC_ENDPOINTS[0];
  const res = await withTimeout(
    fetch(`${base}/runGetMethod`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ address, method: "state", stack: [] }),
    }),
    TON_RPC_TIMEOUT_MS,
  );
  const json = await res.json();
  if (json?.ok) {
    const result = json.result ?? {};
    // TVM exit_code -13 = "no code" (contract not deployed yet).
    if (result.exit_code !== undefined && result.exit_code !== 0) return EMPTY_STATE;
    if (Array.isArray(result.stack) && result.stack.length >= 4) {
      const [lastDay, streakDays, totalPoints, todayMask] = result.stack.map(parseStackNum);
      return { exists: true, lastDay, streakDays, totalPoints, todayMask };
    }
    return EMPTY_STATE;
  }
  const err = String(json?.error ?? "");
  // Not deployed / uninitialized accounts have no code to run getters on.
  if (/not deployed|uninit|no code|cannot.*get method|not found|inactive/i.test(err)) {
    return EMPTY_STATE;
  }
  throw new Error(err || `toncenter HTTP ${res.status}`);
}

async function readStateViaTonapi(address: string): Promise<StreakState | null> {
  const res = await withTimeout(
    fetch(`${TON_TONAPI_BASE}/blockchain/accounts/${encodeURIComponent(address)}/methods/state?args=[]`),
    TON_RPC_TIMEOUT_MS,
  );
  const json = await res.json();
  const result = json?.result ?? {};
  if (json?.ok) {
    if (result.exit_code !== undefined && result.exit_code !== 0) return EMPTY_STATE;
    const stack = result.stack;
    if (Array.isArray(stack) && stack.length >= 4) {
      const [lastDay, streakDays, totalPoints, todayMask] = stack.map(parseStackNum);
      return { exists: true, lastDay, streakDays, totalPoints, todayMask };
    }
    return EMPTY_STATE;
  }
  if (res.status === 400 || /not found|no contract|uninit/i.test(String(json?.error ?? ""))) {
    return EMPTY_STATE;
  }
  throw new Error(String(json?.error ?? `tonapi HTTP ${res.status}`));
}

/** Fail over to tonapi only on transport/rate-limit failures, not on "not deployed". */
export async function fetchStreakState(ownerFriendly: string): Promise<StreakState> {
  const { address } = contractFor(ownerFriendly);
  const raw = address.toRawString();
  let lastError: unknown = null;
  for (const read of [readStateViaToncenter, readStateViaTonapi]) {
    try {
      const state = await read(raw);
      if (state) return state;
    } catch (err) {
      lastError = err;
    }
  }
  throw lastError instanceof Error ? lastError : new Error("All TON RPC endpoints failed");
}

export function describeTonError(err: unknown): string {
  const msg = String(err instanceof Error ? err.message : err);
  if (/401|not owner/i.test(msg)) return "Only the connected wallet can run its own missions.";
  if (/403|already/i.test(msg)) return "This mission is already on chain today.";
  if (/USER_REJECTED|rejected|denied|cancel/i.test(msg)) return "Transaction cancelled in the wallet.";
  if (/TIMEOUT|timed out|too many requests|429/i.test(msg)) {
    return "TON RPC is busy — try again in a moment.";
  }
  if (/insufficient|not enough/i.test(msg)) return "Not enough GRAM in the wallet for gas.";
  return msg.slice(0, 180) || "TON transaction failed.";
}

export function isDuplicateMissionError(err: unknown): boolean {
  return /403|already/i.test(String(err instanceof Error ? err.message : err));
}
