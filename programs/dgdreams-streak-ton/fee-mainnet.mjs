import { toNano } from "@ton/core";
import { Blockchain, fetchConfig, internal, printTransactionFees } from "@ton/sandbox";
import { loadCode, initData, missionBody, streakAddress } from "./streak.mjs";

const config = await fetchConfig("mainnet");
const bc = await Blockchain.create({ config });
bc.now = 1760000000;
const alice = await bc.treasury("alice");
const code = loadCode();
const addr = streakAddress(alice.address, code);
const init = { code, data: initData(alice.address) };

console.log("=== deploy (0.002 GRAM) ===");
let r = await bc.sendMessage(internal({ from: alice.address, to: addr, value: toNano("0.002"), body: missionBody(0), stateInit: init }));
printTransactionFees(r.transactions);
console.log("=== mission (0.0005 GRAM) ===");
r = await bc.sendMessage(internal({ from: alice.address, to: addr, value: toNano("0.0005"), body: missionBody(1) }));
printTransactionFees(r.transactions);
