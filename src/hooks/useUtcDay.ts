"use client";

import { useEffect, useRef, useState } from "react";
import { msUntilNextUtcMidnight, utcDayNumber } from "@/lib/utcDay";

/**
 * useUtcDay — tracks the current UTC day on the client.
 *
 * The contracts reset at 00:00 UTC. A page that stays open across that instant
 * would otherwise keep yesterday's cached "already done" flags forever, so this
 * hook flips a day number at the exact rollover and can notify listeners.
 *
 * Deliberately NOT a per-second ticker: this hook is used inside useRitual
 * (and therefore by the whole dashboard body), so a countdown state here
 * re-rendered the entire dashboard every second. It now wakes once, at the
 * next UTC midnight. The visible "Resets in …" countdown lives in the
 * UtcCountdown leaf component, which re-renders only its own text node.
 *
 * @param onNewDay called right after the UTC day changes, so callers can clear
 *                 per-day caches (probe results, optimistic task state, ...).
 */
export function useUtcDay(onNewDay?: (newDay: number) => void) {
  const [day, setDay] = useState(() => utcDayNumber());
  // kept in a ref so the timer never needs to be rebuilt when a callback changes
  const cb = useRef(onNewDay);
  cb.current = onNewDay;

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;

    const schedule = () => {
      // +250ms cushion: a timer firing a hair early must not land on the old day
      timer = setTimeout(() => {
        const now = utcDayNumber();
        setDay((prev) => {
          if (prev !== now) {
            // crossed 00:00 UTC — tell the caller to drop yesterday's state
            cb.current?.(now);
            return now;
          }
          return prev;
        });
        schedule();
      }, msUntilNextUtcMidnight() + 250);
    };

    schedule();
    return () => clearTimeout(timer);
  }, []);

  return { day };
}

export default useUtcDay;
