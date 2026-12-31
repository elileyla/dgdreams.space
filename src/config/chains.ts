import { mainnet } from "viem/chains";
import { defineChain, type Chain } from "viem";

/** opBNB — custom so the flaky official node is not the only endpoint. */
export const opBnbChain = /*#__PURE__*/ defineChain({
  id: 204,
  name: "opBNB",
  nativeCurrency: { decimals: 18, name: "BNB", symbol: "BNB" },
  rpcUrls: {
    default: {
      // measured: publicnode ~177ms warm, drpc ~189ms, official node flaky
      http: [
        "https://opbnb-rpc.publicnode.com",
        "https://opbnb.drpc.org",
        "https://opbnb-mainnet-rpc.bnbchain.org",
      ],
    },
    public: {
      http: [
        "https://opbnb-rpc.publicnode.com",
        "https://opbnb.drpc.org",
        "https://opbnb-mainnet-rpc.bnbchain.org",
      ],
    },
  },
  blockExplorers: {
    default: { name: "opBNB (BscScan)", url: "https://opbnb.bscscan.com" },
  },
});

/** BNB Chain (BSC) — custom definition so the official public RPC comes first */
export const bnbChain = /*#__PURE__*/ defineChain({
  id: 56,
  name: "BNB Chain",
  nativeCurrency: { decimals: 18, name: "BNB", symbol: "BNB" },
  rpcUrls: {
    default: {
      // bsc-dataseed times out from many regions (regional block) — publicnode
      // is the reliable entry point; wallets use the FIRST url.
      http: ["https://bsc.publicnode.com", "https://bsc-dataseed.binance.org", "https://bsc.drpc.org"],
    },
    public: {
      http: ["https://bsc.publicnode.com", "https://bsc-dataseed.binance.org", "https://bsc.drpc.org"],
    },
  },
  blockExplorers: {
    default: { name: "BscScan", url: "https://bscscan.com" },
  },
});

/**
 * XRP EVM Sidechain — Ripple's standalone Cosmos-SDK L1 with a stock EVM
 * module: full Ethereum-compatible smart contracts with **XRP** as the native
 * gas token (18 decimals on the EVM side). Live-verified: eth_chainId returns
 * 0x15f900 (1440000). Explorer is self-hosted Blockscout exposing the legacy
 * Etherscan-compatible API at /api. Bridge: SquidRouter/Axelar · governance,
 * Safe and wallet apps live under *.xrplevm.org.
 */
export const xrpEvmChain = /*#__PURE__*/ defineChain({
  id: 1440000,
  name: "XRP EVM",
  nativeCurrency: { decimals: 18, name: "XRP", symbol: "XRP" },
  rpcUrls: {
    default: { http: ["https://rpc.xrplevm.org"] },
    public: { http: ["https://rpc.xrplevm.org"] },
  },
  blockExplorers: {
    default: { name: "XRPL EVM Explorer", url: "https://explorer.xrplevm.org" },
  },
});

export const xlayerMainnetChain = /*#__PURE__*/ defineChain({
  id: 196,
  name: "X Layer",
  // OKX's EVM L2: chain id 196 (0xC4) and OKB with 18 decimals, verified live
  // with eth_chainId on both public RPCs. rpc.xlayer.tech is the endpoint in
  // the official docs, xlayerrpc.okx.com is the documented fallback.
  nativeCurrency: { decimals: 18, name: "OKB", symbol: "OKB" },
  rpcUrls: {
    default: {
      http: ["https://rpc.xlayer.tech", "https://xlayerrpc.okx.com"],
    },
    public: {
      http: ["https://rpc.xlayer.tech", "https://xlayerrpc.okx.com"],
    },
  },
  blockExplorers: {
    default: { name: "OKLink", url: "https://www.oklink.com/xlayer" },
  },
});

