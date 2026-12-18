"use client";

/**
 * Client for the DGDreams Solana streak program (mainnet).
 *
 * Interface (byte-identical to the devnet build that was smoke-tested):
 * - PDA seeds ["streak", wallet]
 * - 1-byte discriminators: 0 = Check-in (15), 1 = GM (25), 2 = GN (25)
 * - accounts [user signer+writable, PDA writable, system program]
 * - 64-byte state: owner 32 | last_day u64 LE @32 | streak_days u32 LE @40
 *   | total_points u64 LE @44 | today_mask u8 @52 | bump u8 @53
 * - duplicate same-day mission -> custom program error 0
 * - Run all 3 = three instructions in one transaction
 *
 * Resilience rules learned from the devnet slice (which froze a weak
 * machine): endpoint failover, 8s timeout on every RPC call, and HTTP
 * polling confirmation — never websocket confirmTransaction.
 *
 * This module imports @solana/web3.js, so it must only be reached through
 * the lazy Non-EVM chunk (SolanaWalletBridge via next/dynamic). Nothing in
 * the Today tab may import it, directly or transitively.
 */

import {
  Connection,
  PublicKey,
  SystemProgram,
  Transaction,
  TransactionInstruction,
  type SendOptions,
} from "@solana/web3.js";

import {
  SOLANA_MAINNET_RPC_ENDPOINTS,
  SOLANA_PROGRAM_ID,
  SOLANA_RPC_TIMEOUT_MS,
} from "@/config/solana";
import type { MissionId } from "@/lib/ritual";

export const PROGRAM_ID = new PublicKey(SOLANA_PROGRAM_ID);

/** Mission -> on-chain discriminator byte. */
export const MISSION_DISCRIMINATOR: Record<MissionId, number> = {
  checkIn: 0,
  gm: 1,
  gn: 2,
};

export interface StreakState {
  /** false when the PDA does not exist yet (wallet never ran a mission) */
  exists: boolean;
  /** UTC day number (unix_ts / 86400) of the last mission, 0 if none */
  lastDay: number;
  streakDays: number;
  totalPoints: number;
  /** bit i = discriminator i done on lastDay */
  todayMask: number;
}

export const EMPTY_STATE: StreakState = {
  exists: false,
  lastDay: 0,
  streakDays: 0,
  totalPoints: 0,
  todayMask: 0,
};

/* ─────────── connections with timeout + failover ─────────── */

/**
 * fetch with a hard timeout. web3.js accepts a custom fetch in the
 * Connection config; without this a dead endpoint can hang a request
 * (and the wallet popup behind it) indefinitely.
 */
const timeoutFetch: typeof fetch = (input, init) => {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), SOLANA_RPC_TIMEOUT_MS);
  const signal = init?.signal
    ? AbortSignal.any([init.signal, controller.signal])
    : controller.signal;
  return fetch(input, { ...init, signal }).finally(() =>
    clearTimeout(timer),
  );
};

const connections = new Map<string, Connection>();

export function connectionFor(endpoint: string): Connection {
  let conn = connections.get(endpoint);
  if (!conn) {
    conn = new Connection(endpoint, {
      commitment: "confirmed",
      fetch: timeoutFetch,
      // No websocket subscriptions anywhere in this slice; point the ws
      // endpoint at the same host so nothing ever dials a default one.
      wsEndpoint: endpoint.replace(/^https:/, "wss:"),
    });
    connections.set(endpoint, conn);
  }
  return conn;
}

/**
 * Run `fn` against each endpoint in order until one answers. Any failure
 * (403, 429, timeout, network) moves to the next endpoint; the last error
 * is thrown only when every endpoint failed.
 */
export async function withFailover<T>(
  fn: (connection: Connection, endpoint: string) => Promise<T>,
): Promise<T> {
  let lastError: unknown = new Error("No Solana RPC endpoint configured");
  for (const endpoint of SOLANA_MAINNET_RPC_ENDPOINTS) {
    try {
      return await fn(connectionFor(endpoint), endpoint);
    } catch (err) {
      lastError = err;
    }
  }
  throw lastError;
}

/* ─────────── PDA + state ─────────── */

export function streakPda(wallet: PublicKey): PublicKey {
  return PublicKey.findProgramAddressSync(
    [new TextEncoder().encode("streak"), wallet.toBytes()],
    PROGRAM_ID,
  )[0];
}

export function parseStreakState(data: Uint8Array): StreakState {
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  return {
    exists: true,
    lastDay: Number(view.getBigUint64(32, true)),
    streakDays: view.getUint32(40, true),
    totalPoints: Number(view.getBigUint64(44, true)),
    todayMask: data[52],
  };
}

