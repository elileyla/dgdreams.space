"use client";

import { useState } from "react";
import {
  ChevronDown,
  Wallet,
  Zap,
  Shield,
  Globe,
  Star,
} from "lucide-react";
import DashboardLayout from "@/components/DashboardLayout";
import { NETWORK_COUNT, TOTAL_NETWORK_COUNT } from "@/config/chains";

const faqs = [
  {
    category: "Getting Started",
    icon: Wallet,
    items: [
      { q: "What is DGDreams?", a: `DGDreams is a cross-chain on-chain operations dashboard that gamifies daily Web3 activity. It tracks your streaks and points across ${TOTAL_NETWORK_COUNT} networks (${NETWORK_COUNT} EVM chains including GenLayer, plus Solana, Sui and TON) through a unified mission-control interface.` },
      { q: "How do I connect my wallet?", a: "Click the 'Connect Wallet' button in the top bar. DGDreams supports any wallet through RainbowKit — MetaMask, WalletConnect, Rainbow, Ledger, and more." },
      { q: "Which networks are supported?", a: "We support 16 mainnets (Base, HyperEVM, Unichain, Tempo, Robinhood Chain, Ethereum, Ink, Arc, Soneium, XRP EVM, Elysium, BNB Chain, opBNB, Arbitrum One, OP Mainnet, X Layer) and 6 testnets (GIWA Sepolia, LITVM Liteforge, SimpleChain, GenLayer Bradbury, Maroo Testnet, DogeOS Chikyū Testnet)." },
    ],
  },
  {
    category: "Points & Streaks",
    icon: Star,
    items: [
      { q: "How do I earn points?", a: "Each day's three missions are worth points: Check-in 15, GM 25 and GN 25 — 65 points for a full day. Streaks don't add points; they climb your soulbound badge tier (Bronze from day 1, Silver at 7 days, Gold at 30, Diamond at 100, Legend at 365)." },
      { q: "What is the streak system?", a: "Your streak tracks consecutive days of on-chain activity. Finish all three missions in a day and your streak grows by one. A 1-day streak mints the Bronze soulbound badge; the tier climbs with the streak — Silver at 7 days, Gold at 30, Diamond at 100, Legend at 365. Streaks are tracked per wallet on the NikBase contract, and the day rolls over at 00:00 UTC." },
      { q: "How are points calculated?", a: "Points are the three missions added up — Check-in 15, GM 25, GN 25, 65 for a full day. Your totals are ranked on the streak board." },
    ],
  },
  {
    category: "Daily Tasks",
    icon: Zap,
    items: [
      { q: "What are daily tasks?", a: "Daily tasks are on-chain actions you perform on supported networks. Each network has 3 tasks per day: Daily Check-In, GM and GN. Complete all 3 to mark the day as done. Tasks are interactions with NikBase contracts." },
      { q: "How do I start a task?", a: "Open the dashboard, pick a network in the hero, and press Run on each mission — Check in, GM, then GN. You must be connected to the correct network." },
      { q: "What happens if I switch networks?", a: "You can switch networks at any time. Your progress is saved per network. Each network has its own 3-task counter and streak." },
    ],
  },
  {
    category: "Security",
    icon: Shield,
    items: [
      { q: "Is my wallet safe?", a: "DGDreams never holds your private keys. All transactions are signed by your wallet. Always verify the network and contract address before signing." },
      { q: "What contracts do you use?", a: "We use NikBase contracts for daily tasks and the soulbound badge contracts behind the gallery. All contracts are open-source and verified on their respective block explorers." },
      { q: "How is my data stored?", a: "On-chain data (scores, streaks, actions) is stored permanently on the blockchain. Off-chain preferences (social links, settings) are stored in your browser's localStorage." },
    ],
  },
  {
    category: "Networks & Gas",
    icon: Globe,
    items: [
      { q: "How do I add a custom network?", a: "You can configure custom RPC URLs and chain IDs through your wallet provider. Popular EVM networks are supported out of the box." },
      { q: "Which network has the lowest gas?", a: "Arbitrum and OP Mainnet are the cheapest — a full 6-in-1 run costs well under a cent there. Base and most L2s (HyperEVM, Unichain, Tempo) also have sub-cent gas fees. Arc mainnet settles gas in USDC, so fees stay dollar-denominated. Ethereum mainnet gas varies based on network congestion." },
    ],
  },
];

