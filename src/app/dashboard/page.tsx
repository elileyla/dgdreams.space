"use client";

import dynamic from "next/dynamic";
import { useMemo, useState } from "react";
import { useAccount } from "wagmi";

import AppShell from "@/components/shell/AppShell";
import TodayHero from "@/components/ritual/TodayHero";

import NetworkStatusCard from "@/components/ritual/NetworkStatusCard";
import BadgeCard from "@/components/ritual/BadgeCard";
import RankCard from "@/components/ritual/RankCard";
import { MISSIONS, markDayComplete } from "@/lib/ritual";
import { utcDayKey } from "@/lib/utcDay";
import { useRitual } from "@/hooks/useRitual";

const FiveInOne = dynamic(() => import("@/components/FiveInOne"), {
  loading: () => <p role="status">Loading batch tools…</p>,
});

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
  const [loadBatch, setLoadBatch] = useState(false);
  const { isConnected } = useAccount();
  const { network, account, doneIds, refresh } = useRitual();

  const doneTaskIds = useMemo(() => {
    if (!network) return undefined;
    return new Set([...doneIds].map((id) => `${network.id}:${id}`));
  }, [network, doneIds]);

  return (
    <div className="space-y-4 sm:space-y-6">
        <TodayHero />

        <NetworkStatusCard />

        <details className="batch-tools" onToggle={event => {
          if (event.currentTarget.open) setLoadBatch(true);
        }}>
          <summary>Batch tools · 3 missions + 3 deployments</summary>
          {loadBatch && <FiveInOne
          network={network}
          isConnected={isConnected}
          account={account}
          doneTaskIds={doneTaskIds}
          onFinished={results => {
            if (results.some(r => r.status === "done" && MISSIONS.some(m => m.id === r.id))) {
              markDayComplete(utcDayKey());
            }
            void refresh();
          }}
        />}
        </details>

        <div className="grid gap-4 md:grid-cols-2">
          <BadgeCard />
          <RankCard />
        </div>
      </div>
  );
}
