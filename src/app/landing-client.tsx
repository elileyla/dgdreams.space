"use client";

import Link from "next/link";
import Image from "next/image";
import SiteHeader from "@/components/site/SiteHeader";
import {
  ALL_NETWORKS,
  CHEAPEST_CHAIN_IDS,
  NETWORK_COUNT,
} from "@/config/chains";
import StreakPreview from "@/components/landing/StreakPreview";
import {
  Globe,
  Flame,
  ArrowRight,
  CheckCircle2,
  Rocket,
  Trophy,
  Wallet,
} from "lucide-react";

/* -------------------------------------------------------------
   Landing: hero, the numbers, what it does, how it works, the
   networks it runs on, and a closing call to action.

   The tone is the same as the app: warm paper, one lime accent,
   and nothing moving that does not need to move.

   Rebuild note — the hero is plain HTML on purpose. The old hero
   used framer-motion `initial={{ opacity: 0 }}` above the fold, and
   the motion features load lazily, so the first paint was an empty
   black page until the animation engine arrived. Nothing above the
   fold animates in now: the headline, stats and preview render with
   the server HTML. Below-fold sections are plain too — no entrance
   animation is worth a blank first paint.
   ------------------------------------------------------------- */

const features = [
  {
    icon: Globe,
    title: `${NETWORK_COUNT} networks, one place`,
    desc: "Run the same daily rituals on Ethereum, Base, Arbitrum, BNB Chain, GenLayer and more without switching apps.",
  },
  {
    icon: Flame,
    title: "Streaks that pay off",
    desc: "Keep a daily streak. Finish all three missions in a day to mint a soulbound badge — Bronze from day one — that climbs to Legend as the streak grows.",
  },
  {
    icon: Rocket,
    title: "6-in-1 runner",
    desc: "Check-in, GM and GN plus three deploys in one click — about 69% less gas than running them separately.",
  },
];

const badgeTiers = [
  { name: "Bronze", note: "Day 1 — first full day", dot: "#b07845", active: true },
  { name: "Silver", note: "7-day streak", dot: "#9aa3ad", active: false },
  { name: "Gold", note: "30-day streak", dot: "#d4a017", active: false },
  { name: "Diamond", note: "100-day streak", dot: "#7fb3e0", active: false },
  { name: "Legend", note: "365-day streak", dot: "#c6f24e", active: false },
];

const steps = [
  {
    icon: Wallet,
    title: "Connect",
    desc: "Link your wallet once. No sign-up, no email.",
  },
  {
    icon: CheckCircle2,
    title: "Check in",
    desc: "Run Check in, GM and GN on any supported network.",
  },
  {
    icon: Trophy,
    title: "Keep it up",
    desc: "Build your streak, mint your badge, climb the leaderboard.",
  },
];

// The network grid renders from the one source of truth in
// src/config/chains.ts — 15 mainnet + 6 testnet. "Cheapest" is per README:
// Arbitrum and OP are the cheapest networks here, a full 6-in-1 run costs
// well under a cent. Display names shorten the two long testnet names so
// the grid never wraps mid-phrase.
const networks = ALL_NETWORKS.map((n) => ({
  name: n.id === 4221 ? "GenLayer" : n.name,
  logo: n.logo,
  color: n.color,
  type: n.isTestnet ? "Testnet" : "Mainnet",
  cheapest: CHEAPEST_CHAIN_IDS.has(n.id),
}));

