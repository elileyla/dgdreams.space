"use client";

import { useMemo } from "react";
import { useAccount } from "wagmi";

import AppShell from "@/components/shell/AppShell";
import TodayHero from "@/components/ritual/TodayHero";
import FiveInOne from "@/components/FiveInOne";
import NetworkStatusCard from "@/components/ritual/NetworkStatusCard";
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
 * the one place for the daily loop — hero, networks, runner, badge,
 * rank. The runner's skip list comes from the same probe as the hero
 * (chain-qualified "<chainId>:<taskId>" ids), and finishing a run
 * re-probes so the hero's counts move with it.
 */
export default function DashboardPage() {
  const { isConnected } = useAccount();
  const { network, account, doneIds, refresh } = useRitual();

  const doneTaskIds = useMemo(() => {
    if (!network) return undefined;
    return new Set([...doneIds].map((id) => `${network.id}:${id}`));
  }, [network, doneIds]);

  return (
    <AppShell>
      <div className="space-y-4 sm:space-y-6">
        <TodayHero />

        <FiveInOne
          network={network}
          isConnected={isConnected}
          account={account}
          doneTaskIds={doneTaskIds}
          onFinished={() => void refresh()}
        />

        <BentoGrid>
          {/* the network strip spans the full width — it is a strip, not a card */}
          <div className="md:col-span-2 xl:col-span-3">
            <NetworkStatusCard />
          </div>
          <BadgeCard />
          <RankCard />
        </BentoGrid>
      </div>
    </AppShell>
  );
}