export const giwaSepoliaChain = /*#__PURE__*/ defineChain({
  id: 91342,
  name: "GIWA Sepolia",
  nativeCurrency: { decimals: 18, name: "Ethereum", symbol: "ETH" },
  rpcUrls: {
    default: { http: ["https://sepolia-rpc.giwa.io"] },
    public: { http: ["https://sepolia-rpc.giwa.io"] },
  },
  blockExplorers: {
    default: { name: "GIWA Explorer", url: "https://sepolia.giwa.io" },
  },
});

export const liteforgeChain = /*#__PURE__*/ defineChain({
  id: 4441,
  name: "LITVM Liteforge",
  nativeCurrency: { decimals: 18, name: "zkLTC", symbol: "zkLTC" },
  rpcUrls: {
    default: { http: ["https://rpc.testnet.liteforge.zeeve.net"] },
    public: { http: ["https://rpc.testnet.liteforge.zeeve.net"] },
  },
  blockExplorers: {
    default: {
      name: "Liteforge Explorer",
      url: "https://explorer.testnet.liteforge.zeeve.net",
    },
  },
});

export const arcMainnetChain = /*#__PURE__*/ defineChain({
  id: 5042,
  name: "Arc",
  nativeCurrency: { decimals: 18, name: "USDC", symbol: "USDC" },
  rpcUrls: {
    // Order matters: wallets (MetaMask) only use the FIRST url, and
    // rpc.mainnet.arc.io is currently sinkholed to 0.0.0.0 on many networks.
    // drpc.org is fast/reliable, ArcScan's public node works as fallback.
    default: {
      http: ["https://arc.drpc.org", "https://rpc.mainnet.arc.io"],
    },
    public: {
      http: ["https://arc.drpc.org", "https://rpc.mainnet.arc.io"],
    },
  },
  blockExplorers: {
    // explorer.arc.io fails DNS resolution — ArcScan first.
    default: { name: "ArcScan", url: "https://arc-scan.org" },
    circle: { name: "Arc Explorer", url: "https://explorer.arc.io" },
  },
});

export const simpleChain = /*#__PURE__*/ defineChain({
  id: 1913,
  name: "SimpleChain",
  nativeCurrency: { decimals: 18, name: "Simple", symbol: "SIM" },
  rpcUrls: {
    default: {
      // The official "prod-simple-abroad" endpoint answers 403 from many
      // regions; rpc-c.simplechain.com is SRW's listed public endpoint.
      http: ["https://rpc-c.simplechain.com", "https://prod-simple-abroad.qukuaicunzheng.top/rpc/"],
    },
    public: {
      http: ["https://rpc-c.simplechain.com", "https://prod-simple-abroad.qukuaicunzheng.top/rpc/"],
    },
  },
  blockExplorers: {
    default: {
      name: "SimpleChain Explorer",
      url: "https://testnet-explorer.simplechain.com",
    },
  },
});

export const baseChain = /*#__PURE__*/ defineChain({
  id: 8453,
  name: "Base",
  nativeCurrency: { decimals: 18, name: "Ethereum", symbol: "ETH" },
  rpcUrls: {
    default: { http: ["https://mainnet.base.org"] },
    public: { http: ["https://mainnet.base.org"] },
  },
  blockExplorers: {
    default: { name: "BaseScan", url: "https://base.blockscout.com" },
  },
});

export const hyperEvmChain = /*#__PURE__*/ defineChain({
  id: 999,
  name: "HyperEVM",
  nativeCurrency: { decimals: 18, name: "HYPE", symbol: "HYPE" },
  rpcUrls: {
    default: { http: ["https://rpc.hyperliquid.xyz/evm"] },
    public: { http: ["https://rpc.hyperliquid.xyz/evm"] },
  },
  blockExplorers: {
    default: { name: "HyperScan", url: "https://hyperscan.xyz" },
  },
});

export const unichainChain = /*#__PURE__*/ defineChain({
  id: 130,
  name: "Unichain",
  nativeCurrency: { decimals: 18, name: "Ethereum", symbol: "ETH" },
  rpcUrls: {
    default: { http: ["https://mainnet.unichain.org"] },
    public: { http: ["https://mainnet.unichain.org"] },
  },
  blockExplorers: {
    default: { name: "Unichain Explorer", url: "https://unichain.blockscout.com" },
  },
});

