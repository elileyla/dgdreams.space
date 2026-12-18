"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { useAccount } from "wagmi";
import { Orbit, Sunrise } from "lucide-react";

import AppShell from "@/components/shell/AppShell";
import TodayHero from "@/components/ritual/TodayHero";
import FiveInOne from "@/components/FiveInOne";
import NetworkStatusCard from "@/components/ritual/NetworkStatusCard";
import BadgeCard from "@/components/ritual/BadgeCard";
import RankCard from "@/components/ritual/RankCard";
import { BentoGrid } from "@/components/ui/Bento";
import { useRitual } from "@/hooks/useRitual";

/**
 * The Solana stack (card + wallet-adapter bridge, which pulls in
 * @solana/web3.js) is lazy-loaded and only mounted after the Non-EVM tab
 * is first opened — an EVM-only visit never downloads, parses, or runs
 * it. Once opened it stays mounted (hidden panels below), so the wallet
 * connection and card state survive tab switches.
 */
const SolanaNetworkCard = dynamic(
  () => import("@/components/ritual/SolanaNetworkCard"),
  {
    ssr: false,
    loading: () => (
      <section
        className="rounded-[20px] border px-5 py-8 text-[13px]"
        style={{
          background: "var(--bg-card)",
          borderColor: "var(--border-default)",
          color: "var(--text-faint)",
        }}
        aria-label="Solana, loading"
      >
        Loading Solana…
      </section>
    ),
  }
);
const SolanaWalletBridge = dynamic(
  () => import("@/components/solana/SolanaWalletBridge"),
  { ssr: false }
);

/**
 * Today, in two tabs.
 *
 * "Today" is the EVM daily loop exactly as it was: hero, networks right
 * below the hero's points line, the 6-in-1 runner, badge, rank. The
 * runner's skip list comes from the same probe as the hero
 * (chain-qualified "<chainId>:<taskId>" ids), and finishing a run
 * re-probes so the hero's counts move with it.
 *
 * "Non-EVM" is where ecosystems that don't speak EVM live — Solana on
 * devnet today, TON next. Each keeps its own wallet connection and its
 * own streak account, so they get their own room instead of crowding
 * the EVM loop. The active tab syncs to ?tab=nonevm so it is linkable
 * and survives a refresh; the default (no param) is Today.
 */
export default function DashboardPage() {
  // NB: ActiveNetworkProvider lives *inside* AppShell. The hook below must
  // therefore run in a child of AppShell — calling useRitual() here (the
  // parent) reads the no-provider fallback (Base) and the 6-in-1 runner never
  // follows the network picked in the Networks strip.
  return (
    <AppShell>
      <DashboardBody />
    </AppShell>
  );
}

type DashboardTab = "today" | "nonevm";

const TABS: {
  id: DashboardTab;
  label: string;
  icon: typeof Sunrise;
  hint?: string;
}[] = [
  { id: "today", label: "Today", icon: Sunrise },
  { id: "nonevm", label: "Non-EVM", icon: Orbit, hint: "devnet" },
];

function tabFromUrl(): DashboardTab {
  if (typeof window === "undefined") return "today";
  return new URLSearchParams(window.location.search).get("tab") === "nonevm"
    ? "nonevm"
    : "today";
}

