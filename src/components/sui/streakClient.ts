/**
 * Sui streak client — reads and PTB building for `dgdreams::streak`.
 *
 * Loaded ONLY through SuiWalletBridge (next/dynamic, first Non-EVM tab
 * open). Nothing in the Today tab may import this file.
 *
 * Reads go through our own SuiGrpcClients so they can fail over across
 * the verified public endpoints with an 8s timeout each; the wallet's
 * signAndExecuteTransaction (via dApp Kit) uses the first endpoint.
 * No subscriptions/websockets anywhere.
 *
 * Create flow: Move `create(clock)` transfers the new Streak object to
 * the sender internally, so the object is NOT available as a PTB input
 * in the same transaction. A first-time user therefore signs twice:
 * `create` alone first, then the mission(s) in a second transaction
 * once the object is readable. (If `create` ever returns the object
 * instead of transferring it, this can collapse into one PTB.)
 */

import { SuiGrpcClient } from "@mysten/sui/grpc";
import { Transaction } from "@mysten/sui/transactions";

import type { MissionId } from "@/lib/ritual";
import {
  SUI_CLOCK_OBJECT_ID,
  SUI_MAINNET_GRPC_ENDPOINTS,
  SUI_NETWORK,
  SUI_PACKAGE_CONFIGURED,
  SUI_PACKAGE_ID,
  SUI_RPC_TIMEOUT_MS,
  SUI_STREAK_TYPE,
} from "@/config/sui";

/** today_mask bit per mission — matches streak.move (bit0/1/2). */
export const MISSION_BIT: Record<MissionId, number> = {
  checkIn: 0,
  gm: 1,
  gn: 2,
};

const MISSION_FUNCTION: Record<MissionId, string> = {
  checkIn: "check_in",
  gm: "gm",
  gn: "gn",
};

export interface StreakState {
  exists: boolean;
  objectId: string | null;
  /** UTC day number of the most recent mission; 0 = never played. */
  lastDay: number;
  streakDays: number;
  totalPoints: number;
  todayMask: number;
}

const EMPTY_STATE: StreakState = {
  exists: false,
  objectId: null,
  lastDay: 0,
  streakDays: 0,
  totalPoints: 0,
  todayMask: 0,
};

/* ── clients + timeout/failover ── */

let readClients: SuiGrpcClient[] | null = null;

function getReadClients(): SuiGrpcClient[] {
  if (!readClients) {
    readClients = SUI_MAINNET_GRPC_ENDPOINTS.map(
      (baseUrl) => new SuiGrpcClient({ network: SUI_NETWORK, baseUrl }),
    );
  }
  return readClients;
}

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(
      () => reject(new Error(`Sui RPC timed out after ${ms}ms`)),
      ms,
    );
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (err: unknown) => {
        clearTimeout(timer);
        reject(err instanceof Error ? err : new Error(String(err)));
      },
    );
  });
}

/** Try each endpoint in order; only give up when all of them fail. */
async function withFailover<T>(
  run: (client: SuiGrpcClient) => Promise<T>,
): Promise<T> {
  let lastError: unknown = null;
  for (const client of getReadClients()) {
    try {
      return await withTimeout(run(client), SUI_RPC_TIMEOUT_MS);
    } catch (err) {
      lastError = err;
    }
  }
  throw lastError instanceof Error
    ? lastError
    : new Error("All Sui RPC endpoints failed");
}

/* ── reading the Streak object ── */

/**
 * BCS layout of `dgdreams::streak::Streak` (see
 * programs/dgdreams-streak-sui/sources/streak.move):
 *   id: UID (32) · owner: address (32) · last_day: u64 LE ·
 *   streak_days: u64 LE · total_points: u64 LE · today_mask: u8
 * Parsing `content` bytes directly avoids the transport-dependent
 * shape of the `json` representation.
 */
const STREAK_BCS_LENGTH = 32 + 32 + 8 + 8 + 8 + 1;

function toBytes(content: unknown): Uint8Array | null {
  if (content instanceof Uint8Array) return content;
  if (Array.isArray(content)) return Uint8Array.from(content as number[]);
  if (typeof content === "string") {
    try {
      const binary = atob(content);
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
      return bytes;
    } catch {
      return null;
    }
  }
  return null;
}

function readU64Le(bytes: Uint8Array, offset: number): number {
  let value = 0n;
  for (let i = 7; i >= 0; i--) {
    value = (value << 8n) | BigInt(bytes[offset + i]);
  }
  // Day numbers and points stay far below Number.MAX_SAFE_INTEGER.
  return Number(value);
}

function parseStreakObject(
  objectId: string,
  content: unknown,
): StreakState | null {
  const bytes = toBytes(content);
  if (!bytes || bytes.length < STREAK_BCS_LENGTH) return null;
  return {
    exists: true,
    objectId,
    lastDay: readU64Le(bytes, 64),
    streakDays: readU64Le(bytes, 72),
    totalPoints: readU64Le(bytes, 80),
    todayMask: bytes[88],
  };
}