export const tempoChain = /*#__PURE__*/ defineChain({
  id: 4217,
  name: "Tempo",
  nativeCurrency: { decimals: 18, name: "TMP", symbol: "TMP" },
  rpcUrls: {
    default: { http: ["https://rpc.tempo.xyz"] },
    public: { http: ["https://rpc.tempo.xyz"] },
  },
  blockExplorers: {
    default: { name: "Tempo Explorer", url: "https://tempo.blockscout.com" },
  },
});

export const robinhoodChain = /*#__PURE__*/ defineChain({
  id: 4663,
  name: "Robinhood Chain",
  nativeCurrency: { decimals: 18, name: "Ethereum", symbol: "ETH" },
  rpcUrls: {
    default: { http: ["https://rpc.mainnet.chain.robinhood.com"] },
    public: { http: ["https://rpc.mainnet.chain.robinhood.com"] },
  },
  blockExplorers: {
    default: {
      name: "Robinhood Explorer",
      url: "https://robinhoodchain.blockscout.com",
    },
  },
});

export const inkChain = /*#__PURE__*/ defineChain({
  id: 57073,
  name: "Ink",
  nativeCurrency: { decimals: 18, name: "Ethereum", symbol: "ETH" },
  rpcUrls: {
    default: { http: ["https://rpc-gel.inkonchain.com"] },
    public: { http: ["https://rpc-gel.inkonchain.com"] },
  },
  blockExplorers: {
    default: { name: "Ink Explorer", url: "https://explorer.inkonchain.com" },
  },
});

/** Arbitrum One — custom so a second endpoint backs up the official node. */
export const arbitrumChain = /*#__PURE__*/ defineChain({
  id: 42161,
  name: "Arbitrum One",
  nativeCurrency: { decimals: 18, name: "Ether", symbol: "ETH" },
  rpcUrls: {
    // arb1.arbitrum.io rate-limits aggressively from shared IPs, so a public
    // node leads and the official one stays as the fallback.
    default: {
      http: ["https://arbitrum-one-rpc.publicnode.com", "https://arb1.arbitrum.io/rpc"],
    },
    public: {
      http: ["https://arbitrum-one-rpc.publicnode.com", "https://arb1.arbitrum.io/rpc"],
    },
  },
  blockExplorers: {
    default: { name: "Arbiscan", url: "https://arbiscan.io" },
  },
});

/** OP Mainnet — same reasoning as Arbitrum. */
export const optimismChain = /*#__PURE__*/ defineChain({
  id: 10,
  name: "OP Mainnet",
  nativeCurrency: { decimals: 18, name: "Ether", symbol: "ETH" },
  rpcUrls: {
    default: {
      http: ["https://optimism-rpc.publicnode.com", "https://mainnet.optimism.io"],
    },
    public: {
      http: ["https://optimism-rpc.publicnode.com", "https://mainnet.optimism.io"],
    },
  },
  blockExplorers: {
    default: { name: "Optimistic Etherscan", url: "https://optimistic.etherscan.io" },
  },
});

/** Soneium — Sony's OP-Stack L2 (Superchain). ETH gas, Blockscout explorer. */
export const soneiumChain = /*#__PURE__*/ defineChain({
  id: 1868,
  name: "Soneium",
  nativeCurrency: { decimals: 18, name: "Ether", symbol: "ETH" },
  rpcUrls: {
    // official node first, public nodes as automatic fallback
    default: {
      http: ["https://rpc.soneium.org", "https://soneium.drpc.org", "https://soneium-rpc.publicnode.com"],
    },
    public: {
      http: ["https://rpc.soneium.org", "https://soneium.drpc.org", "https://soneium-rpc.publicnode.com"],
    },
  },
  blockExplorers: {
    default: { name: "Blockscout", url: "https://soneium.blockscout.com" },
  },
});

