/** Shared TON streak contract helpers (code cell, init data, body, address). */
import { readFileSync } from "node:fs";
import { Address, beginCell, Cell, contractAddress } from "@ton/core";

export const MISSION_OPCODE = 0x44474d53;
export const MISSION_BIT = { checkIn: 0, gm: 1, gn: 2 };

export function loadCode() {
  const artifact = JSON.parse(
    readFileSync(new URL("./build/streak.json", import.meta.url), "utf8")
  );
  return Cell.fromBoc(Buffer.from(artifact.codeBoc64, "base64"))[0];
}

/** Matches Tolk's Storage: address, int64 lastDay, int64 streakDays, int64 totalPoints, uint8 todayMask. */
export function initData(owner) {
  return beginCell()
    .storeAddress(owner)
    .storeInt(0, 64)
    .storeInt(0, 64)
    .storeInt(0, 64)
    .storeUint(0, 8)
    .endCell();
}

export function missionBody(mission) {
  return beginCell().storeUint(MISSION_OPCODE, 32).storeUint(mission, 8).endCell();
}

export function streakAddress(owner, code) {
  return contractAddress(0, { code, data: initData(owner) });
}
