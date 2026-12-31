<div align="center">
  <img src="https://dgdreams.space/logo.png" alt="DGDreams" width="120" />
  <h1 align="center">DGDreams — Web3 Space Terminal</h1>
  <p align="center">
    Multi-chain daily task dashboard with <strong>25 networks</strong> (22 EVM + Solana + Sui + TON) • <img src="https://dgdreams.space/genlayer-spinner.svg" alt="" width="18" align="center" /> GenLayer AI contracts • NFT soulbound streaks
  </p>
  <p align="center">
    <a href="https://dgdreams.space" target="_blank"><strong>🌐 Live Site</strong></a>
    ·
    <a href="#features"><strong>Features</strong></a>
    ·
    <a href="#architecture"><strong>Architecture</strong></a>
    ·
    <a href="#networks"><strong>Networks</strong></a>
  </p>
  <p align="center">
    <img src="https://img.shields.io/badge/Next.js-16-black?logo=next.js&style=flat-square" alt="Next.js 16" />
    <img src="https://img.shields.io/badge/TypeScript-5-blue?logo=typescript&style=flat-square" alt="TypeScript" />
    <img src="https://img.shields.io/badge/Wagmi-2.x-purple?logo=web3dotjs&style=flat-square" alt="Wagmi 2.x" />
    <img src="https://img.shields.io/badge/RainbowKit-latest-violet?style=flat-square" alt="RainbowKit" />
    <img src="https://img.shields.io/badge/GenLayer-Bradbury-00D4FF?style=flat-square" alt="GenLayer Bradbury" />
    <img src="https://img.shields.io/badge/Vercel-deployed-success?logo=vercel&style=flat-square" alt="Vercel" />
  </p>
</div>

---

## Overview

**DGDreams** is a unified dashboard where users connect their wallet once and execute daily on-chain tasks across **22 blockchain networks** (16 mainnet + 6 testnet) — Ethereum, Base, Arbitrum One, OP Mainnet, Soneium, HyperEVM, Unichain, Tempo, Robinhood, Ink, Arc, XRP EVM, Elysium, BNB Chain, opBNB and X Layer on mainnet, plus testnets including **GenLayer Bradbury**, **Maroo Testnet**, **DogeOS Chikyū Testnet**, LitVM, GIWA Sepolia, and SimpleChain.

| Feature | Description |
|---|---|
| 🔁 **One wallet, many chains** | Connect with RainbowKit, switch networks seamlessly |
| ✅ **3 daily tasks per network** | Check-in, GM, GN — a new day starts at **00:00 UTC** |
| ⭐ **65 points per full day** | Check-in 15 · GM 25 · GN 25 |
| 🚀 **6-in-1 runner** | Check-In + GM + GN plus three deploys in one click, ~**69% less gas** than the full-featured contracts |
| <img src="https://dgdreams.space/genlayer-spinner.svg" alt="" width="18" /> **GenLayer AI contracts** | Python-based Intelligent Contract using `genlayer-js` SDK |
| 🏆 **Soulbound NFT streaks** | Mint a tiered NFT (Bronze → Legend) after your first full day — tiers climb with your streak |
| 📊 **Wallet-owned streaks** | Read from the chain, keyed to your address — never self-reported |

---

## Features

### ✨ Multi-Chain Task Execution

Users can run the same 3 daily tasks on any supported network:

1. **Daily Check-In** (15 points) — Start the day, build your streak
2. **GM** (25 points) — Morning greeting
3. **GN** (25 points) — Night sign-off

A full day is worth **65 points**. Each task writes to an on-chain contract that tracks streaks, action counts, and daily resets.

The day rolls over at **00:00 UTC** — the same boundary for every user in every
timezone, because the contract buckets days as `block.timestamp / 1 days`. The app
mirrors that boundary exactly, so an open tab clears its "already done today"
state at the same instant the contract does.

### 🚀 6-in-1 Runner

The runner lives on the **dashboard (Today page)**. One button runs the three missions plus three deploys back to back:

1. **Daily Check-In**, **GM** and **GN** on `NikBase`
2. **DGDemo** — a greeter
3. **DGLiteToken** — a minimal ERC-20
4. **DGLiteNft** — a minimal ERC-721