export const genlayerBradburyChain = /*#__PURE__*/ defineChain({
  id: 4221,
  name: "GenLayer Bradbury",
  nativeCurrency: { decimals: 18, name: "GEN", symbol: "GEN" },
  rpcUrls: {
    default: { http: ["https://rpc-bradbury.genlayer.com"] },
    public: { http: ["https://rpc-bradbury.genlayer.com"] },
  },
  blockExplorers: {
    default: {
      name: "GenLayer Explorer",
      url: "https://explorer-bradbury.genlayer.com",
    },
  },
});

/**
 * Maroo Testnet — Hashed Open Finance's EVM-compatible sovereign L1 for the
 * Korean Won economy (Cosmos SDK + EVM module, Bech32 `maroo1…` for
 * validator/governance addresses, standard BIP-44 coin type 60).
 *
 * Live-verified after the 2026-12-30 testnet reset: eth_chainId returns
 * 0x3e9005 (4100101); Cosmos chain-id `maroo-testnet-2`. Gas is tOKRW — a native
 * coin, NOT an ERC-20 — and every transaction runs compliance (PCL) checks, so a
 * fixed 21,000 gas limit is mined, fails and is still charged: always let the
 * wallet estimate. At least half of the gas limit is charged (min_gas_multiplier
 * 0.5). Mainnet (chain 410) has not launched; its endpoints are planned to drop
 * the `-testnet` segment (e.g. rpc.maroo.io).
 */
export const marooTestnetChain = /*#__PURE__*/ defineChain({
  id: 4100101,
  name: "Maroo Testnet",
  nativeCurrency: { decimals: 18, name: "Testnet OKRW", symbol: "tOKRW" },
  rpcUrls: {
    default: {
      http: ["https://rpc-testnet.maroo.io"],
      webSocket: ["wss://ws-testnet.maroo.io"],
    },
    public: {
      http: ["https://rpc-testnet.maroo.io"],
      webSocket: ["wss://ws-testnet.maroo.io"],
    },
  },
  blockExplorers: {
    default: { name: "Maroo Explorer", url: "https://explorer-testnet.maroo.io" },
  },
  testnet: true,
});

/**
 * DogeOS Chikyū Testnet — "the app layer for Dogecoin": an EVM-equivalent
 * optimistic rollup settling onto the Dogecoin testnet. Bytecode compatible
 * with Ethereum Prague, so the standard EVM stack (wagmi/forge/hardhat) works
 * unmodified. Live-verified: eth_chainId returns 0x5fdaf3 (6281971). Gas is
 * native **DOGE** — a real coin, not an ERC-20. Faucet:
 * https://faucet.testnet.dogeos.com · Portal: https://portal.testnet.dogeos.com
 */
export const dogeosTestnetChain = /*#__PURE__*/ defineChain({
  id: 6281971,
  name: "DogeOS Chikyū Testnet",
  nativeCurrency: { decimals: 18, name: "Dogecoin", symbol: "DOGE" },
  rpcUrls: {
    default: { http: ["https://rpc.testnet.dogeos.com"] },
    public: { http: ["https://rpc.testnet.dogeos.com"] },
  },
  blockExplorers: {
    default: { name: "DogeOS Explorer", url: "https://dogeos-testnet.l2scan.co" },
  },
  testnet: true,
});

/**
 * Elysium — Kinetiq's general-purpose DeFi chain: an Arbitrum Orbit
 * (Nitro/ArbOS) L2 settling to HyperEVM (chain 999), co-located with
 * HyperCore and running 100 ms blocks with a 300 Mgas/s execution target.
 * Native gas is **HYPE**, bridged 1:1 as native gas from HyperEVM — no
 * wrapper token. Live-verified: eth_chainId returns 0x1863d (99901). Docs:
 * https://elysium.kinetiq.xyz/docs/ · X: https://x.com/Enter_Elysium
 */
