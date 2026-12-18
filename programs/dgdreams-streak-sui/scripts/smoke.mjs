#!/usr/bin/env node
/** Mainnet smoke test: create + check_in, gm+gn one PTB, duplicate must abort. */
import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { SuiGrpcClient } from "@mysten/sui/grpc";
import { Transaction } from "@mysten/sui/transactions";
import { Ed25519Keypair } from "@mysten/sui/keypairs/ed25519";

const DEPLOYER = "0x607f554838c23c338ac3e596d34e3a498d520aef11301c17e99b76da2096c90c";
const PACKAGE = "0x0c92c446786a4fc701b4ceba594a6138b0886cf21737e804f861252158be5670";
const CLOCK = "0x6";

const keystore = JSON.parse(
  readFileSync(join(homedir(), ".sui", "sui_config", "sui.keystore"), "utf8"),
);
let keypair = null;
for (const entry of keystore) {
  const raw = Buffer.from(entry, "base64");
  if (raw[0] !== 0x00) continue;
  const kp = Ed25519Keypair.fromSecretKey(raw.subarray(1));
  if (kp.toSuiAddress() === DEPLOYER) keypair = kp;
}
if (!keypair) throw new Error("deployer key not found");

const client = new SuiGrpcClient({
  network: "mainnet",
  baseUrl: "https://fullnode.mainnet.sui.io:443",
});

async function exec(tx, label) {
  tx.setSender(DEPLOYER);
  const r = await client.signAndExecuteTransaction({
    signer: keypair,
    transaction: tx,
    include: { effects: true, objectTypes: true },
  });
  const t = r.Transaction ?? r.FailedTransaction;
  console.log(label, "digest:", t?.digest, "status:", JSON.stringify(t?.effects?.status));
  return r;
}

// 1) create (or reuse existing Streak object)
let streakId = null;
const owned = await client.listOwnedObjects({
  owner: DEPLOYER,
  type: `${PACKAGE}::streak::Streak`,
});
streakId = owned.objects?.[0]?.objectId ?? null;
if (!streakId) {
  let tx = new Transaction();
  tx.moveCall({ target: `${PACKAGE}::streak::create`, arguments: [tx.object(CLOCK)] });
  const created = await exec(tx, "create:");
  const ct = created.Transaction ?? created.FailedTransaction;
  streakId = Object.entries(ct?.objectTypes ?? {}).find(([, v]) =>
    String(v).endsWith("::streak::Streak"),
  )?.[0];
}
console.log("streak object:", streakId);
if (!streakId) throw new Error("no Streak object created");
// wait until readable (indexing lag)
for (let i = 0; i < 20; i++) {
  try {
    const o = await client.getObject({ objectId: streakId });
    if (o.object) break;
  } catch {}
  await new Promise((r) => setTimeout(r, 1500));
}

// 2) check_in + gm + gn in one PTB (Run all 3)
let tx = new Transaction();
for (const fn of ["check_in", "gm", "gn"]) {
  tx.moveCall({
    target: `${PACKAGE}::streak::${fn}`,
    arguments: [tx.object(streakId), tx.object(CLOCK)],
  });
}
await exec(tx, "run-all-3:");

// 3) read back
const obj = await client.getObject({ objectId: streakId, include: { content: true } });
const bytes = obj.object?.content;
if (bytes) {
  const b = Buffer.from(bytes);
  console.log(
    `state: last_day=${b.readBigUInt64LE(64)} streak=${b.readBigUInt64LE(72)} points=${b.readBigUInt64LE(80)} mask=0b${b[88].toString(2)}`,
  );
}

// 4) duplicate check_in must abort
tx = new Transaction();
tx.moveCall({
  target: `${PACKAGE}::streak::check_in`,
  arguments: [tx.object(streakId), tx.object(CLOCK)],
});
try {
  const sim = await client.simulateTransaction({ transaction: tx, include: { effects: true } });
  console.log("duplicate simulation:", JSON.stringify(sim).slice(0, 400));
} catch (e) {
  console.log("duplicate rejected:", String(e.message ?? e).slice(0, 300));
}

const bal = await client.getBalance({ owner: DEPLOYER });
console.log("deployer balance after:", JSON.stringify(bal.balance?.balance));
