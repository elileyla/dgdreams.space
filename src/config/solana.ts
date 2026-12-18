import type { NetworkConfig } from "@/config/chains";

/**
 * Solana slice 1 is deliberately devnet-only and deliberately outside
 * ALL_NETWORKS / allChains. Those lists drive the public network count and
 * wagmi's EVM chain config; Solana joins them only when its missions are
 * live on mainnet. Until then this entry is display + wallet config only.
 */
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