export const elysiumMainnetChain = /*#__PURE__*/ defineChain({
  id: 99901,
  name: "Elysium",
  nativeCurrency: { decimals: 18, name: "HYPE", symbol: "HYPE" },
  rpcUrls: {
    default: { http: ["https://rpc.elysium.kinetiq.xyz"] },
    public: { http: ["https://rpc.elysium.kinetiq.xyz"] },
  },
  blockExplorers: {
    default: { name: "Elysium Explorer", url: "https://elysium.kinetiq.xyz/explorer" },
  },
});

export interface NetworkConfig {
  id: number;
  name: string;
  shortName: string;
  nativeCurrency: { decimals: number; name: string; symbol: string };
  rpcUrls: { default: { http: string[] }; public: { http: string[] } };
  blockExplorers: { default: { name: string; url: string } };
  logo: string;
  color: string;
  isTestnet?: boolean;
  status?: "operational" | "maintenance" | "coming-soon";
  /** Game2048 contract address on this network */
  game2048Contract?: `0x${string}`;
  /** NikBase contract address on this network */
  nikBaseContract?: `0x${string}`;
  /** CropInsurance contract address on this network */
  cropInsuranceContract?: `0x${string}`;
  /**
   * Arbitrum Orbit style chains reject a transaction unless it carries an
   * explicit legacy `gasPrice`, and they also reject it when the wallet's
   * local nonce drifts from the sequencer's expected message index. When set,
   * the mission sender injects `legacyGasPrice` and refreshes the nonce from
   * the RPC before sending. See `broadcastCall()` in lib/missionSender.
   */
  requiresLegacyGas?: boolean;
  /** Hex gas price to use on such chains, e.g. 0x989680 = 0.1 gwei. */
  legacyGasPrice?: `0x${string}`;
}

export const GAME2048_CONTRACTS: Record<number, `0x${string}`> = {
  1: "0xff3A00Cf7d83723F88097bcc8230ae37B3aDF3ff",
  8453: "0xa4561909Dd4be271Ed26B1f28b4Cf16cfF82fd1f",
  999: "0x6e17E98fF56b12886636fa9Ea3C17E0CD01D9790",
  130: "0xdbeE9eA39FedD197D224EA7520A20b4434635A6a",
  4217: "0xC288b68022e752d97E4395ECbA61C2079CE692Ad",
  4663: "0xff3A00Cf7d83723F88097bcc8230ae37B3aDF3ff",
   57073: "0xAf1F1Ec78F94bf9B6FACf876C77A51562B7EbaB0",
   5042: "0xAf1F1Ec78F94bf9B6FACf876C77A51562B7EbaB0",
  91342: "0xC288b68022e752d97E4395ECbA61C2079CE692Ad",
  4441: "0xff3A00Cf7d83723F88097bcc8230ae37B3aDF3ff",
  1913: "0xff3A00Cf7d83723F88097bcc8230ae37B3aDF3ff",
  // Game2048 — verified on bscscan / opbnb.bscscan (BNB uses 0x4f41…, the working verified instance)
  56: "0x4f4102286c8a03CeE2b926c2AfAb06bdd5C6307A",
  204: "0xaa96e7C48Ad064f7f7827ad9f38579dba3bae325",
  42161: "0xaf1f1ec78f94bf9b6facf876c77a51562b7ebab0",
  10: "0xaf1f1ec78f94bf9b6facf876c77a51562b7ebab0",
  // Soneium — deploy with: node scripts/deploy-l2.mjs --only 1868
  1868: "0xaf1f1ec78f94bf9b6facf876c77a51562b7ebab0",
  // DogeOS Chikyū Testnet — verified on dogeos-testnet.l2scan.co (Blockscout)
  6281971: "0xaf1f1ec78f94bf9b6facf876c77a51562b7ebab0",
  // Elysium — verified on elysium.kinetiq.xyz/explorer
  99901: "0xaf1f1ec78f94bf9b6facf876c77a51562b7ebab0",
  1440000: "0xaf1f1ec78f94bf9b6facf876c77a51562b7ebab0",
  196: "0xaf1f1ec78f94bf9b6facf876c77a51562b7ebab0",
  4100101: "0xaf1f1ec78f94bf9b6facf876c77a51562b7ebab0",
};