/** Read the wallet's streak PDA. Missing account = fresh empty state. */
export async function fetchStreakState(
  wallet: PublicKey,
): Promise<StreakState> {
  const pda = streakPda(wallet);
  const info = await withFailover((conn) =>
    conn.getAccountInfo(pda, "confirmed"),
  );
  if (!info) return EMPTY_STATE;
  return parseStreakState(info.data);
}

/* ─────────── sending missions ─────────── */

export function missionInstruction(
  wallet: PublicKey,
  mission: MissionId,
): TransactionInstruction {
  return new TransactionInstruction({
    programId: PROGRAM_ID,
    keys: [
      { pubkey: wallet, isSigner: true, isWritable: true },
      { pubkey: streakPda(wallet), isSigner: false, isWritable: true },
      { pubkey: SystemProgram.programId, isSigner: false, isWritable: false },
    ],
    // web3.js types this as Buffer; a Uint8Array serializes identically
    // and avoids relying on a global Buffer polyfill in the browser.
    data: Uint8Array.from([MISSION_DISCRIMINATOR[mission]]) as Buffer,
  });
}

type SendTransaction = (
  transaction: Transaction,
  connection: Connection,
  options?: SendOptions,
) => Promise<string>;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Confirm by HTTP polling only. The websocket confirmation path churned
 * hard enough to freeze a weak machine during the devnet slice; polling
 * getSignatureStatuses every 1.5s is a handful of tiny requests.
 */
async function confirmByPolling(
  signature: string,
  lastValidBlockHeight: number,
): Promise<void> {
  const deadline = Date.now() + 90_000;
  while (Date.now() < deadline) {
    const status = await withFailover(async (conn) => {
      const res = await conn.getSignatureStatuses([signature], {
        searchTransactionHistory: true,
      });
      return res.value[0];
    }).catch(() => null);

    if (status?.err) {
      throw new Error(
        `Transaction failed on chain: ${JSON.stringify(status.err)}`,
      );
    }
    if (
      status?.confirmationStatus === "confirmed" ||
      status?.confirmationStatus === "finalized"
    ) {
      return;
    }

    // Give up once the blockhash can no longer land, instead of polling
    // a dead signature until the deadline.
    const blockHeight = await withFailover((conn) =>
      conn.getBlockHeight("confirmed"),
    ).catch(() => null);
    if (blockHeight !== null && blockHeight > lastValidBlockHeight) {
      throw new Error(
        "Transaction expired before it landed. Nothing was charged — try again.",
      );
    }

    await sleep(1_500);
  }
  throw new Error(
    "Transaction sent but not confirmed in time. Check the explorer before retrying.",
  );
}

/**
 * Send one or more missions in a single transaction (Run all 3 = three
 * instructions, one signature, one fee). Returns the signature.
 */
export async function sendMissions(
  sendTransaction: SendTransaction,
  wallet: PublicKey,
  missions: MissionId[],
): Promise<string> {
  if (missions.length === 0) throw new Error("No missions to send");

  const tx = new Transaction();
  for (const mission of missions) {
    tx.add(missionInstruction(wallet, mission));
  }
  tx.feePayer = wallet;

  // Blockhash from whichever endpoint answers first; hand that same
  // connection to the wallet adapter for submission.
  const { blockhash, lastValidBlockHeight, connection } = await withFailover(
    async (conn) => {
      const latest = await conn.getLatestBlockhash("confirmed");
      return { ...latest, connection: conn };
    },
  );
  tx.recentBlockhash = blockhash;

  const signature = await sendTransaction(tx, connection, {
    preflightCommitment: "confirmed",
  });

  await confirmByPolling(signature, lastValidBlockHeight);
  return signature;
}

/** True when an error is the program's duplicate-mission rejection (0). */
export function isDuplicateMissionError(err: unknown): boolean {
  const text =
    err instanceof Error
      ? `${err.message} ${JSON.stringify(
          (err as { logs?: string[] }).logs ?? [],
        )}`
      : String(err);
  return (
    text.includes("custom program error: 0x0") ||
    text.includes('"Custom":0') ||
    text.includes("Custom: 0")
  );
}

/** Human-readable error for the card's error line. */
export function describeSolanaError(err: unknown): string {
  if (isDuplicateMissionError(err)) {
    return "Already done today — the program rejected the duplicate.";
  }
  const message = err instanceof Error ? err.message : String(err);
  if (/user rejected|rejected the request/i.test(message)) {
    return "Wallet rejected the transaction.";
  }
  if (/insufficient|0x1\b/i.test(message) && /lamport|fund/i.test(message)) {
    return "Not enough SOL for the fee (and first-time account rent).";
  }
  if (/abort|timed out|timeout|failed to fetch|network/i.test(message)) {
    return "Solana RPC is unreachable right now. Try again in a moment.";
  }
  return message.length > 180 ? `${message.slice(0, 177)}…` : message;
}
