/**
 * Devnet smoke test for the DGDreams streak program.
 *
 * Sends check-in, then GM+GN in one transaction, then a duplicate check-in
 * (expected to fail), reading back the per-user PDA state after each step.
 * Asserts streak_days=1, today_mask=0b111, total_points=65,
 * last_day = current UTC day number.
 *
 * Usage (from repo root):
 *   npx tsx programs/dgdreams-streak/scripts/smoke-test.ts
 *
 * Env:
 *   PROGRAM_ID   deployed program id (required)
 *   KEYS_DIR     dir holding user.json keypair (default ~/workspace/solana-keys)
 *   RPC_URL      default https://api.devnet.solana.com (devnet only)
 *
 * Keypairs live outside the repo; this script never prints secret keys.
 */
import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import {
  Connection,
  Keypair,
  LAMPORTS_PER_SOL,
  PublicKey,
  SystemProgram,
  Transaction,
  TransactionInstruction,
  sendAndConfirmTransaction,
} from "@solana/web3.js";

const PROGRAM_ID = new PublicKey(
  process.env.PROGRAM_ID ?? "3ciGncaLxgT6ZUNSn8jgoKKfnC16fqy9oeeoV2P5zywi",
);
const KEYS_DIR = process.env.KEYS_DIR ?? join(homedir(), "workspace/solana-keys");
const RPC_URL = process.env.RPC_URL ?? "https://api.devnet.solana.com";

const MISSIONS = [
  { disc: 0, name: "check-in", points: 15 },
  { disc: 1, name: "GM", points: 25 },
  { disc: 2, name: "GN", points: 25 },
] as const;

interface StreakState {
  owner: string;
  lastDay: bigint;
  streakDays: number;
  totalPoints: bigint;
  todayMask: number;
  bump: number;
}

function decodeState(data: Buffer): StreakState {
  if (data.length !== 64) throw new Error(`state account is ${data.length} bytes, expected 64`);
  return {
    owner: new PublicKey(data.subarray(0, 32)).toBase58(),
    lastDay: data.readBigUInt64LE(32),
    streakDays: data.readUInt32LE(40),
    totalPoints: data.readBigUInt64LE(44),
    todayMask: data[52],
    bump: data[53],
  };
}

function loadKeypair(path: string): Keypair {
  const secret = Uint8Array.from(JSON.parse(readFileSync(path, "utf8")) as number[]);
  return Keypair.fromSecretKey(secret);
}

async function main() {
  const connection = new Connection(RPC_URL, "confirmed");
  const user = loadKeypair(join(KEYS_DIR, "user.json"));
  console.log(`program: ${PROGRAM_ID.toBase58()}`);
  console.log(`user:    ${user.publicKey.toBase58()}`);

  const [pda, bump] = PublicKey.findProgramAddressSync(
    [Buffer.from("streak"), user.publicKey.toBuffer()],
    PROGRAM_ID,
  );
  console.log(`pda:     ${pda.toBase58()} (bump ${bump})`);

  // Fund the throwaway user if needed (devnet faucet).
  let balance = await connection.getBalance(user.publicKey);
  if (balance < 0.05 * LAMPORTS_PER_SOL) {
    console.log("airdropping 0.1 SOL to user…");
    const sig = await connection.requestAirdrop(user.publicKey, 0.1 * LAMPORTS_PER_SOL);
    await connection.confirmTransaction(sig, "confirmed");
    balance = await connection.getBalance(user.publicKey);
  }
  console.log(`user balance: ${balance / LAMPORTS_PER_SOL} SOL`);

  const missionIx = (disc: number) =>
    new TransactionInstruction({
      programId: PROGRAM_ID,
      keys: [
        { pubkey: user.publicKey, isSigner: true, isWritable: true },
        { pubkey: pda, isSigner: false, isWritable: true },
        { pubkey: SystemProgram.programId, isSigner: false, isWritable: false },
      ],
      data: Buffer.from([disc]),
    });

  const readState = async (label: string): Promise<StreakState> => {
    const info = await connection.getAccountInfo(pda, "confirmed");
    if (!info) throw new Error(`PDA account missing after ${label}`);
    const state = decodeState(info.data);
    console.log(
      `state after ${label}: streak=${state.streakDays} mask=0b${state.todayMask
        .toString(2)
        .padStart(3, "0")} points=${state.totalPoints} last_day=${state.lastDay} bump=${state.bump}`,
    );
    return state;
  };

  // 1) check-in (creates the PDA)
  let sig = await sendAndConfirmTransaction(
    connection,
    new Transaction().add(missionIx(0)),
    [user],
  );
  console.log(`check-in tx: ${sig}`);
  await readState("check-in");

  // 2) GM + GN in one transaction
  sig = await sendAndConfirmTransaction(
    connection,
    new Transaction().add(missionIx(1), missionIx(2)),
    [user],
  );
  console.log(`GM+GN tx:    ${sig}`);
  await readState("GM+GN");

  // 3) duplicate check-in must fail (custom error 0)
  try {
    sig = await sendAndConfirmTransaction(
      connection,
      new Transaction().add(missionIx(0)),
      [user],
    );
    throw new Error(`duplicate check-in unexpectedly succeeded: ${sig}`);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.includes("unexpectedly succeeded")) throw err;
    console.log(`duplicate check-in correctly rejected: ${msg.split("\n")[0]}`);
  }

  // Final assertions
  const state = await readState("duplicate attempt");
  const today = BigInt(Math.floor(Date.now() / 1000 / 86400));
  const checks: Array<[string, boolean]> = [
    ["owner == user", state.owner === user.publicKey.toBase58()],
    ["streak_days == 1", state.streakDays === 1],
    ["today_mask == 0b111", state.todayMask === 0b111],
    ["total_points == 65", state.totalPoints === 65n],
    [`last_day == ${today}`, state.lastDay === today],
    ["bump matches derivation", state.bump === bump],
  ];
  let ok = true;
  for (const [label, pass] of checks) {
    console.log(`${pass ? "PASS" : "FAIL"}  ${label}`);
    ok &&= pass;
  }
  if (!ok) process.exit(1);
  console.log("smoke test OK");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