export const NIKBASE_CONTRACTS: Record<number, `0x${string}`> = {
  1: "0x344Ad6A0D3aEb4bAA8d853C932fBeBeB4e798E3B",
  8453: "0xbB123f450822A42AeDa8e71aF3534d7dc84627F7",
  999: "0xdbeE9eA39FedD197D224EA7520A20b4434635A6a",
  130: "0xC288b68022e752d97E4395ECbA61C2079CE692Ad",
  4217: "0xff3A00Cf7d83723F88097bcc8230ae37B3aDF3ff",
  4663: "0x344Ad6A0D3aEb4bAA8d853C932fBeBeB4e798E3B",
  57073: "0x68bb9775B11551310D7A37Aae52e6505A0E1e733",
  91342: "0xff3A00Cf7d83723F88097bcc8230ae37B3aDF3ff",
  4441: "0x344Ad6A0D3aEb4bAA8d853C932fBeBeB4e798E3B",
   1913: "0x344Ad6A0D3aEb4bAA8d853C932fBeBeB4e798E3B",
   5042: "0x344Ad6A0D3aEb4bAA8d853C932fBeBeB4e798E3B",
  // NikBase v3.0.0 — verified on bscscan / opbnb.bscscan
  56: "0x4AE47749254CA48e950067057e7EEaaDD1498cdb",
  204: "0x94e067F69BC5C1d2F58C91EC0f1C03469452Eec9",
  42161: "0x68bb9775b11551310d7a37aae52e6505a0e1e733",
  10: "0x68bb9775b11551310d7a37aae52e6505a0e1e733",
  // Soneium — deploy with: node scripts/deploy-l2.mjs --only 1868
  1868: "0x68bb9775b11551310d7a37aae52e6505a0e1e733",
  // Maroo Testnet 4100101 — redeployed 2026-12-31 after the reset, verified on
  // explorer-testnet.maroo.io (Blockscout)
  4100101: "0x68bb9775b11551310d7a37aae52e6505a0e1e733",
  6281971: "0x68bb9775b11551310d7a37aae52e6505a0e1e733",
  // Elysium — verified on elysium.kinetiq.xyz/explorer
  99901: "0x68bb9775b11551310d7a37aae52e6505a0e1e733",
  1440000: "0x68bb9775b11551310d7a37aae52e6505a0e1e733",
  // X Layer (196) — deployed 2026-12-19 and verified on Sourcify;
  // see scripts/verify-xlayer.mjs.
  196: "0x68bb9775b11551310d7a37aae52e6505a0e1e733",
};

function makeNetworkConfig(
  chain: Chain,
  overrides: Partial<NetworkConfig>
): NetworkConfig {
  const httpUrls = [...(chain.rpcUrls.default?.http || [])];
  return {
    id: chain.id,
    name: chain.name,
    shortName: overrides.shortName || chain.name.split(" ")[0],
    nativeCurrency: chain.nativeCurrency || {
      decimals: 18,
      name: "Ether",
      symbol: "ETH",
    },
    rpcUrls: {
      default: { http: httpUrls },
      public: { http: httpUrls },
    },
    blockExplorers: chain.blockExplorers || {
      default: { name: "Explorer", url: "" },
    },
    logo: "",
    color: "var(--text-tertiary)",
    status: "operational",
    game2048Contract: GAME2048_CONTRACTS[chain.id],
    nikBaseContract: NIKBASE_CONTRACTS[chain.id],
    ...overrides,
  };
}