These are size-optimised editions from [`contracts/OneClick.sol`](contracts/OneClick.sol).
Deployment gas is charged at **200 gas per byte of runtime code** plus calldata, so
every function nobody calls is still paid for on every deployment. Stripping the
one-click contracts down to only what the flow exercises cuts the cost from
~2.78M to ~0.87M gas:

```
node scripts/measure-deploy-cost.mjs   # prints the per-contract bill
```

The runner has its **own network picker**, independent of the dashboard's network
card, and reuses addresses it has already deployed on that network, so a second
run costs almost nothing.

### <img src="https://dgdreams.space/genlayer-spinner.svg" alt="" width="22" align="center" /> GenLayer Integration

GenLayer is a non-EVM chain using Python-based Intelligent Contracts with AI-validator consensus. This project integrates GenLayer as a first-class network:

- **Contract**: [`NikBase`](genlayer-contracts/nikbase_genlayer.py) — Python Intelligent Contract storing all user data as JSON in a single `str` state field
- **Client**: [`genlayer-js`](https://www.npmjs.com/package/genlayer-js) SDK with MetaMask provider (`window.ethereum`)
- **Read/Write**: Separate code paths via `isGenLayer()` check — wagmi for EVM chains, genlayer-js for GenLayer
- **Address**: [`0x1203ab4E8386220F792f129C605460fD0F52C412`](https://explorer-bradbury.genlayer.com/address/0x1203ab4E8386220F792f129C605460fD0F52C412)

### 🏆 Soulbound NFT Streaks

Networks with a soulbound NFT contract support minting and upgrading. Minting requires **all three missions done that day**:

- **Bronze** — Day 1 (your first full day)
- **Silver** — 7 days
- **Gold** — 30 days
- **Diamond** — 100 days
- **Legend** — 365 days

NFTs are soulbound (non-transferable) and track your longest streak.

### 🖼️ Gallery — The Grand Tour

The [Gallery](https://dgdreams.space/gallery) collects one free soulbound badge per network — **22 network badge cards** (16 mainnet + 6 testnet) to mint and complete the tour.

### 🛡️ Sybil Risk Score

The [Risk score](https://dgdreams.space/sybil) page analyses your connected wallet's on-chain footprint and reports how sybil-like it looks — no address input, the score is computed for the wallet you connect.

### 🔀 Swap & Deploy

- **Swap** — token swaps across the supported chains
- **Deploy** — one-click deployment of the app's own contracts

---

## Architecture

```
src/
├── app/
│   ├── page.tsx         # Landing page
│   ├── dashboard/       # Today: hero, networks, Run all six, badge & rank
│   ├── swap/            # Token swaps
│   ├── deploy/          # One-click contract deployment
│   ├── gallery/         # The Grand Tour — one badge per network
│   ├── sybil/           # Sybil risk score for the connected wallet
│   ├── faq/             # Help & documentation
│   ├── terms/           # Terms of the platform
│   ├── license/         # License
│   └── api/             # Backend API routes
├── components/
│   ├── FiveInOne        # 6-in-1 runner (missions + three deploys)
│   ├── ritual/          # TodayHero, NetworkStatusCard, BadgeCard, RankCard
│   ├── shell/           # AppRail sidebar, AppShell, ScoreRail
│   ├── site/            # Brand mark and site header
│   └── ...
├── config/
│   └── chains.ts        # All 21 chain definitions & NetworkConfig
├── lib/
│   ├── utcDay.ts        # 00:00 UTC boundary shared by the whole app
│   ├── ritual.ts        # The three missions and their points
│   ├── sequence.ts      # Multi-step runner used by the 6-in-1 card
│   ├── missionSender.ts # Transaction broadcast (wagmi + GenLayer paths)
│   ├── badge.ts         # Grand Tour badge helpers
│   ├── soulbound.ts     # Streak tiers (Bronze → Legend)
│   ├── sybil/           # Risk-score collection and engine
│   ├── genlayer/
│   │   ├── client.ts    # genlayer-js client factory
│   │   └── tasks.ts     # Write/read helpers for GenLayer
│   └── utils.ts         # Shared utilities
└── db/
    ├── schema.ts        # Drizzle ORM schema
    └── index.ts         # Database client

genlayer-contracts/
└── nikbase_genlayer.py  # Python Intelligent Contract for GenLayer
```

### Data Flow

```
User connects wallet → RainbowKit → wagmi (EVM chains)
                                    └── genlayer-js (GenLayer)
                                           ↓
User picks a network and starts a mission on the dashboard
                                           ↓
              ┌──── isGenLayer(chainId)? ────┐
              ↓                               ↓
       genLayerWriteTask()           writeContractAsync()
       (genlayer-js SDK)            (wagmi viem)
              ↓                               ↓
       waitForTxReceipt              waitForTransactionReceipt
              ↓                               ↓
         Confirm task              Handle revert / success
```

---

## Networks

### Mainnet
| Network | Chain ID | Currency |
|---|---|---|
| Ethereum | 1 | ETH |
| Base | 8453 | ETH |
| HyperEVM | 999 | HYPE |
| Unichain | 130 | ETH |
| Tempo | 4217 | TMP |
| Robinhood | 4663 | ETH |
| Ink | 57073 | ETH |
| Arc | 5042 | USDC |
| BNB Chain | 56 | BNB |
| opBNB | 204 | BNB |
| **Arbitrum One** | **42161** | **ETH** |
| **OP Mainnet** | **10** | **ETH** |
| Soneium | 1868 | ETH |
| XRP EVM | 1440000 | XRP |
| Elysium | 99901 | HYPE |

### Testnet
| Network | Chain ID | Currency |
|---|---|---|
| GIWA Sepolia | 91342 | ETH |
| LitVM Liteforge | 4441 | zkLTC |
| <img src="https://dgdreams.space/genlayer-spinner.svg" alt="" width="18" /> **GenLayer Bradbury** | **4221** | **GEN** |
| SimpleChain | 1913 | SIM |
| Maroo Testnet | 4100101 | tOKRW |
| DogeOS Chikyū Testnet | 6281971 | DOGE |

> 💡 **Arbitrum and OP Mainnet are the cheapest networks here** — a full 6-in-1 run costs
> well under a cent, so they are the best place to start.

---

## Design

An electric-green neon design system:

| Token | Value |
|---|---|
| Background (dark) | `#050B06` |
| Card | `#0B140C` |
| Lime (primary) | `#C6F24E` |
| Mint | `#00E5A0` |
| Cyan | `#00E5FF` |
| Background (light) | `#F2F7EE` |

**Type** — Manrope for UI and headings, JetBrains Mono for data (addresses, hashes, counters), and Monoton as a neon-sign accent on the landing hero.

---

## Deploying the Contracts

```bash
forge build

# preview: prints the per-contract gas bill, sends nothing
npm run deploy:l2:dry

# deploy NikBase + Game2048 + SoulboundStreak to the script's target networks
# (Arbitrum One, OP Mainnet, Soneium, XRP EVM, Elysium, Maroo, DogeOS and
# Arbitrum Sepolia), then wire the addresses into the app config
npm run deploy:l2
```

Then verify on the explorers:

```bash
npm run verify:l2        # needs ARBITRUM_API_KEY / OPTIMISM_API_KEY
```

Both scripts read their target addresses back out of the app config, so a command
can never be pointed at the wrong address. Add `--only <chainId>` to restrict to
one network.

---

## Getting Started

```bash
# Clone the repository
git clone https://github.com/elileyla/dgdreams.space.git
cd dgdreams

# Install dependencies
npm install

# Create .env.local with your keys:
# NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID=your_project_id
# SESSION_SECRET=<openssl rand -hex 32>
# DEPLOYER_PRIVATE_KEY=0x...        (only needed to deploy contracts)

# Run development server
npm run dev
```

### Prerequisites

- **Node.js** >= 18
- **WalletConnect Project ID** — get one at [cloud.walletconnect.com](https://cloud.walletconnect.com)
- **MetaMask** browser extension (for EVM chains + GenLayer via genlayer-js)
- **`SESSION_SECRET`** — signs the wallet-login tokens used to record streaks.
  Generate one with `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`
  and set it in `.env.local` **and** in your deployment platform's environment.
  Without it the site still builds, but signing in and streak recording are
  disabled.

---

## <img src="https://dgdreams.space/genlayer-spinner.svg" alt="" width="26" align="center" /> GenLayer Contracts

Intelligent Contracts written in Python and deployed on GenLayer Bradbury testnet. All contracts use real UTC time fetched via `gl.nondet.web.render("https://worldtimeapi.org/api/timezone/Etc/UTC")` with `gl.eq_principle.strict_eq` consensus.

### NikBase — Daily Check-In & Activity Tracker

[`genlayer-contracts/nikbase_genlayer.py`](genlayer-contracts/nikbase_genlayer.py)

```python
# { "Depends": "py-genlayer:1jb45aa8ynh2a9c9xn3b7qqh8sm5q93hwfp7jqmwsfhh8jpz09h6" }
from genlayer import *

class NikBase(gl.Contract):
    store: str

    @gl.public.write
    def dailyCheckIn(self) -> str: ...

    @gl.public.write
    def gm(self) -> str: ...

    @gl.public.write
    def gn(self) -> str: ...
```

Tracks daily on-chain actions (`checkIn`, `gm`, `gn`, `dose`, `mood`, `sanitize`, `counter`, `spin`) using real UTC time. Each action type can only be performed once per UTC day — enforced by comparing `_today()` against the stored `lastActionDay` per user.

### AI Price Oracle

[`genlayer-contracts/price_oracle.py`](genlayer-contracts/price_oracle.py) — fetches live cryptocurrency prices from the Binance API using GenLayer's AI-validator consensus: 5 independent validators fetch the data and agree on the result via `gl.eq_principle.prompt_comparative` with 1% tolerance before it's written on-chain. `isFresh(symbol, max_age_seconds)` reports whether a stored price is still fresh.

**Status**: the oracle UI is no longer part of the site; the contract and client helpers remain in the repo.

### Prediction Market

[`genlayer-contracts/prediction_market.py`](genlayer-contracts/prediction_market.py) — a prediction market contract with two resolution modes: `resolveMarket` (validators fetch the market's `source_url` and reach `strict_eq` consensus) and `resolveWithOracle` (resolves via a PriceOracle contract, rejecting stale prices after a freshness check).

---

> <img src="https://dgdreams.space/genlayer-spinner.svg" alt="" width="18" align="center" /> GenLayer uses **Python** (not Solidity) and a non-EVM runtime. Contract interactions go through `genlayer-js`, not wagmi/viem.

## Tech Stack

| Layer | Technology |
|---|---|
| **Framework** | [Next.js 16](https://nextjs.org/) (App Router, Turbopack) |
| **Language** | [TypeScript](https://www.typescriptlang.org/) |
| **Wallet** | [RainbowKit](https://www.rainbowkit.com/) + [Wagmi 2.x](https://wagmi.sh/) + [Viem](https://viem.sh/) |
| <img src="https://dgdreams.space/genlayer-spinner.svg" alt="" width="18" /> **GenLayer SDK** | [genlayer-js](https://www.npmjs.com/package/genlayer-js) |
| **Database** | PostgreSQL + [Drizzle ORM](https://orm.drizzle.team/) |
| **Styling** | Tailwind CSS 4 + CSS variables (electric-green design tokens) |
| **Deployment** | [Vercel](https://vercel.com) |
| **Contracts (EVM)** | Solidity (Foundry) |
| <img src="https://dgdreams.space/genlayer-spinner.svg" alt="" width="18" /> **Contracts (GenLayer)** | Python (GenLayer Studio) |

---

## License

This project is licensed under the MIT License.

---

<div align="center">
  <p>
    Built by <a href="https://github.com/Misagh95">@Misagh95</a>
    ·
    <a href="https://dgdreams.space">dgdreams.space</a>
  </p>
  <p>
    <img src="https://dgdreams.space/genlayer-spinner.svg" alt="GenLayer" width="24" align="center" />
    <img src="https://img.shields.io/badge/GenLayer-Bradbury-00D4FF?style=social&logo=python" />
  </p>
</div>
