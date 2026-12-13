"use client";

import type { ReactNode } from "react";

import { ActiveNetworkProvider } from "@/lib/activeNetwork";
import { RitualContext, useRitualState } from "@/hooks/useRitual";
import AppRail from "@/components/shell/AppRail";
import ScoreRail from "@/components/shell/ScoreRail";
import MobileNav from "@/components/MobileNav";
import SiteFooter from "@/components/SiteFooter";

/**
 * The three-zone layout.
 *
 *   sidebar (240px, collapsible to 64px)  │  centre column  │  score rail (260px)
 *
 * The centre column is the only one that scrolls with the page. The sidebar
 * and the score rail are sticky, so the navigation and the score are always
 * one glance away without repeating them on every card.
 *
 * Step 4: a 2px lime→mint→cyan hairline across the top of the centre
 * column — the same small accent as the landing header and the TodayHero
 * card. Centre column stays capped at 1240px.
 */
function SharedRitual({ children }: { children: ReactNode }) {
  const state = useRitualState();
  return <RitualContext.Provider value={state}>{children}</RitualContext.Provider>;
}

export default function AppShell({
  children,
  /** widen the centre column when a page has no right rail of its own */
  wide = false,
}: {
  children: ReactNode;
  wide?: boolean;
}) {
  const layout = (
      <div className="min-h-screen flex">
        <AppRail />

        <div className="flex-1 min-w-0 flex flex-col">
          <div
            aria-hidden
            className="h-[2px] shrink-0"
            style={{
              background:
                "linear-gradient(90deg, var(--accent), var(--mint), var(--cyan))",
            }}
          />
          <MobileNav />

          <main
            className={`flex-1 w-full px-4 sm:px-6 lg:px-8 py-6 lg:py-8 pb-28 lg:pb-10 ${
              wide ? "" : "xl:mr-6"
            }`}
          >
            <div
              className={
                wide
                  ? "mx-auto w-full"
                  : "mx-auto w-full max-w-[1240px]"
              }
            >
              {children}
            </div>
          </main>

          <SiteFooter />
        </div>

        {!wide ? <ScoreRail /> : null}
      </div>
  );
  return (
    <ActiveNetworkProvider>
      {wide ? layout : <SharedRitual>{layout}</SharedRitual>}
    </ActiveNetworkProvider>
  );
}