export const mainnetNetworks: NetworkConfig[] = [
  makeNetworkConfig(baseChain, {
    shortName: "Base",
    color: "#0052FF",
    logo: "/logos/base.svg",
  }),
  makeNetworkConfig(hyperEvmChain, {
    shortName: "HYPE",
    color: "var(--danger)",
    logo: "/logos/hyperliquid.png",
  }),
  makeNetworkConfig(unichainChain, {
    shortName: "UNI",
    color: "#FC6C85",
    logo: "/logos/unichain.png",
  }),
  makeNetworkConfig(tempoChain, {
    shortName: "TMP",
    color: "var(--accent-text)",
    logo: "/logos/tempo.png",
  }),
  makeNetworkConfig(robinhoodChain, {
    shortName: "RH",
    color: "#00C805",
    status: "coming-soon",
    logo: "/logos/robinhood.png",
  }),
  makeNetworkConfig(mainnet, {
    shortName: "ETH",
    color: "var(--text-tertiary)",
    logo: "/logos/ethereum.png",
  }),
  makeNetworkConfig(inkChain, {
    shortName: "INK",
    color: "#0052FF",
    status: "maintenance",
    logo: "/logos/ink.svg",
  }),
  makeNetworkConfig(arcMainnetChain, {
    shortName: "ARC",
    color: "var(--accent-text)",
    logo: "/logos/arc.png",
  }),
  makeNetworkConfig(bnbChain, {
    shortName: "BNB",
    color: "#F0B90B",
    logo: "/logos/bnb.svg",
  }),
  makeNetworkConfig(opBnbChain, {
    shortName: "opBNB",
    color: "#00B2A9",
    logo: "/logos/opbnb.svg",
  }),
  makeNetworkConfig(arbitrumChain, {
    shortName: "ARB",
    color: "#12AAFF",
    logo: "/logos/arbitrum.png",
  }),
  makeNetworkConfig(optimismChain, {
    shortName: "OP",
    color: "#FF0420",
    logo: "/logos/optimism.png",
  }),
  makeNetworkConfig(soneiumChain, {
    shortName: "SONEIUM",
    color: "#1B2CFF",
    logo: "/logos/soneium-128.png",
  }),
  makeNetworkConfig(xrpEvmChain, {
    shortName: "XRP",
    color: "#23292F",
    logo: "/logos/xrplevm.png",
  }),
  makeNetworkConfig(elysiumMainnetChain, {
    shortName: "ELYSIUM",
    color: "#2B8FB6",
    logo: "/logos/elysium.svg",
  }),
  makeNetworkConfig(xlayerMainnetChain, {
    shortName: "XL",
    color: "#3B82F6",
    logo: "/logos/xlayer.svg",
  }),
];

export const testnetNetworks: NetworkConfig[] = [
  makeNetworkConfig(giwaSepoliaChain, {
    shortName: "GIWA",
    color: "var(--danger)",
    isTestnet: true,
    logo: "/logos/giwa.png",
  }),
  makeNetworkConfig(liteforgeChain, {
    shortName: "LIT",
    color: "var(--accent-text)",
    isTestnet: true,
    logo: "/logos/litvm.svg",
    // Arbitrum Orbit sequencer: needs an explicit legacy gasPrice, and a nonce
    // fetched from the RPC because the wallet's local nonce can drift.
    requiresLegacyGas: true,
    legacyGasPrice: "0x989680", // 0.1 gwei
  }),
  makeNetworkConfig(simpleChain, {
    shortName: "SIM",
    color: "#FF8C00",
    isTestnet: true,
    logo: "/logos/simplechain.png",
  }),
  makeNetworkConfig(genlayerBradburyChain, {
    shortName: "GEN",
    color: "var(--accent-text)",
    isTestnet: true,
    logo: "/logos/genlayer.svg",
    cropInsuranceContract: "0x5af45E1F050ffe09E7dD9adaeac83a3Ab7081E6a" as `0x${string}`,
    // Orbit style sequencer, same treatment as Liteforge.
    requiresLegacyGas: true,
    legacyGasPrice: "0x989680", // 0.1 gwei
  }),
  makeNetworkConfig(marooTestnetChain, {
    shortName: "MAROO",
    color: "#0096AA",
    isTestnet: true,
    logo: "/logos/maroo.png",
  }),
  makeNetworkConfig(dogeosTestnetChain, {
    shortName: "DogeOS",
    color: "#E1B000",
    isTestnet: true,
    logo: "/logos/dogeos.svg",
  }),
];

