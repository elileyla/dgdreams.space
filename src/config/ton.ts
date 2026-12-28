/**
 * TON / GRAM mainnet configuration.
 *
 * Deliberately dependency-free (no @ton/* imports): like solana.ts and sui.ts,
 * this module is plain data so nothing here drags the TON stack into the
 * Today-tab bundle. Compiled from programs/dgdreams-streak-ton/contracts/streak.tolk
 * (Tolk 1.5.0) with `npx @ton/tolk-js --output-json build/streak.json`.
 *
 * Each user's streak lives in its own contract deployed with `stateInit` in
 * the first mission transaction — there is no central contract to deploy.
 */

export const TON_MANIFEST_URL = "https://dgdreams.space/tonconnect-manifest.json";

/** TON Center API v2 (keyless 1 rps) with tonapi.io as a second reader. */
export const TON_MAINNET_RPC_ENDPOINTS = [
  "https://toncenter.com/api/v2",
] as const;

export const TON_TONAPI_BASE = "https://tonapi.io/v2";
export const TON_RPC_TIMEOUT_MS = 8_000;

/** Message opcode 0x44474d53 ("DGM S") + uint8 mission id (0=checkIn, 1=gm, 2=gn). */
export const TON_MISSION_OPCODE = 0x44474d53;

/** Compiled Tolk code cell (base64 BoC) — identical for every user's contract. */
export const TON_CODE_BOC_BASE64 =
  "te6ccgECDgEAAQcAART/APSkE/S88sgLAQIBYgIDAPjQ+JHyQCDXLCIiOmqcjmQx7UTQ+kjSP9I/0j/XCwf4kiXHBfLhkQXXCwcgwQPy4ZL4I4IBUYCpBCSkIbmVMzM0cCCaUgW8knA23lUgBeIjrlyw8tGTsQOTBKYZlgSmDwSkBOIDyPpSyj8Tyj/KP8sHye1U4DCEDwHHAPL0AgEgBAUCASAGBwIBIAgJACO68V7UTQ+kgx0j/SP9I/1wsHgAHbh0rtRND6SDHTfzHXCj+AIBIAoLAB24VW7UTQ+kgx078x1wsHgCAWoMDQAdtv69qJofSQY6Z+Y64UfwABCoGu1E0PpIMAAWqtHtRND6SDHXCj8=";

/**
 * Near-minimum safe attached values on TON mainnet (measured against live
 * mainnet config: ~0.000153 GRAM compute + ~0.00007 GRAM forward fee per tx).
 * First mission: 0.002 GRAM (~0.15¢) — deploys the contract + storage buffer.
 * Later missions: 0.0005 GRAM (~0.04¢) — >2x the actual per-tx cost.
 */
export const TON_DEPLOY_VALUE_NANO = "2000000";
export const TON_MISSION_VALUE_NANO = "500000";

export const TON_NETWORK = "-239" as const; // mainnet for TonConnect

export function tonTxUrl(hash: string): string {
  return `https://tonviewer.com/transaction/${hash}`;
}
