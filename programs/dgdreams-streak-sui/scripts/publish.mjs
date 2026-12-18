#!/usr/bin/env node
/**
 * Publish dgdreams::streak to Sui MAINNET via @mysten/sui gRPC-web.
 *
 * Why not `sui client publish`: native gRPC from this VM dies through the
 * proxy (tonic InvalidContentType). gRPC-web over HTTPS works.
 *
 * Usage:
 *   node programs/dgdreams-streak-sui/scripts/publish.mjs            # dry run
 *   CONFIRM=mainnet-publish node programs/dgdreams-streak-sui/scripts/publish.mjs --execute
 *
 * Reads the deployer key from ~/.sui/sui_config/sui.keystore in-process.
 * Key material is never printed.
 */
import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { SuiGrpcClient } from "@mysten/sui/grpc";
import { Transaction } from "@mysten/sui/transactions";
import { Ed25519Keypair } from "@mysten/sui/keypairs/ed25519";

const DEPLOYER = "0x607f554838c23c338ac3e596d34e3a498d520aef11301c17e99b76da2096c90c";
const GAS_BUDGET = 1_200_000_000n; // 1.2 SUI ceiling; simulated actual 1.04356
const execute = process.argv.includes("--execute");

const here = dirname(fileURLToPath(import.meta.url));
const moduleBytes = readFileSync(
  join(here, "..", "build", "dgdreams", "bytecode_modules", "streak.mv"),
);

// Load deployer keypair from the sui CLI keystore (flag byte + 32B secret).
const keystore = JSON.parse(
  readFileSync(join(homedir(), ".sui", "sui_config", "sui.keystore"), "utf8"),
);
let keypair = null;
for (const entry of keystore) {
  const raw = Buffer.from(entry, "base64");
  if (raw[0] !== 0x00) continue; // ed25519 only
  const kp = Ed25519Keypair.fromSecretKey(raw.subarray(1));
  if (kp.toSuiAddress() === DEPLOYER) keypair = kp;
}
if (!keypair) throw new Error("deployer key not found in keystore");

const client = new SuiGrpcClient({
  network: "mainnet",
  baseUrl: "https://fullnode.mainnet.sui.io:443",
});

const balance = await client.getBalance({ owner: DEPLOYER });
console.log(`deployer: ${DEPLOYER}`);
console.log(`balance:  ${JSON.stringify(balance)}`);

const tx = new Transaction();
tx.setSender(DEPLOYER);
tx.setGasBudget(GAS_BUDGET);
const [upgradeCap] = tx.publish({
  modules: [[...moduleBytes]],
  dependencies: ["0x1", "0x2"],
});
tx.transferObjects([upgradeCap], DEPLOYER);

if (!execute) {
  console.log("dry run: simulating publish tx (expected to fail on gas until funded)…");
  try {
    const sim = await client.simulateTransaction({
      transaction: tx,
      include: { effects: true },
    });
    console.log("simulation:", JSON.stringify(sim, null, 2).slice(0, 2000));
  } catch (e) {
    console.log("simulation error:", e.message ?? String(e));
  }
  console.log("dry run done — nothing sent.");
  process.exit(0);
}

if (process.env.CONFIRM !== "mainnet-publish") {
  console.error("refusing: set CONFIRM=mainnet-publish to execute");
  process.exit(1);
}

const result = await client.signAndExecuteTransaction({
  signer: keypair,
  transaction: tx,
  include: { effects: true, objectTypes: true },
});
console.log(JSON.stringify(result, null, 2));