export function getNetworkConfig(chainId: number): NetworkConfig | undefined {
  return [...mainnetNetworks, ...testnetNetworks].find(
    (n) => n.id === chainId
  );
}

/**
 * predictionActivities.chain stores short slugs ("genlayer", "litvm"), not
 * display names ("GenLayer Bradbury", "LITVM Liteforge"). Comparing the
 * stored value against NetworkConfig.name therefore never matches those two
 * networks, and any breadth counting built on that comparison silently
 * undercounts them. This map is the slug → chain id bridge.
 */
export const PREDICTION_ACTIVITY_CHAIN_IDS: Record<string, number> = {
  genlayer: 4221,
  litvm: 4441,
};

/**
 * Resolve a stored predictionActivities.chain value to its network config.
 * Tries the slug map first, then falls back to a case-insensitive display
 * name match (older rows may carry the full name).
 */
export function getNetworkConfigByActivityChain(
  activityChain: string
): NetworkConfig | undefined {
  const slugId =
    PREDICTION_ACTIVITY_CHAIN_IDS[activityChain.trim().toLowerCase()];
  if (slugId !== undefined) return getNetworkConfig(slugId);
  return [...mainnetNetworks, ...testnetNetworks].find(
    (n) => n.name.toLowerCase() === activityChain.trim().toLowerCase()
  );
}

/**
 * The one list every surface renders from — landing grid, dashboard
 * network card, network picker sheet.
 *
 * 16 mainnet + 6 testnet = 22. Never hard-code a network count in UI copy;
 * use NETWORK_COUNT (or ALL_NETWORKS.length) so the landing and dashboard
 * can never disagree again.
 */
export const ALL_NETWORKS: NetworkConfig[] = [
  ...mainnetNetworks,
  ...testnetNetworks,
];

/** Cheapest networks for a full 6-in-1 run (README): Arbitrum + OP, well under a cent. */
export const CHEAPEST_CHAIN_IDS: ReadonlySet<number> = new Set([42161, 10]);

export const allChains = [
  mainnet,
  baseChain,
  hyperEvmChain,
  unichainChain,
  tempoChain,
  robinhoodChain,
  inkChain,
  arcMainnetChain,
  bnbChain,
  opBnbChain,
  arbitrumChain,
  optimismChain,
  soneiumChain,
  xrpEvmChain,
  elysiumMainnetChain,
  xlayerMainnetChain,
  giwaSepoliaChain,
  liteforgeChain,
  simpleChain,
  genlayerBradburyChain,
  marooTestnetChain,
  dogeosTestnetChain,
];

export const dashboardNetworks = [
  ...mainnetNetworks,
  ...testnetNetworks.filter((n) => n.id === 4221),
];

/**
 * NOTE — dashboardNetworks (16 mainnet + GenLayer only = 17) is a
 * deliberate subset for the wallet/chain config surface that historically
 * only offered those chains. It is NOT a display count: every count,
 * grid and filter in the UI must derive from NETWORK_COUNT /
 * ALL_NETWORKS above, never from this list.
 */

/**
 * Suggestion 1 — one source of truth for the network count.
 *
 * allChains is 16 mainnet + 6 testnet = 22 networks. Landing copy, stats,
 * metadata and README used to disagree (21 / 23 / 24 / 25). Every display
 * string must derive from NETWORK_COUNT instead of hard-coding a number.
 */
export const NETWORK_COUNT = allChains.length;
export const SUPPORTED_NETWORK_COUNT = NETWORK_COUNT;

/** Non-EVM ecosystems live in the dashboard Non-EVM tab: Solana + Sui + TON. */
export const NON_EVM_NETWORK_COUNT = 3;
/** Every network a user can run missions on: 22 EVM + Solana + Sui + TON. */
export const TOTAL_NETWORK_COUNT = NETWORK_COUNT + NON_EVM_NETWORK_COUNT;
