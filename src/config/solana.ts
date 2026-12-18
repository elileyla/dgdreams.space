/**
 * Solana mainnet configuration.
 *
 * Deliberately dependency-free (no @solana imports): this module is only
 * ever imported by the lazy Non-EVM chunk, but keeping it plain data means
 * nothing here can drag the Solana stack into the Today-tab bundle.
 */

/** DGDreams streak program, live on mainnet (7,152-byte hand-rolled build). */
export const SOLANA_PROGRAM_ID =
  "3ciGncaLxgT6ZUNSn8jgoKKfnC16fqy9oeeoV2P5zywi";

/**
 * Keyless mainnet RPC endpoints, tried in order with failover.
 *
 * Verified 2026-12-18 with curl (Origin header set, getSlot/getAccountInfo/
 * sendTransaction probes):
 * - api.mainnet-beta.solana.com — canonical public endpoint, CORS `*`.
 *   It 403s some datacenter IPs (including our build box), which is
 *   exactly why it is not the only entry.
 * - solana-rpc.publicnode.com — answered getSlot 200 with CORS `*` and
 *   accepts sendTransaction; rate-limits (429) under shared-IP load.
 * - solana.api.onfinality.io/public — CORS echoes the origin; strict
 *   1 rps public limit (429s fast, so failover stays cheap).
 *
 * Rejected after probing: solana.drpc.org and rpc.ankr.com (key/paid
 * required), Alchemy demo (429), BlockPI public (key required).
 */
export const SOLANA_MAINNET_RPC_ENDPOINTS = [
  "https://api.mainnet-beta.solana.com",
  "https://solana-rpc.publicnode.com",
  "https://solana.api.onfinality.io/public",
] as const;

/** Per-request RPC timeout. A hanging endpoint must fail over, not stall. */
export const SOLANA_RPC_TIMEOUT_MS = 8_000;

/** Mainnet explorer (no cluster param = mainnet-beta). */
export function solanaTxUrl(signature: string): string {
  return `https://explorer.solana.com/tx/${signature}`;
}
