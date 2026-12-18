"use client";

import { useState } from "react";
import ChainOrbit from "@/components/landing/ChainOrbit";
import Link from "next/link";
import Image from "next/image";
import SiteHeader from "@/components/site/SiteHeader";
import {
  ALL_NETWORKS,
  CHEAPEST_CHAIN_IDS,
  NETWORK_COUNT,
} from "@/config/chains";
import { BADGE_TIERS } from "@/lib/soulbound";
import StreakPreview from "@/components/landing/StreakPreview";
import {
  Orbit,
  Moon,
  Sun,
  Gem,
  Crown,
  Globe,
  Flame,
  ArrowRight,
  CheckCircle2,
  ChevronRight,
  Rocket,
  Trophy,
  Wallet,
} from "lucide-react";

/* -------------------------------------------------------------
   The hero is plain HTML on purpose. The old hero used
   framer-motion `initial={{ opacity: 0 }}` above the fold, and
   the motion features load lazily, so the first paint was an
   empty black page until the animation engine arrived. Nothing
   above the fold animates in now: the headline, stats and
   preview render with the server HTML.
   ------------------------------------------------------------- */

const features = [
  {
    icon: Globe,
    title: `${NETWORK_COUNT} networks, one place`,
    desc: "Run the same daily rituals on Ethereum, Base, Arbitrum, BNB Chain, GenLayer and more without switching apps.",
    detail: "15 mainnet + 6 testnet — one wallet, no switching apps.",
    href: "#networks",
    link: "View networks",
  },
  {
    icon: Flame,
    title: "Streaks that pay off",
    desc: "Keep a daily streak. Finish all three missions in a day to mint a soulbound badge — Bronze from day one — that climbs to Legend as the streak grows.",
    detail: "Bronze day 1 · Silver 7 · Gold 30 · Diamond 100 · Legend 365",
    href: "#badges",
    link: "See the badge ladder",
  },
  {
    icon: Rocket,
    title: "6-in-1 runner",
    desc: "Check-in, GM and GN plus three deploys in one click — about 69% less gas than running them separately.",
    detail: "3 missions + 3 deploys, signed one after another.",
    href: "/dashboard",
    link: "Open the ritual",
  },
];

const badgeArt = {
  Bronze: { icon: Orbit, color: "#e49a68" },
  Silver: { icon: Moon, color: "#c5d3e6" },
  Gold: { icon: Sun, color: "#f4ca58" },
  Diamond: { icon: Gem, color: "#7ad7ff" },
  Legend: { icon: Crown, color: "var(--accent)" },
} as const;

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
    desc: "Build your streak, mint your badge, keep it alive.",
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

/* A short neon hairline under a section heading: lime → mint → clear. */
function NeonRule({ className = "" }: { className?: string }) {
  return (
    <div
      aria-hidden
      className={`mx-auto mt-5 h-px w-24 ${className}`}
      style={{
        background:
          "linear-gradient(90deg, transparent, var(--accent), var(--mint), transparent)",
      }}
    />
  );
}

