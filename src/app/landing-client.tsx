"use client";

import { useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { ArrowUpRight, ArrowRight, ChevronDown, Orbit } from "lucide-react";
import Planet from "@/components/universe/Planet";
import SiteHeader from "@/components/site/SiteHeader";
import { ALL_NETWORKS, NETWORK_COUNT, NIKBASE_CONTRACTS } from "@/config/chains";
import { BADGE_TIERS } from "@/lib/soulbound";
import { MISSIONS } from "@/lib/ritual";

const live = ALL_NETWORKS.filter(n => NIKBASE_CONTRACTS[n.id]);
const featured = [8453, 1, 42161, 10, 56, 130]
  .flatMap(id => live.filter(n => n.id === id));
const steps = {
  checkIn: "Choose a network and record your first check-in of the day.",
  gm: "Send a good morning message onchain when you start your day.",
  gn: "Say good night before the next daily reset at 00:00 UTC.",
};

export default function LandingPage() {
  const [focus,setFocus]=useState(featured[0]??live[0]);
  const [expanded, setExpanded] = useState(false);
  return (
    <div className="orbit-home">
      <SiteHeader />
      <main>
        <section className="orbit-hero">
          <div className="orbit-wrap orbit-stage">
            <div className="orbit-copy">
              <p className="orbit-tag"><Orbit size={17}/> DGDreams Universe · {live.length} networks</p>
              <h1>Make every<br/>day <span>onchain.</span></h1>
              <p>Check in, say GM or GN, and build a streak on your favorite chain. Collect badges as you go.</p>
              <div className="flex items-center flex-wrap gap-6">
                <Link prefetch={false} href="/dashboard" className="btn-primary">Start today <ArrowRight size={18}/></Link>
                <a className="orbit-link" href="#how">How it works <ChevronDown size={16}/></a>
              </div>
            </div>
            <div className="orbit-space">
              <i/><i/><i/>
              <Planet id={focus.id}/>
              <Image unoptimized priority src="/orbit/dreamy.webp" width={840} height={840} alt="Dreamy, the DGDreams astronaut, waving from orbit"/>
              <span>✦</span><span>✦</span>
              <small>{focus.name} / DREAMY</small>
            </div>
          </div>
        </section>
        <section className="orbit-wrap orbit-strip" id="networks" aria-label="Daily mission networks">
          <div className="u-atlas">
            <p className="orbit-tag">Planet preview</p>
            <p aria-live="polite">{focus.name} · #{focus.id} · {focus.isTestnet?"Testnet":"Mainnet"}</p>
          </div>
          <ul id="orbit-networks">
            {(expanded || !featured.length ? live : featured).map(n =>
              <li key={n.id}>
                <button aria-label={"Preview "+n.name} aria-pressed={focus.id===n.id} onClick={()=>setFocus(n)}>
                  <Planet id={n.id}/>{n.name}
                </button></li>
            )}
          </ul>
          <button type="button" className="orbit-link" aria-expanded={expanded} aria-controls="orbit-networks"
            onClick={() => setExpanded(!expanded)}>{expanded ? "Show fewer" : "All " + live.length + " networks"} <ChevronDown size={16}/></button>
        </section>
        <section className="orbit-wrap orbit-block" id="how">
          <p className="orbit-tag">01 / Daily missions</p>
          <h2>Three ways to show up.</h2>
          <div className="orbit-grid">
            {MISSIONS.map((m,i) =>
              <article key={m.id} data-kind={m.id}>
                <span>0{i+1}</span>
                <Image unoptimized src={"/orbit/"+m.id+".webp"} alt="" width={190} height={190}/>
                <h3>{m.label}</h3>
                <p>{steps[m.id]}</p>
              </article>
            )}
          </div>
          <p className="mt-5 text-sm">Each mission is a separate transaction. Review the network fee in your wallet before confirming.</p>
        </section>
        <section className="orbit-wrap orbit-block" id="badges">
          <p className="orbit-tag">02 / Streak badges</p>
          <h2>Mark your milestones.</h2>
          <p>On supported networks, mint a badge that stays with your wallet.</p>
          <ol>{BADGE_TIERS.map(t => <li key={t.label}>Day {t.threshold}<strong>{t.label}</strong></li>)}</ol>
          <Link prefetch={false} className="orbit-link" href="/gallery">Explore the gallery <ArrowUpRight size={16}/></Link>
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
