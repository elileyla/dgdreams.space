import type { NetworkConfig } from "@/config/chains";

/**
 * Solana is deliberately devnet-only and deliberately outside
 * ALL_NETWORKS / allChains. Those lists drive the public network count and
 * wagmi's EVM chain config; Solana joins them only when its missions are
 * live on mainnet. Until then this entry is display + wallet config only.
 */

/**
 * The on-chain streak program, deployed on devnet 2026-12-18
 * (programs/dgdreams-streak, native Rust). The same program keypair is
 * kept for the future mainnet deploy, so this ID carries over.
 */
export const SOLANA_STREAK_PROGRAM_ID: string =
  "3ciGncaLxgT6ZUNSn8jgoKKfnC16fqy9oeeoV2P5zywi";

export const SOLANA_PROGRAM_DEPLOYED =
  SOLANA_STREAK_PROGRAM_ID !== "11111111111111111111111111111111";

/**
 * Public devnet RPC endpoints, tried in order. The official endpoint is
 * rate-limited per IP and intermittently unreachable from some networks,
 * so reads and blockhash fetches fail over to the next endpoint instead
 * of surfacing an error on the first failure.
 */
export const SOLANA_DEVNET_RPC_ENDPOINTS = [
  "https://api.devnet.solana.com",
  "https://devnet.rpcpool.com",
];

/** Solana Explorer link for a devnet transaction. */
export function solanaExplorerTxUrl(signature: string): string {
  return `https://explorer.solana.com/tx/${signature}?cluster=devnet`;
}
export const solanaDevnetNetwork: NetworkConfig & {
  ecosystem: "solana";
  cluster: "devnet";
} = {
  // Internal sentinel only — Solana has no EVM chain id and this value must
  // never be handed to wagmi. Negative keeps it out of the EVM id space.
  id: -1,
  ecosystem: "solana",
  cluster: "devnet",
  name: "Solana",
  shortName: "SOL",
  nativeCurrency: { decimals: 9, name: "Solana", symbol: "SOL" },
  rpcUrls: {
    default: { http: ["https://api.devnet.solana.com"] },
    public: { http: ["https://api.devnet.solana.com"] },
  },
  blockExplorers: {
    default: { name: "Solana Explorer", url: "https://explorer.solana.com" },
  },
  logo: "/logos/solana.svg",
  color: "#9945FF",
  isTestnet: true,
  status: "coming-soon",
};
