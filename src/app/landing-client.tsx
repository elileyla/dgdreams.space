"use client";

import { useState } from "react";
import Link from "next/link";
import Image from "next/image";
import SiteHeader from "@/components/site/SiteHeader";
import Dreamy from "@/components/ritual/Dreamy";
import { ALL_NETWORKS, NETWORK_COUNT, NIKBASE_CONTRACTS } from "@/config/chains";
import { BADGE_TIERS } from "@/lib/soulbound";
import { MISSIONS, type MissionId } from "@/lib/ritual";
import { ArrowRight, CalendarCheck, Crown, Gem, Moon, Orbit, Sun, Trophy } from "lucide-react";

const icons = { checkIn: CalendarCheck, gm: Sun, gn: Moon };
const liveCount = ALL_NETWORKS.filter(n => NIKBASE_CONTRACTS[n.id]).length;

const badgeArt = {
  Bronze: { icon: Orbit, color: "#e49a68" },
  Silver: { icon: Moon, color: "#c5d3e6" },
  Gold: { icon: Sun, color: "#f4ca58" },
  Diamond: { icon: Gem, color: "#7ad7ff" },
  Legend: { icon: Crown, color: "var(--accent)" },
} as const;

export default function LandingPage() {
  const [choice, setChoice] = useState<MissionId>("checkIn");
  const [expanded, setExpanded] = useState(false);
  return (
    <div className="lite-home">
      <SiteHeader />
      <main>
        <section className="lite-intro">
          <div>
            <p className="kicker">DGDreams / Daily missions</p>
            <h1>Build your<br/><span>on-chain streak.</span></h1>
            <p className="intro-copy">
              Pick a network, check in and say GM or GN. Come back tomorrow to keep your streak going.
            </p>
            <div className="flex flex-wrap gap-3 items-center">
              <Link prefetch={false} href="/dashboard" className="btn-primary">
                Open dashboard <ArrowRight size={17} />
              </Link>
              <a href="#networks" className="btn-ghost">Explore networks</a>
            </div>
            <p className="mt-5 text-[14px]" style={{color:"var(--text-secondary)"}}>
              Each mission requires a wallet confirmation and network gas.
            </p>
          </div>
          <div className="mission-sheet" id="how">
            <div className="guide-head">
              <Dreamy mode={choice} />
              <div>
                <p className="kicker">Dreamy / Mission guide</p>
                <h2>Plan your day</h2>
                <p aria-live="polite">
                  {choice === "checkIn" && "Choose a network and check in to start your daily routine."}
                  {choice === "gm" && "Say good morning on your selected network with a GM transaction."}
                  {choice === "gn" && "Sign off with a GN transaction before the next UTC reset."}
                </p>
              </div>
            </div>
            <div role="group" aria-label="Explore daily missions">
              {MISSIONS.map(m => {
                const Icon = icons[m.id];
                return (
                  <button type="button" key={m.id} className="mission-line" data-id={m.id}
                    aria-pressed={choice === m.id} onClick={() => setChoice(m.id)}>
                    <Icon size={20} aria-hidden />
                    <strong>{m.label}</strong>
                    <span>{m.blurb}</span>
                    <i aria-hidden />
                  </button>
                );
              })}
            </div>
            <div className="sheet-note">
              <span>Resets at 00:00 UTC</span>
              <a href="#badges">Badge guide ↗</a>
            </div>
          </div>
        </section>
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
            {liveCount} of {NETWORK_COUNT} networks support daily missions. Gas fees vary.
          </p>

          <ul id="network-list" className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
            {(expanded ? ALL_NETWORKS : ALL_NETWORKS.slice(0, 4)).map((n) => (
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
                <span className="ml-auto shrink-0 text-[12px]">
                  {!NIKBASE_CONTRACTS[n.id] ? "No missions" : n.isTestnet ? "Testnet" : "Mainnet"}
                </span>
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
              Complete all three missions in one UTC day on a badge-enabled network to mint
              your first badge. Keep your streak going to upgrade it.
            </p>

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

      </main>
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
            <Link prefetch={false} href="/terms" className="hover:text-[var(--text-secondary)] transition-colors">
              Terms
            </Link>
            <Link prefetch={false} href="/license" className="hover:text-[var(--text-secondary)] transition-colors">
              License
            </Link>
            <Link prefetch={false} href="/faq" className="hover:text-[var(--text-secondary)] transition-colors">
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
          {NETWORK_COUNT} networks · 3 daily missions · Resets 00:00 UTC
        </p>
      </footer>
    </div>
  );
}