/**
 * Find the wallet's Streak object. `create` is permissionless, so a
 * wallet could own several; pick deterministically — most points,
 * then most recent day, then longest streak — so the card always
 * continues the same object.
 */
export async function fetchStreakState(owner: string): Promise<StreakState> {
  if (!SUI_PACKAGE_CONFIGURED) return EMPTY_STATE;

  const objects = await withFailover(async (client) => {
    const page = await client.listOwnedObjects({
      owner,
      type: SUI_STREAK_TYPE,
      include: { content: true },
      limit: 50,
    });
    return page.objects;
  });

  const states = objects
    .map((obj) => parseStreakObject(obj.objectId, obj.content))
    .filter((state): state is StreakState => state !== null)
    .sort(
      (a, b) =>
        b.totalPoints - a.totalPoints ||
        b.lastDay - a.lastDay ||
        b.streakDays - a.streakDays,
    );

  return states[0] ?? EMPTY_STATE;
}

/* ── sending missions ── */

/** Signs + executes via the connected wallet (dApp Kit action). */
export type SignAndExecute = (
  transaction: Transaction,
) => Promise<
  | { $kind: "Transaction"; Transaction: { digest: string } }
  | {
      $kind: "FailedTransaction";
      FailedTransaction: {
        digest?: string;
        status: { error?: { message?: string } | null };
      };
    }
>;

async function execute(
  signAndExecute: SignAndExecute,
  transaction: Transaction,
): Promise<string> {
  const result = await signAndExecute(transaction);
  if (result.$kind === "FailedTransaction") {
    throw new Error(
      result.FailedTransaction.status.error?.message ??
        "Transaction failed on Sui",
    );
  }
  return result.Transaction.digest;
}

function buildCreateTx(): Transaction {
  const tx = new Transaction();
  tx.moveCall({
    target: `${SUI_PACKAGE_ID}::streak::create`,
    arguments: [tx.object(SUI_CLOCK_OBJECT_ID)],
  });
  return tx;
}

function buildMissionsTx(objectId: string, missions: MissionId[]): Transaction {
  const tx = new Transaction();
  for (const mission of missions) {
    tx.moveCall({
      target: `${SUI_PACKAGE_ID}::streak::${MISSION_FUNCTION[mission]}`,
      arguments: [tx.object(objectId), tx.object(SUI_CLOCK_OBJECT_ID)],
    });
  }
  return tx;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Send one mission, or several as one PTB (Run all 3). If the wallet
 * has no Streak object yet, `create` goes first as its own transaction
 * (see the create-flow note at the top), then we poll until the object
 * is readable and send the missions. Returns the missions digest.
 */
export async function sendMissions(
  signAndExecute: SignAndExecute,
  owner: string,
  missions: MissionId[],
  knownObjectId: string | null,
): Promise<string> {
  if (!SUI_PACKAGE_CONFIGURED) {
    throw new Error("Sui package is not configured yet.");
  }
  if (missions.length === 0) throw new Error("No missions to send.");

  let objectId = knownObjectId;
  if (!objectId) {
    const state = await fetchStreakState(owner);
    objectId = state.objectId;
  }

  if (!objectId) {
    await execute(signAndExecute, buildCreateTx());
    // Read-after-write: poll the failover reads until the object shows.
    for (let attempt = 0; attempt < 12 && !objectId; attempt++) {
      if (attempt > 0) await sleep(1_500);
      try {
        const state = await fetchStreakState(owner);
        objectId = state.objectId;
      } catch {
        /* keep polling */
      }
    }
    if (!objectId) {
      throw new Error(
        "Your streak was created, but it is not readable yet. Wait a few seconds and run the mission again.",
      );
    }
  }

  return execute(signAndExecute, buildMissionsTx(objectId, missions));
}

/* ── error mapping ── */

/**
 * Duplicate same-day mission: Move abort code 0 (EDuplicateMission in
 * streak.move). The exact message shape varies by wallet/transport, so
 * match the abort-code spellings we know plus the constant name.
 */
export function isDuplicateMissionError(err: unknown): boolean {
  const message = err instanceof Error ? err.message : String(err);
  return (
    /EDuplicateMission/i.test(message) ||
    /MoveAbort.*\b0\b/.test(message) ||
    /abort(?:ed)?(?:\s+with)?\s+code[:\s]+0\b/i.test(message)
  );
}

export function describeSuiError(err: unknown): string {
  const message = err instanceof Error ? err.message : String(err);
  if (isDuplicateMissionError(err)) {
    return "Already done today on Sui — the streak contract rejected the duplicate.";
  }
  if (/reject|denied|cancell?ed|user refused/i.test(message)) {
    return "Transaction rejected in the wallet.";
  }
  if (/insufficient|not enough|gas|balance/i.test(message)) {
    return "Not enough SUI for gas. Top up the wallet and try again.";
  }
  if (/timed out|fetch|network|rpc/i.test(message)) {
    return "Sui RPC did not answer. Check your connection and try again.";
  }
  if (/not configured/i.test(message)) {
    return "Sui is not live yet — the package ID is still being set up.";
  }
  return message.length > 180 ? `${message.slice(0, 180)}…` : message;
}
