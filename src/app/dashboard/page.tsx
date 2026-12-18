"use client";

import { useMemo } from "react";
import { useAccount } from "wagmi";

import AppShell from "@/components/shell/AppShell";
import TodayHero from "@/components/ritual/TodayHero";
import FiveInOne from "@/components/FiveInOne";
import NetworkStatusCard from "@/components/ritual/NetworkStatusCard";
import SolanaNetworkCard from "@/components/ritual/SolanaNetworkCard";
import BadgeCard from "@/components/ritual/BadgeCard";
import RankCard from "@/components/ritual/RankCard";
import { BentoGrid } from "@/components/ui/Bento";
import { useRitual } from "@/hooks/useRitual";

/**
 * Today.
 *
 * One hero, then the run that does all six in one press, then a small
 * grid of consequences. The old page had a status header, four stat
 * cards, a chain grid, a rotating cube, a 2048 card and a terminal
 * status bar — fourteen competing things for a job that takes sixty
 * seconds.
 *
 * The 6-in-1 runner lives here now: /app is gone, so the dashboard is
 * the one place for the daily loop — hero, networks right below the
 * hero's points line, runner, badge, rank. The runner's skip list comes
 * from the same probe as the hero
 * (chain-qualified "<chainId>:<taskId>" ids), and finishing a run
 * re-probes so the hero's counts move with it.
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

function DashboardBody() {
  const { isConnected } = useAccount();
  const { network, account, doneIds, refresh } = useRitual();

  const doneTaskIds = useMemo(() => {
    if (!network) return undefined;
    return new Set([...doneIds].map((id) => `${network.id}:${id}`));
  }, [network, doneIds]);

  return (
    <div className="space-y-4 sm:space-y-6">
        <TodayHero />

        {/* the network strip sits right below the hero's points line */}
        <NetworkStatusCard />

        {/* Solana (devnet, wallet-only slice) sits below the EVM networks,
            above the runner — order: hero, networks, Solana, run, badge/rank */}
        <SolanaNetworkCard />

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
  );
}
