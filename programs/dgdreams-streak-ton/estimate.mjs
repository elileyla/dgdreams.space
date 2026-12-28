import { Address, beginCell, contractAddress, storeStateInit } from "@ton/core";
import { loadCode, initData, missionBody } from "./streak.mjs";

const owner = Address.parse("UQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAJKZ");
const code = loadCode();
const data = initData(owner);
const addr = contractAddress(0, { code, data });
const initCell = beginCell().store(storeStateInit({ code, data })).endCell();

const estimate = async (label, init) => {
  const body = { address: addr.toRawString(), body: missionBody(0).toBoc().toString("base64") };
  if (init) body.stateInit = initCell.toBoc().toString("base64");
  const r = await fetch("https://toncenter.com/api/v2/estimateFee", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  const j = await r.json();
  const f = Array.isArray(j.result) ? j.result[0] : j.result;
  console.log(label, JSON.stringify({ source_fees: f?.source_fees, destination_fees: f?.destination_fees, in_fwd_fee: f?.in_fwd_fee, error: j.error }));
};
await estimate("deploy+mission", true);
await estimate("mission only", false);
console.log("address:", addr.toRawString(), "boc bytes:", code.toBoc().length);