export default function FaqPage() {
  // The first category starts open so the page is not an empty list of
  // headers on first paint — and so a plain crawl sees actual answers.
  const [openCategory, setOpenCategory] = useState<string | null>("Getting Started");
  const [openQuestion, setOpenQuestion] = useState<string | null>(null);

  return (
    <DashboardLayout title="FAQ" subtitle="// frequently asked questions">
      <h1 className="sr-only">FAQ</h1>
      <div className="max-w-3xl mx-auto space-y-5 sm:space-y-6">
        <p className="kicker">Help — Frequently asked questions</p>
        {faqs.map((cat, catIndex) => {
          const Icon = cat.icon;
          const isOpen = openCategory === cat.category;

          return (
            <section
              key={cat.category}
              className="glass-panel rounded-[20px] overflow-hidden"
              style={
                isOpen
                  ? { boxShadow: "inset 3px 0 0 var(--accent)" }
                  : undefined
              }
            >
              <button
                onClick={() => setOpenCategory(isOpen ? null : cat.category)}
                aria-expanded={isOpen}
                className="w-full flex items-center gap-3 p-4 sm:p-5 hover:bg-[var(--bg-subtle)] transition-colors"
              >
                <div
                  className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
                  style={{
                    background: "var(--accent-muted)",
                    border: "1px solid color-mix(in srgb, var(--accent) 40%, transparent)",
                  }}
                >
                  <Icon className="w-4 h-4" style={{ color: "var(--accent-text)" }} />
                </div>
                <span className="flex-1 min-w-0 text-left">
                  <span
                    className="block font-mono text-[11px] tracking-wide"
                    style={{ color: "var(--text-faint)" }}
                  >
                    {String(catIndex + 1).padStart(2, "0")} · {cat.items.length}{" "}
                    {cat.items.length === 1 ? "topic" : "topics"}
                  </span>
                  <span
                    className="block font-semibold text-[15px] sm:text-base"
                    style={{ color: isOpen ? "var(--accent-text)" : "var(--text-bright)" }}
                  >
                    {cat.category}
                  </span>
                </span>
                <ChevronDown
                  className="w-4 h-4 shrink-0 transition-transform duration-200"
                  style={{
                    color: isOpen ? "var(--accent-text)" : "var(--text-tertiary)",
                    transform: isOpen ? "rotate(180deg)" : "rotate(0deg)",
                  }}
                />
              </button>

              {/* Plain conditional render, no height animation: the old
                  framer-motion height:"auto" accordion clipped the second
                  question in half at the card edge. Answers render in
                  full, always. Only the chevron rotates. */}
              {isOpen ? (
                <div className="px-4 sm:px-5 pb-4 sm:pb-5 flex flex-col gap-3 border-t border-[var(--border-default)]/30 pt-4">
                  {cat.items.map((item, itemIndex) => {
                    const qOpen = openQuestion === item.q;
                    return (
                      <div
                        key={item.q}
                        className="rounded-2xl"
                        style={{
                          background: "var(--bg-card)",
                          border: "1px solid var(--border-default)",
                          boxShadow: qOpen
                            ? "inset 3px 0 0 var(--accent)"
                            : undefined,
                        }}
                      >
                        <button
                          onClick={() => setOpenQuestion(qOpen ? null : item.q)}
                          aria-expanded={qOpen}
                          className="w-full flex items-center gap-3 p-4 text-left"
                        >
                          <span
                            className="font-mono text-[11px] shrink-0 tabular-nums"
                            style={{ color: "var(--text-faint)" }}
                          >
                            {String(itemIndex + 1).padStart(2, "0")}
                          </span>
                          <span
                            className="flex-1 min-w-0 text-[15px] font-medium"
                            style={{ color: qOpen ? "var(--text-bright)" : "var(--text-secondary)" }}
                          >
                            {item.q}
                          </span>
                          <ChevronDown
                            className="w-4 h-4 shrink-0 transition-transform duration-200"
                            style={{
                              color: qOpen ? "var(--accent-text)" : "var(--text-tertiary)",
                              transform: qOpen ? "rotate(180deg)" : "rotate(0deg)",
                            }}
                          />
                        </button>
                        {qOpen ? (
                          <>
                            <div aria-hidden className="hairline mx-4" />
                            <p className="px-4 py-4 text-[14px] text-[var(--text-secondary)] leading-relaxed">
                              {item.a}
                            </p>
                          </>
                        ) : null}
                      </div>
                    );
                  })}
                </div>
              ) : null}
            </section>
          );
        })}
      </div>
    </DashboardLayout>
  );
}
