"use client";

import SessionLog from "@/components/SessionLog";
import { useRitual } from "@/hooks/useRitual";
import { CheckCircle2, Circle } from "lucide-react";

export default function ActivityRail() {
  const { network, account, contract, missions, probing } = useRitual();
  return (
    <aside className="hidden xl:flex w-[260px] shrink-0 flex-col gap-4 sticky top-0 h-screen py-6 pr-6"
      aria-label="Daily activity">
      <section className="surface p-5">
        <h2 className="kicker mb-3">Mission status</h2>
        <strong>{network?.name ?? "Select a network"}</strong>
        <ul className="my-4 grid gap-3 text-[14px]">
          {missions.map(m => {
            const Icon = m.done ? CheckCircle2 : Circle;
            return (
              <li key={m.id} className="flex items-center gap-2">
                <Icon size={16} aria-hidden style={{color:m.done ? "var(--accent-text)" : "var(--text-tertiary)"}} />
                {m.label}
                <span className="ml-auto text-[12px]" style={{color:"var(--text-secondary)"}}>
                  {!contract ? "Unavailable" : !account ? "—" : probing ? "Checking" : m.done ? "Done" : "Open"}
                </span>
              </li>
            );
          })}
        </ul>
        <p className="text-[13px]" style={{color:"var(--text-secondary)"}}>Resets at 00:00 UTC</p>
      </section>
      <section className="surface p-5">
        <h2 className="kicker mb-4">Activity</h2>
        <SessionLog limit={7} />
      </section>
    </aside>
  );
}
