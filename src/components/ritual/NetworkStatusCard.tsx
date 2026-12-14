"use client";

import { useEffect, useRef, useState } from "react";
import Planet from "../universe/Planet";
import { Globe, Loader2, Star } from "lucide-react";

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

const filters = ["Live", "Favorites", "All", "Mainnet", "Testnet", "Low gas"] as const;

export default function NetworkStatusCard() {
  const { activeChainId, selectNetwork, switching } = useActiveNetwork();
  const [filter, setFilter] = useState<typeof filters[number]>("Live");
  const [query, setQuery] = useState("");
  const [planets,setPlanets]=useState(true);
  const search = useRef<HTMLInputElement>(null);
  const [favorites, setFavorites] = useState<number[]>([]);
  useEffect(() => {
    try {
      setPlanets(localStorage.getItem("dg.view")!=="list");
      const ids = JSON.parse(localStorage.getItem("dg.favorites") ?? "[]");
      if (Array.isArray(ids)) setFavorites(ALL.filter(n => ids.includes(n.id)).map(n => n.id));
    } catch { /* favorites are optional */ }
    function shortcut(e: KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k" && !document.querySelector('[role="dialog"]')) {
        e.preventDefault();
        search.current?.focus();
        search.current?.select();
      }
    }
    window.addEventListener("keydown", shortcut);
    return () => window.removeEventListener("keydown", shortcut);
  }, []);
  function toggle(id: number) {
    const next = favorites.includes(id) ? favorites.filter(n => n !== id) : [...favorites, id];
    setFavorites(next);
    window.dispatchEvent(new CustomEvent("dg-favorites",{detail:next}));
    try { localStorage.setItem("dg.favorites", JSON.stringify(next)); } catch { /* session only */ }
  }
  const shown = ALL.filter(n => {
    const matches = [n.name, n.shortName, String(n.id)].some(value =>
      value.toLowerCase().includes(query.trim().toLowerCase()));
    if (!matches) return false;
    switch (filter) {
      case "Favorites": return favorites.includes(n.id);
      case "Live": return !!NIKBASE_CONTRACTS[n.id];
      case "Mainnet": return !n.isTestnet;
      case "Testnet": return n.isTestnet;
      case "Low gas": return CHEAPEST_CHAIN_IDS.has(n.id);
      case "All": return true;
    }
  }).sort((a,b) => Number(favorites.includes(b.id)) - Number(favorites.includes(a.id)));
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
      <div className="network-filters" role="group" aria-label="Network view">
        {["Planets","List"].map((name,i)=><button type="button" key={name}
          aria-pressed={planets===(i===0)} onClick={()=>{
            setPlanets(i===0);
            try{localStorage.setItem("dg.view",name.toLowerCase())}catch{}
          }}>{name}</button>)}
      </div>
      <input ref={search} aria-keyshortcuts="Control+k Meta+k" type="search" className="network-search" placeholder="Search by name or ID · Ctrl/⌘ K"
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
          {filter === "Favorites" && !favorites.length ? "Star a network to save it · Show all" : "No matches · Clear filters"}
        </button>
      )}
      <ul className={planets?"chain-grid u-map":"chain-grid"} aria-label="Pick a network">
        {shown.map((n) => {
          const isActive = n.id === activeChainId;
          const hasContract = !!NIKBASE_CONTRACTS[n.id];
          const isSwitching = switching && isActive;

          return (
            <li key={n.id} className="relative min-w-0">
              <button
                type="button"
                aria-label={`Switch to ${n.name}`}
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
                  planets?<Planet id={n.id}/>:<NetworkMark network={n} size={24} />
                )}

                <span className="min-w-0">
                  <span className="block truncate">{n.name}</span>
                  <small>{!hasContract ? "No missions" : n.isTestnet ? "Testnet" : "Mainnet"}</small>
                </span>
                {isActive && <span className="ml-auto" aria-hidden>✓</span>}
              </button>
              <button className="favorite-network" type="button" aria-label={`Favorite ${n.name}`}
                aria-pressed={favorites.includes(n.id)} onClick={() => toggle(n.id)}>
                <Star size={16} fill={favorites.includes(n.id) ? "currentColor" : "none"} />
              </button>
            </li>
          );
        })}
      </ul>
    </BentoCard>
  );
}