export default function LandingPage() {
  const [expanded, setExpanded] = useState(false);
  return (
    <div
      className="min-h-screen relative overflow-x-clip"
      style={{ background: "var(--bg-base)" }}
    >
      <SiteHeader />

      <section className="relative z-10 px-5 pt-10 sm:pt-14 pb-10">
        <div className="relative mx-auto grid max-w-[1240px] items-center gap-10 lg:grid-cols-[1.05fr_0.95fr]">
          <div className="flex flex-col items-center text-center lg:items-start lg:text-left">
            <span
              className="inline-flex items-center gap-2 pl-2 pr-4 py-1.5 rounded-full text-[14px] font-medium"
              style={{
                background: "var(--bg-card)",
                border: "1px solid var(--border-strong)",
                color: "var(--text-secondary)",
                boxShadow: "0 0 20px rgba(198, 242, 78, 0.12)",
              }}
            >
              <span
                className="inline-flex items-center justify-center w-5 h-5 rounded-full"
                style={{
                  background: "var(--accent)",
                  color: "var(--accent-contrast)",
                  boxShadow: "0 0 12px rgba(198, 242, 78, 0.7)",
                }}
              >
                <span className="w-1.5 h-1.5 rounded-full bg-[var(--accent-contrast)]" />
              </span>
              A minute a day, on chain
            </span>

            <h1 className="mt-7 mb-6 text-[clamp(2.4rem,6vw,5rem)] font-extrabold leading-[1.04] tracking-[-0.05em]" style={{ color: "var(--text-bright)" }}>
              One wallet.<br />
              {NETWORK_COUNT} chains.<br />
              <span style={{ color: "var(--accent-text)" }}>One daily ritual.</span>
            </h1>
            <p className="text-[16px] sm:text-[20px] max-w-lg mb-8 leading-relaxed" style={{ color: "var(--text-secondary)" }}>
              Check in, say GM and GN, and build your streak to unlock soulbound badges.
            </p>

            <div className="flex flex-col sm:flex-row flex-wrap items-center gap-3">
              <Link href="/dashboard" className="btn-primary w-full sm:w-auto">
                Start your streak
                <ArrowRight className="w-4 h-4" />
              </Link>
              <a href="#how" className="btn-ghost w-full sm:w-auto">
                How it works
              </a>
            </div>
            <p
              className="mt-4 text-[14px]"
              style={{ color: "var(--text-secondary)" }}
            >
              Free to use — you only pay network gas. No account, no email.
              Just a wallet.
            </p>

          </div>
          <ChainOrbit />
        </div>
      </section>

      {/* How it works */}
      <section id="how" className="scroll-mt-14 relative z-10 py-14 px-6">
        <div className="max-w-6xl mx-auto">
          <div className="text-center mb-12">
            <p className="kicker mb-3">How it works</p>
            <h2
              className="text-[20px] sm:text-[32px] font-bold"
              style={{ color: "var(--text-bright)" }}
            >
              Three steps, every day
            </h2>
            <NeonRule />
          </div>

          <div className="grid items-center justify-items-center gap-8 lg:grid-cols-2">
          <div className="grid gap-3 w-full">
            {steps.map((s, i) => {
              const Icon = s.icon;
              return (
                <div key={s.title} className="surface p-5 text-left">
                  <div className="flex items-center justify-between mb-2">
                    <span
                      className="inline-flex items-center justify-center w-10 h-10 rounded-[12px]"
                      style={{
                        background: "var(--bg-subtle)",
                        border: "1px solid var(--border-strong)",
                        color: "var(--accent-text)",
                      }}
                    >
                      <Icon className="w-5 h-5" strokeWidth={1.75} />
                    </span>
                    <span
                      className="font-mono text-[13px] font-semibold"
                      style={{ color: "var(--mint)" }}
                    >
                      0{i + 1}
                    </span>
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
          <StreakPreview />
          </div>
        </div>
      </section>

      {/* The networks — an informative grid, not a static strip.
          Each chip leads with the project's real logo (24px, from
          public/logos/ via ALL_NETWORKS), then the name, Mainnet/Testnet,
          and the mint "Cheapest" pill on Arbitrum + OP only. */}
      <section id="networks" className="scroll-mt-14 relative z-10 py-14 px-6">
        <div className="max-w-[1240px] mx-auto">
          <p className="kicker text-center mb-2">Runs on</p>
          <h2
            className="text-center text-[20px] sm:text-[32px] font-bold mb-3"
            style={{ color: "var(--text-bright)" }}
          >
            Choose your network
          </h2>
          <p className="text-center text-[14px] mb-8" style={{ color: "var(--text-secondary)" }}>
            Compare networks in the dashboard. Gas costs vary with demand.
          </p>
          <NeonRule className="mb-8" />
          <ul id="network-list" className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
            {(expanded ? networks : networks.slice(0, 4)).map((n) => (
              <li
                key={n.name}
                className="surface flex items-center gap-2.5 px-3 py-3 text-[14px] font-medium min-w-0 transition-colors hover:border-[var(--border-hover)]"
                style={{ color: "var(--text-secondary)" }}
                title={n.name}
              >
                {n.logo ? (
                  <Image
                    src={n.logo}
                    alt={`${n.name} logo`}
                    width={24}
                    height={24}
                    // Both dimensions pinned so a non-square intrinsic ratio
                    // (GenLayer's viewBox is 97.76 x 91.93) can never trip
                    // next/image's "width or height modified" layout warning.
                    // The real project logo leads the chip at 24px; the old
                    // coloured dot is gone — the logo is the identifier.
                    className="shrink-0 rounded-full"
                    style={{ objectFit: "contain", width: "24px", height: "24px" }}
                    onError={(e) => {
                      (e.target as HTMLImageElement).style.display = "none";
                    }}
                  />
                ) : null}
                <span className="truncate">{n.name}</span>
                {n.cheapest ? (
                  <span className="badge-mint ml-auto shrink-0">Low gas</span>
                ) : (
                  <span
                    className="ml-auto shrink-0 text-[12px]"
                    style={{ color: "var(--text-faint)" }}
                  >
                    {n.type}
                  </span>
                )}
              </li>
            ))}
          </ul>
          <div className="mt-6 text-center">
            <button type="button" className="btn-ghost" aria-controls="network-list"
              aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
              {expanded ? "Show fewer networks" : `View all ${NETWORK_COUNT} networks`}
            </button>
          </div>
        </div>
      </section>

      {/* What it does */}
      <section className="relative z-10 py-14 px-6">
        <div className="max-w-[1240px] mx-auto">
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
            <NeonRule />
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
                      border: "1px solid var(--border-strong)",
                      color: "var(--accent-text)",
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
                  <p
                    className="mt-3 font-mono text-[12px]"
                    style={{ color: "var(--text-tertiary)" }}
                  >
                    {f.detail}
                  </p>
                  <p className="mt-4">
                    <a
                      href={f.href}
                      className="inline-flex items-center gap-1 text-[13px] font-medium"
                      style={{ color: "var(--mint)" }}
                    >
                      {f.link}
                      <ChevronRight className="w-4 h-4" />
                    </a>
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      <section id="badges" className="scroll-mt-20 relative z-10 py-14 px-6" aria-label="Badge ladder">
        <div className="max-w-[1240px] mx-auto">
          <div className="text-center mb-8">
            <p className="kicker mb-3">Soulbound badges</p>
            <h2
              className="text-[20px] sm:text-[32px] font-bold mb-3"
              style={{ color: "var(--text-bright)" }}
            >
              Bronze to Legend
            </h2>
            <p className="text-[16px]" style={{ color: "var(--text-secondary)" }}>
              Complete Check-in, GM and GN on a supported network to mint
              your first badge. Keep your streak going to upgrade it.
            </p>
            <NeonRule />
          </div>
          <ol className="grid grid-cols-2 gap-3 md:grid-cols-5 sm:gap-4">
            {BADGE_TIERS.map(({ label, threshold }) => {
              const { icon: Icon, color } = badgeArt[label as keyof typeof badgeArt]
                ?? { icon: Trophy, color: "var(--accent)" };
              return (
                <li
                  key={label}
                  className="surface py-6 px-2 text-center last:odd:col-span-2 md:last:odd:col-span-1"
                >
                  <span className="tier-medallion" style={{ color }} aria-hidden>
                    <Icon size={34} strokeWidth={1.6} />
                  </span>
                  <span className="block font-bold text-[16px]" style={{ color: "var(--text-bright)" }}>
                    {label}
                  </span>
                  <span className="mt-1 block font-mono text-[14px]" style={{ color: "var(--text-secondary)" }}>
                    Day {threshold}
                  </span>
                </li>
              );
            })}
          </ol>
          <p className="mt-6 text-center text-[14px]" style={{ color: "var(--text-secondary)" }}>
            Each badge is soulbound, so it stays with the wallet that minted it.
          </p>
        </div>
      </section>

      {/* CTA */}
      <section className="relative z-10 py-16 px-6">
        <div
          className="max-w-3xl mx-auto text-center surface rounded-[24px] p-10 sm:p-14"
          style={{ boxShadow: "var(--shadow-glow)" }}
        >
          <p className="kicker mb-3">One minute a day</p>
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
            Open the dashboard
            <ArrowRight className="w-4 h-4" />
          </Link>
          <p
            className="mt-6 font-mono text-[12px]"
            style={{ color: "var(--text-tertiary)" }}
          >
            {NETWORK_COUNT} networks · 15 daily actions · No account, no email.
            Just a wallet.
          </p>
        </div>
      </section>

      {/* Footer banner — wide brand art above the footer. Its dark
          edges blend into the page background, so no card, border or
          rounded corners, and no copy on top of it. */}
      <section className="relative z-10 px-6">
        <div className="max-w-[1240px] mx-auto">
          <Image
            src="/footer-banner.webp"
            alt="DGDreams"
            width={2352}
            height={1008}
            style={{ width: "100%", height: "auto" }}
          />
        </div>
      </section>

      {/* Footer */}
      <footer className="relative z-10 py-8 px-6">
        <div
          className="max-w-[1240px] mx-auto flex flex-col sm:flex-row items-center justify-between gap-4 pt-6"
          style={{ borderTop: "1px solid var(--border-default)" }}
        >
          <div className="flex items-center gap-2">
            <Image src="/logo-mark.png" alt="DGDreams" width={24} height={24} />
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
        <p
          className="max-w-[1240px] mx-auto mt-4 text-center font-mono text-[11px]"
          style={{ color: "var(--text-faint)" }}
        >
          {NETWORK_COUNT} networks · 15 daily actions · Resets 00:00 UTC
        </p>
      </footer>
    </div>
  );
}
