import {
  Connection,
  PublicKey,
  SystemProgram,
  Transaction,
  TransactionInstruction,
} from "@solana/web3.js";

import {
  SOLANA_DEVNET_RPC_ENDPOINTS,
  SOLANA_STREAK_PROGRAM_ID,
} from "@/config/solana";
import type { SolanaStreakSnapshot } from "@/components/solana/SolanaWalletContext";

/**
 * Client for the on-chain Solana streak program (devnet).
 *
 * Imported ONLY by SolanaWalletBridge, which is lazy-loaded on the
 * dashboard — nothing statically loaded may import this file, or the
 * @solana/web3.js bundle leaks into the landing page and SSR.
 *
 * Program interface:
 * - Streak PDA seeds: [b"streak", user_pubkey]
 * - Instruction data: 1 byte — 0 check-in (15 pts), 1 GM (25), 2 GN (25)
 * - Accounts: [user signer+writable, streak PDA writable, system program]
 * - State account, 64 bytes: owner pubkey (32) | last_day u64 LE
 *   (UTC day = unix_ts / 86400) | streak_days u32 LE | total_points u64 LE
 *   | today_mask u8 (bit0 check-in, bit1 GM, bit2 GN) | bump u8 | padding
 * - The account may not exist yet; the first mission creates it on-chain.
 * - A duplicate mission on the same UTC day errors on-chain, so callers
 *   only ever send missions that aren't done yet.
 */

const STREAK_SEED = new TextEncoder().encode("streak");
const STATE_ACCOUNT_BYTES = 64;

function programId(): PublicKey {
  return new PublicKey(SOLANA_STREAK_PROGRAM_ID);
}

export function deriveStreakPda(user: PublicKey): PublicKey {
  const [pda] = PublicKey.findProgramAddressSync(
    [STREAK_SEED, user.toBytes()],
    programId()
  );
  return pda;
}

/** Current UTC day bucket, matching the program's unix_ts / 86400. */
function currentUtcDay(): number {
  return Math.floor(Date.now() / 1000 / 86_400);
}

const EMPTY_SNAPSHOT: SolanaStreakSnapshot = {
  accountExists: false,
  streakDays: 0,
  totalPoints: 0,
  todayMask: 0,
};

/**
 * Runs an RPC read against the wallet-adapter connection first, then each
 * fallback endpoint, two rounds total. Public devnet endpoints rate-limit
 * per IP and are intermittently unreachable from some networks; a single
 * failed request must not surface as a broken card.
 */
async function withRpcFailover<T>(
  primary: Connection,
  read: (connection: Connection) => Promise<T>
): Promise<T> {
  const connections = [
    primary,
    ...SOLANA_DEVNET_RPC_ENDPOINTS.slice(1).map(
      (endpoint) => new Connection(endpoint, "confirmed")
    ),
  ];
  let lastError: unknown;
  for (let round = 0; round < 2; round++) {
    for (const connection of connections) {
      try {
        return await read(connection);
      } catch (error) {
        lastError = error;
      }
    }
    if (round === 0) {
      await new Promise((resolve) => setTimeout(resolve, 600));
    }
  }
  throw lastError;
}

export async function fetchStreakSnapshot(
  connection: Connection,
  user: PublicKey
): Promise<SolanaStreakSnapshot> {
  const account = await withRpcFailover(connection, (rpc) =>
    rpc.getAccountInfo(deriveStreakPda(user), { commitment: "confirmed" })
  );
  if (!account || account.data.length < STATE_ACCOUNT_BYTES) {
    return EMPTY_SNAPSHOT;
  }

  const data = account.data;
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  const lastDay = Number(view.getBigUint64(32, true));
  const streakDays = view.getUint32(40, true);
  const totalPoints = Number(view.getBigUint64(44, true));
  const storedMask = view.getUint8(52);

  const today = currentUtcDay();
  return {
    accountExists: true,
    // A streak whose last mission day is older than yesterday (UTC) is
    // already broken, whatever the stored counter still says; the next
    // mission restarts it on-chain.
    streakDays: lastDay >= today - 1 ? streakDays : 0,
    totalPoints,
    // Yesterday's mask must not mark today's missions done.
    todayMask: lastDay === today ? storedMask & 0b111 : 0,
  };
}

export interface MissionTransaction {
  transaction: Transaction;
  blockhash: string;
  lastValidBlockHeight: number;
}

/**
 * Builds ONE transaction carrying an instruction per mission index, so
 * "Run all" is a single wallet approval. The caller sends it through the
 * wallet adapter and confirms with the returned blockhash window.
 */
export async function buildMissionTransaction(
  connection: Connection,
  user: PublicKey,
  missionIndexes: number[]
): Promise<MissionTransaction> {
  const streakPda = deriveStreakPda(user);
  const instructions = missionIndexes.map(
    (index) =>
      new TransactionInstruction({
        programId: programId(),
        keys: [
          { pubkey: user, isSigner: true, isWritable: true },
          { pubkey: streakPda, isSigner: false, isWritable: true },
          { pubkey: SystemProgram.programId, isSigner: false, isWritable: false },
        ],
        data: Buffer.from([index]),
      })
  );

  const { blockhash, lastValidBlockHeight } = await withRpcFailover(
    connection,
    (rpc) => rpc.getLatestBlockhash("confirmed")
  );
  const transaction = new Transaction({
    feePayer: user,
    blockhash,
    lastValidBlockHeight,
  }).add(...instructions);

  return { transaction, blockhash, lastValidBlockHeight };
}

/**
 * Turns a send/confirm failure into a message worth showing. Wallet
 * rejections and on-chain failures (e.g. a duplicate mission) must never
 * read as success, and raw adapter errors are too cryptic to display.
 */
export function describeMissionError(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error);
  const lower = message.toLowerCase();

  if (
    lower.includes("rejected") ||
    lower.includes("declined") ||
    lower.includes("cancelled") ||
    lower.includes("canceled")
  ) {
    return "Wallet rejected the transaction. Nothing was sent.";
  }
  if (lower.includes("insufficient")) {
    return "Not enough devnet SOL to cover the fee and account rent. Airdrop some devnet SOL and try again.";
  }
  if (
    lower.includes("custom program error") ||
    lower.includes("already") ||
    lower.includes("duplicate")
  ) {
    return "The program rejected it — that mission may already be done today. Refreshing your streak.";
  }
  if (lower.includes("blockhash") || lower.includes("expired")) {
    return "The transaction expired before it landed. Try again.";
  }
  return "Transaction failed on devnet. Nothing was recorded — try again.";
}