function DashboardBody() {
  const { isConnected } = useAccount();
  const { network, account, doneIds, refresh } = useRitual();
  const [tab, setTab] = useState<DashboardTab>("today");
  // Latches true the first time Non-EVM is opened (click, keyboard, deep
  // link, or back/forward); gates mounting the Solana stack at all.
  const [nonevmOpened, setNonevmOpened] = useState(false);
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);

  // Read the tab from the URL on mount and on back/forward. Deliberately
  // not useSearchParams: this route is prerendered, and that hook would
  // force a Suspense boundary (or fail the build) for one query param.
  useEffect(() => {
    const apply = () => {
      const next = tabFromUrl();
      setTab(next);
      if (next === "nonevm") setNonevmOpened(true);
    };
    apply();
    window.addEventListener("popstate", apply);
    return () => window.removeEventListener("popstate", apply);
  }, []);

  const selectTab = useCallback((next: DashboardTab) => {
    setTab(next);
    if (next === "nonevm") setNonevmOpened(true);
    const url = new URL(window.location.href);
    if (next === "nonevm") {
      url.searchParams.set("tab", "nonevm");
    } else {
      url.searchParams.delete("tab");
    }
    window.history.replaceState(null, "", url);
  }, []);

  const onTabKeyDown = (event: React.KeyboardEvent, index: number) => {
    if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") return;
    event.preventDefault();
    const nextIndex =
      (index + (event.key === "ArrowRight" ? 1 : -1) + TABS.length) %
      TABS.length;
    selectTab(TABS[nextIndex].id);
    tabRefs.current[nextIndex]?.focus();
  };

  const doneTaskIds = useMemo(() => {
    if (!network) return undefined;
    return new Set([...doneIds].map((id) => `${network.id}:${id}`));
  }, [network, doneIds]);

  return (
    <div className="space-y-4 sm:space-y-6">
      {/* Segmented switcher: full-width on a phone so both tabs stay
          thumb-sized, auto-width from sm up. The active tab is the lime
          pill — same language as the primary buttons. */}
      <div
        role="tablist"
        aria-label="Dashboard sections"
        className="flex w-full sm:w-auto sm:inline-flex items-center gap-1 p-1 rounded-full border"
        style={{
          background: "var(--bg-card)",
          borderColor: "var(--border-default)",
        }}
      >
        {TABS.map(({ id, label, icon: Icon, hint }, index) => {
          const active = tab === id;
          return (
            <button
              key={id}
              ref={(el) => {
                tabRefs.current[index] = el;
              }}
              type="button"
              role="tab"
              id={`dashboard-tab-${id}`}
              aria-selected={active}
              aria-controls={`dashboard-panel-${id}`}
              onClick={() => selectTab(id)}
              onKeyDown={(event) => onTabKeyDown(event, index)}
              className="flex flex-1 sm:flex-none items-center justify-center gap-2 px-4 sm:px-5 py-2.5 rounded-full text-[14px] font-semibold whitespace-nowrap transition-colors"
              style={
                active
                  ? {
                      background: "var(--accent)",
                      color: "var(--accent-contrast)",
                      boxShadow: "var(--shadow-glow)",
                    }
                  : { background: "transparent", color: "var(--text-tertiary)" }
              }
            >
              <Icon className="w-4 h-4 shrink-0" strokeWidth={2} />
              {label}
              {hint ? (
                <span
                  className="text-[10px] font-semibold uppercase tracking-wide px-1.5 py-0.5 rounded-full"
                  style={
                    active
                      ? {
                          background:
                            "color-mix(in srgb, var(--accent-contrast) 14%, transparent)",
                          color: "var(--accent-contrast)",
                        }
                      : {
                          background: "var(--mint-soft)",
                          border:
                            "1px solid color-mix(in srgb, var(--mint) 40%, transparent)",
                          color: "var(--mint)",
                        }
                  }
                >
                  {hint}
                </span>
              ) : null}
            </button>
          );
        })}
      </div>

      {/* The Today panel stays mounted and toggles with `hidden`, so tab
          switches never drop EVM probe state. The Non-EVM panel mounts
          its Solana stack only on first open, then likewise stays
          mounted so the wallet connection and card snapshot survive. */}
      <div
        role="tabpanel"
        id="dashboard-panel-today"
        aria-labelledby="dashboard-tab-today"
        hidden={tab !== "today"}
        className="space-y-4 sm:space-y-6"
      >
        <TodayHero />

        {/* the network strip sits right below the hero's points line */}
        <NetworkStatusCard />

        <FiveInOne
          network={network}
          isConnected={isConnected}
          account={account}
          doneTaskIds={doneTaskIds}
          onFinished={() => void refresh()}
        />

        <BentoGrid>
          <BadgeCard />
          <RankCard />
        </BentoGrid>
      </div>

      <div
        role="tabpanel"
        id="dashboard-panel-nonevm"
        aria-labelledby="dashboard-tab-nonevm"
        hidden={tab !== "nonevm"}
        className="space-y-4 sm:space-y-6"
      >
        {nonevmOpened ? (
          <>
            <SolanaWalletBridge />
            <SolanaNetworkCard />
          </>
        ) : null}

        {/* Honest placeholder for the next ecosystem — no fake network,
            no count. TON lands here when its phase ships. */}
        <section
          className="rounded-[20px] border border-dashed px-5 py-5"
          style={{ borderColor: "var(--border-strong)" }}
          aria-label="TON, coming next"
        >
          <div className="flex flex-wrap items-center gap-3">
            <p
              className="text-[14px] font-semibold"
              style={{ color: "var(--text-secondary)" }}
            >
              TON
              <span
                className="ml-2 text-[11px] font-semibold uppercase tracking-wide px-2 py-1 rounded-full align-middle"
                style={{
                  background: "var(--cyan-soft)",
                  border:
                    "1px solid color-mix(in srgb, var(--cyan) 40%, transparent)",
                  color: "var(--cyan)",
                }}
              >
                Next
              </span>
            </p>
          </div>
          <p
            className="text-[13px] mt-2 leading-relaxed"
            style={{ color: "var(--text-faint)" }}
          >
            The next ecosystem lands here — same Check-in, GM and GN ritual,
            its own wallet and streak. Solana is first; TON follows.
          </p>
        </section>
      </div>
    </div>
  );
}
