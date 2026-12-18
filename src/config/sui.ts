/**
 * Sui mainnet configuration.
 *
 * Deliberately dependency-free (no @mysten imports): this module is only
 * ever imported by the lazy Non-EVM chunk, but keeping it plain data means
 * nothing here can drag the Sui stack into the Today-tab bundle.
 */

/**
 * Published `dgdreams::streak` Move package on Sui mainnet
 * (2026-12-18, publish cost 1.04356 SUI).
 */
export const SUI_PACKAGE_ID: string =
  "0x0c92c446786a4fc701b4ceba594a6138b0886cf21737e804f861252158be5670";

export const SUI_PACKAGE_CONFIGURED =
  SUI_PACKAGE_ID !==
  "0x0000000000000000000000000000000000000000000000000000000000000000";

/** Object type of the per-user streak object. */
export const SUI_STREAK_TYPE = `${SUI_PACKAGE_ID}::streak::Streak`;

export const SUI_NETWORK = "mainnet" as const;

/** Sui Clock shared object, passed to every entry function. */
export const SUI_CLOCK_OBJECT_ID = "0x6";

/**
 * Keyless mainnet gRPC-web endpoints, tried in order with failover.
 * (JSON-RPC is gone: Sui Foundation fullnodes disabled it in July 2026
 * and @mysten/sui 3.x removed the transport — gRPC-web is the browser
 * path now.)
 *
 * Verified 2026-12-18 with curl (Origin header set, gRPC-web
 * GetServiceInfo probes):
 * - fullnode.mainnet.sui.io:443 — canonical public fullnode, CORS `*`,
 *   answered mainnet chain info.
 * - rpc-mainnet.suiscan.xyz — CORS `*`, answered mainnet chain info.
 *
 * Rejected after probing: sui-grpc.publicnode.com:443 (native gRPC
 * only, 415 on gRPC-web), sui.api.onfinality.io (426), archive.mainnet
 * .sui.io (404, archival only), sui-mainnet.public.blastapi.io (403).
 *
 * Public endpoints are rate-limited and carry no uptime guarantee;
 * failover plus the card's read retries are the mitigation.
 */
export const SUI_MAINNET_GRPC_ENDPOINTS = [
  "https://fullnode.mainnet.sui.io:443",
  "https://rpc-mainnet.suiscan.xyz",
] as const;

/** Per-request RPC timeout. A hanging endpoint must fail over, not stall. */
export const SUI_RPC_TIMEOUT_MS = 8_000;

/** Mainnet explorer transaction page. */
export function suiTxUrl(digest: string): string {
  return `https://suiscan.xyz/mainnet/tx/${digest}`;
}
