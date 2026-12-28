/** Local TVM tests for the TON streak contract. Run: node programs/dgdreams-streak-ton/test.mjs */
import assert from "node:assert/strict";
import { toNano } from "@ton/core";
import { Blockchain, internal } from "@ton/sandbox";
import { loadCode, initData, missionBody, streakAddress } from "./streak.mjs";

const day0 = 1_760_000_000; // arbitrary UTC timestamp
const DAY = 86400;
const blockchain = await Blockchain.create();
blockchain.now = day0;

const alice = await blockchain.treasury("alice");
const bob = await blockchain.treasury("bob");
const code = loadCode();
const addr = streakAddress(alice.address, code);
const init = { code, data: initData(alice.address) };

async function get(name) {
  const { stackReader } = await blockchain.runGetMethod(addr, name);
  return stackReader.readNumber();
}

const VALUE_DEPLOY = toNano("0.002");
const VALUE_MISSION = toNano("0.0005");
const send = (sender, mission, withInit = false) =>
  blockchain.sendMessage(
    internal({
      from: sender.address,
      to: addr,
      value: withInit ? VALUE_DEPLOY : VALUE_MISSION,
      body: missionBody(mission),
      ...(withInit ? { stateInit: init } : {}),
    })
  );

// 1) first mission deploys via stateInit + Check-in
let r = await send(alice, 0, true);
assert.equal(r.transactions.length, 1, "stateInit deploy + mission in one transaction");
assert.equal(await get("streakDays"), 1);
assert.equal(await get("totalPoints"), 15);
assert.equal(await get("todayMask"), 1);
assert.equal(await get("lastDay"), Math.floor(day0 / DAY));
console.log("v deploy + check-in");

// 2) GM and GN on the same day
await send(alice, 1);
await send(alice, 2);
assert.equal(await get("todayMask"), 7);
assert.equal(await get("totalPoints"), 65);
assert.equal(await get("streakDays"), 1);
console.log("v gm + gn same day");

// 3) duplicate mission rejected (403)
r = await send(alice, 1);
const exitCodes = r.transactions.map((t) => Number(t.description?.computePhase?.exitCode ?? 0));
assert.ok(exitCodes.includes(403), `expected 403, got ${exitCodes}`);
assert.equal(await get("totalPoints"), 65);
console.log("v duplicate rejected (403)");

// 4) non-owner rejected (401)
r = await send(bob, 0);
const bobCodes = r.transactions.map((t) => Number(t.description?.computePhase?.exitCode ?? 0));
assert.ok(bobCodes.includes(401), `expected 401, got ${bobCodes}`);
console.log("v non-owner rejected (401)");

// 5) next UTC day: check-in extends streak, resets mask
blockchain.now = day0 + DAY;
await send(alice, 0);
assert.equal(await get("streakDays"), 2);
assert.equal(await get("todayMask"), 1);
assert.equal(await get("totalPoints"), 80);
console.log("v next day streak = 2");

// 6) missed days: streak resets to 1
blockchain.now = day0 + 5 * DAY;
await send(alice, 0);
assert.equal(await get("streakDays"), 1);
assert.equal(await get("todayMask"), 1);
assert.equal(await get("totalPoints"), 95);
console.log("v streak reset after gap");

console.log("\nAll TON streak contract tests passed");