export default function LandingPage() {
  return (
    <div
      className="min-h-screen relative overflow-x-clip"
      style={{ background: "var(--bg-base)" }}
    >
      <SiteHeader />

      {/* Hero — two columns on desktop, copy left, live streak preview
          right. Plain elements: no entrance animation above the fold. */}
      <section className="relative z-10 px-6 pt-14 sm:pt-20 pb-14">
        <div className="mx-auto grid max-w-[1240px] items-center gap-10 lg:grid-cols-[1.05fr_0.95fr]">
          <div className="flex flex-col items-center text-center lg:items-start lg:text-left">
            <span
              className="inline-flex items-center gap-2 pl-2 pr-4 py-1.5 rounded-full text-[14px] font-medium"
              style={{
                background: "var(--bg-card)",
                border: "1px solid var(--border-default)",
                color: "var(--text-secondary)",
              }}
            >
              <span
                className="inline-flex items-center justify-center w-5 h-5 rounded-full"
                style={{ background: "var(--accent)", color: "var(--accent-contrast)" }}
              >
                <span className="w-1.5 h-1.5 rounded-full bg-[var(--accent-contrast)]" />
              </span>
              A minute a day, on chain
            </span>

            <h1
              className="mt-7 mb-6 text-[clamp(2.5rem,8vw,4.5rem)] font-bold leading-[1.04] tracking-[-0.04em]"
              style={{ color: "var(--text-bright)" }}
            >
              Your daily
              <br />
              <span className="mark">on-chain habit</span>
            </h1>

            <p
              className="text-[16px] sm:text-[20px] max-w-2xl mb-9 leading-relaxed"
              style={{ color: "var(--text-secondary)" }}
            >
              Connect once. Check in, say GM and GN across {NETWORK_COUNT}{" "}
              networks, keep a streak and unlock soulbound badges.
            </p>

            <div className="flex flex-col sm:flex-row items-center gap-3">
              <Link href="/dashboard" className="btn-primary w-full sm:w-auto">
                Start your streak
                <ArrowRight className="w-4 h-4" />
              </Link>
              <a href="#how" className="btn-ghost w-full sm:w-auto">
                How it works
              </a>
            </div>

            {/* The numbers */}
            <div className="grid grid-cols-3 gap-3 sm:gap-4 w-full max-w-lg mt-12">
              {[
                { value: String(NETWORK_COUNT), label: "Networks" },
                { value: "3", label: "Daily rituals" },
                { value: "1d", label: "To first badge" },
              ].map((s) => (
                <div key={s.label} className="surface text-center py-4 px-2">
                  <div
                    className="text-[20px] sm:text-[32px] font-bold leading-none"
                    style={{ color: "var(--text-bright)" }}
                  >
                    {s.value}
                  </div>
                  <div className="kicker mt-2">{s.label}</div>
                </div>
              ))}
            </div>
          </div>
          <div className="flex justify-center lg:justify-end">
            <StreakPreview />
          </div>
        </div>
      </section>

      {/* The networks — an informative grid, not a static strip.
          Real chain colour, Mainnet/Testnet, cheapest highlighted. */}
      <section id="networks" className="relative z-10 py-14 px-6">
        <div className="max-w-6xl mx-auto">
          <p className="kicker text-center mb-2">Runs on</p>
          <h2
            className="text-center text-[20px] sm:text-[32px] font-bold mb-3"
            style={{ color: "var(--text-bright)" }}
          >
            {NETWORK_COUNT} networks, one wallet
          </h2>
          <p className="text-center text-[14px] mb-8" style={{ color: "var(--text-secondary)" }}>
            Arbitrum and OP are the cheapest — a full 6-in-1 run costs well
            under a cent, so they are the best place to start.
          </p>
          <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
            {networks.map((n) => (
              <li
                key={n.name}
                className="surface flex items-center gap-2 px-3 py-2.5 text-[14px] font-medium min-w-0"
                style={{ color: "var(--text-secondary)" }}
                title={n.name}
              >
                <span
                  className="h-2 w-2 shrink-0 rounded-full"
                  style={{ background: n.color }}
                  aria-hidden
                />
                {n.logo ? (
                  <Image
                    src={n.logo}
                    alt=""
                    width={16}
                    height={16}
                    // Both dimensions pinned so a non-square intrinsic ratio
                    // (GenLayer's viewBox is 97.76 x 91.93) can never trip
                    // next/image's "width or height modified" layout warning.
                    style={{ objectFit: "contain", width: "16px", height: "16px" }}
                    onError={(e) => {
                      (e.target as HTMLImageElement).style.display = "none";
                    }}
                  />
                ) : null}
                <span className="truncate">{n.name}</span>
                <span
                  className="ml-auto shrink-0 text-[12px]"
                  style={{ color: n.cheapest ? "var(--accent-text)" : "var(--text-faint)" }}
                >
                  {n.cheapest ? "Cheapest" : n.type}
                </span>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* What it does */}
      <section className="relative z-10 py-14 px-6">
        <div className="max-w-6xl mx-auto">
          <div className="text-center mb-12">
            <p className="kicker mb-3">What it does</p>
            <h2
              className="text-[20px] sm:text-[32px] font-bold mb-3"
              style={{ color: "var(--text-bright)" }}
            >
              Everything in one place
            </h2>
            <p className="text-[16px]" style={{ color: "var(--text-secondary)" }}>
              A daily routine that is quick to finish and easy to keep.
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            {features.map((f) => {
              const Icon = f.icon;
              return (
                <div key={f.title} className="surface p-6">
                  <span
                    className="inline-flex items-center justify-center w-10 h-10 rounded-[12px] mb-5"
                    style={{
                      background: "var(--bg-subtle)",
                      border: "1px solid var(--border-default)",
                      color: "var(--text-secondary)",
                    }}
                  >
                    <Icon className="w-5 h-5" strokeWidth={1.75} />
                  </span>
                  <h3
                    className="font-bold text-[16px] mb-2"
                    style={{ color: "var(--text-bright)" }}
                  >
                    {f.title}
                  </h3>
                  <p
                    className="text-[14px] leading-relaxed"
                    style={{ color: "var(--text-secondary)" }}
                  >
                    {f.desc}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Badge ladder — Bronze to Legend, in order.
          Thresholds are the contract's (contracts/SoulboundStreak.sol
          _tierFor): Bronze from a 1-day streak, Silver 7, Gold 30,
          Diamond 100, Legend 365. Mint needs all three missions done
          on the day. */}
      <section className="relative z-10 py-14 px-6" aria-label="Badge ladder">
        <div className="max-w-6xl mx-auto">
          <div className="text-center mb-8">
            <p className="kicker mb-3">Soulbound badges</p>
            <h2
              className="text-[20px] sm:text-[32px] font-bold mb-3"
              style={{ color: "var(--text-bright)" }}
            >
              Bronze to Legend
            </h2>
            <p className="text-[16px]" style={{ color: "var(--text-secondary)" }}>
              One full day mints Bronze. Keep the streak and climb — Silver
              at 7 days, Gold at 30, Diamond at 100, Legend at 365. Badges are
              soulbound, so they stay with your wallet.
            </p>
          </div>
          <ol className="grid grid-cols-2 gap-3 sm:grid-cols-5 sm:gap-4">
            {badgeTiers.map((b) => (
              <li key={b.name} className="surface p-4 text-center">
                <span
                  className="badge-tier-dot"
                  data-active={b.active}
                  style={{ background: b.dot }}
                  aria-hidden
                />
                <span className="block font-bold text-[14px]" style={{ color: "var(--text-bright)" }}>
                  {b.name}
                </span>
                <span className="mt-1 block text-[12px]" style={{ color: "var(--text-tertiary)" }}>
                  {b.note}
                </span>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* How it works */}
      <section id="how" className="relative z-10 py-14 px-6">
        <div className="max-w-4xl mx-auto">
          <div className="text-center mb-12">
            <p className="kicker mb-3">How it works</p>
            <h2
              className="text-[20px] sm:text-[32px] font-bold"
              style={{ color: "var(--text-bright)" }}
            >
              Three steps, every day
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {steps.map((s, i) => {
              const Icon = s.icon;
              return (
                <div key={s.title} className="surface p-6 text-left">
                  <div className="flex items-center justify-between mb-5">
                    <span
                      className="inline-flex items-center justify-center w-10 h-10 rounded-[12px]"
                      style={{
                        background: "var(--bg-subtle)",
                        border: "1px solid var(--border-default)",
                        color: "var(--text-secondary)",
                      }}
                    >
                      <Icon className="w-5 h-5" strokeWidth={1.75} />
                    </span>
                    <span className="kicker">0{i + 1}</span>
                  </div>
                  <h3
                    className="font-bold text-[16px] mb-1.5"
                    style={{ color: "var(--text-bright)" }}
                  >
                    {s.title}
                  </h3>
                  <p
                    className="text-[14px] leading-relaxed"
                    style={{ color: "var(--text-secondary)" }}
                  >
                    {s.desc}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="relative z-10 py-16 px-6">
        <div className="max-w-3xl mx-auto text-center surface rounded-[24px] p-10 sm:p-14">
          <h2
            className="text-[20px] sm:text-[32px] font-bold mb-4"
            style={{ color: "var(--text-bright)" }}
          >
            Ready to start your streak?
          </h2>
          <p className="text-[16px] mb-8" style={{ color: "var(--text-secondary)" }}>
            Connect your wallet and finish today&apos;s rituals in under a minute.
          </p>
          <Link href="/dashboard" className="btn-primary">
            Open the app
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>
      </section>

      {/* Footer */}
      <footer className="relative z-10 py-8 px-6">
        <div
          className="max-w-6xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-4 pt-6"
          style={{ borderTop: "1px solid var(--border-default)" }}
        >
          <div className="flex items-center gap-2">
            <Image src="/logo.svg" alt="DGDreams" width={20} height={20} />
            <span className="text-[12px]" style={{ color: "var(--text-tertiary)" }}>
              DGDreams — a quiet habit, on chain.
            </span>
          </div>
          <div
            className="flex items-center gap-4 text-[12px] flex-wrap justify-center"
            style={{ color: "var(--text-tertiary)" }}
          >
            <a
              href="https://x.com/DGDreamsapp"
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-[var(--text-secondary)] transition-colors"
            >
              X / Twitter
            </a>
            <a
              href="https://bamboo.dgdreams.space"
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-[var(--text-secondary)] transition-colors"
            >
              BambooDrop
            </a>
            <Link href="/terms" className="hover:text-[var(--text-secondary)] transition-colors">
              Terms
            </Link>
            <Link href="/license" className="hover:text-[var(--text-secondary)] transition-colors">
              License
            </Link>
            <Link href="/faq" className="hover:text-[var(--text-secondary)] transition-colors">
              FAQ
            </Link>
            <a
              href="https://github.com/elileyla/dgdreams.space"
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-[var(--text-secondary)] transition-colors"
            >
              GitHub
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}
