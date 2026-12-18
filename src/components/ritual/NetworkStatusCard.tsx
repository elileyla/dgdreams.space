"use client";

import { useState } from "react";
import { Globe, Loader2 } from "lucide-react";

import { BentoCard } from "@/components/ui/Bento";
import { NetworkMark } from "@/components/ritual/NetworkPicker";
import { useActiveNetwork } from "@/lib/activeNetwork";
import {
  ALL_NETWORKS,
  NIKBASE_CONTRACTS,
  CHEAPEST_CHAIN_IDS,
  type NetworkConfig,
} from "@/config/chains";

const ALL: NetworkConfig[] = ALL_NETWORKS;

const filters = ["Live", "All", "Mainnet", "Testnet", "Low gas"] as const;

export default function NetworkStatusCard() {
  const { activeChainId, selectNetwork, switching } = useActiveNetwork();
  const [filter, setFilter] = useState<typeof filters[number]>("Live");
  const [query, setQuery] = useState("");
  const shown = ALL.filter(n => {
    const matches = [n.name, n.shortName, String(n.id)].some(value =>
      value.toLowerCase().includes(query.trim().toLowerCase()));
    if (!matches) return false;
    switch (filter) {
      case "Live": return !!NIKBASE_CONTRACTS[n.id];
      case "Mainnet": return !n.isTestnet;
      case "Testnet": return n.isTestnet;
      case "Low gas": return CHEAPEST_CHAIN_IDS.has(n.id);
      case "All": return true;
    }
  });
  const active = ALL.find((n) => n.id === activeChainId);

  return (
    <BentoCard
      title="Networks"
      icon={<Globe className="w-4 h-4" strokeWidth={1.75} />}
      action={<span className="text-[12px]" role="status">{shown.length} of {ALL.length}</span>}
    >
      <p className="text-[14px] mb-4" style={{ color: "var(--text-secondary)" }}>
        {active && <strong>{active.name} selected. </strong>}
        Choose a network to switch your wallet. Live networks support daily missions.
      </p>
      <input type="search" className="network-search" placeholder="Search by name, symbol or chain ID"
        aria-label="Search networks" value={query} onChange={e => setQuery(e.target.value)} />
      <div className="network-filters" role="group" aria-label="Network type">
        {filters.map(f => (
          <button type="button" key={f} aria-pressed={filter === f} onClick={() => setFilter(f)}>
            {f}
          </button>
        ))}
      </div>
      {!shown.length && (
        <button type="button" className="btn-ghost" onClick={() => {setQuery(""); setFilter("All");}}>
          No matches · Clear filters
        </button>
      )}
      <ul className="chain-grid" aria-label="Pick a network">
        {shown.map((n) => {
          const isActive = n.id === activeChainId;
          const hasContract = !!NIKBASE_CONTRACTS[n.id];
          const isSwitching = switching && isActive;

          return (
            <li key={n.id}>
              <button
                type="button"
                onClick={() => selectNetwork(n.id, { promptConnect: false })}
                disabled={switching}
                aria-pressed={isActive}
                title={
                  hasContract
                    ? `Switch to ${n.name}`
                    : `${n.name} — no NikBase contract yet`
                }
                className="chain-choice"
                style={{
                  background: isActive ? "var(--accent-muted)" : "transparent",
                  border: `1px solid ${
                    isActive
                      ? "color-mix(in srgb, var(--accent) 40%, transparent)"
                      : "var(--border-default)"
                  }`,
                  color: isActive ? "var(--text-bright)" : "var(--text-secondary)",
                  fontWeight: isActive ? 600 : 500,
                }}
              >
                {isSwitching ? (
                  <span className="w-6 h-6 flex items-center justify-center flex-shrink-0">
                    <Loader2
                      className="w-4 h-4 animate-spin"
                      style={{ color: "var(--text-secondary)" }}
                    />
                  </span>
                ) : (
                  <NetworkMark network={n} size={24} />
                )}

                <span className="min-w-0">
                  <span className="block truncate">{n.name}</span>
                  <small>{!hasContract ? "No missions" : n.isTestnet ? "Testnet" : "Mainnet"}</small>
                </span>
                {isActive && <span className="ml-auto" aria-hidden>✓</span>}
              </button>
            </li>
          );
        })}
      </ul>
    </BentoCard>
  );
}
