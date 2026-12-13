"use client";

import { useEffect, useRef, useState } from "react";
import {
  formatCountdown,
  msUntilNextUtcMidnight,
  utcDayNumber,
} from "@/lib/utcDay";

/**
 * useUtcDay — tracks the current UTC day on the client.
 *
 * The contracts reset at 00:00 UTC. A page that stays open across that instant
 * would otherwise keep yesterday's cached "already done" flags forever, so this
 * hook flips a day number at the exact rollover and can notify listeners.
 *
 * @param onNewDay called right after the UTC day changes, so callers can clear
 *                 per-day caches (probe results, optimistic task state, ...).
 */
export function useUtcDay(onNewDay?: (newDay: number) => void) {
  const [day, setDay] = useState(() => utcDayNumber());
  // "—" until mounted: the old initial value of "0m 0s" was a plausible-looking
  // but wrong countdown on the first server render, and it briefly claimed
  // the day was already over.
  const [countdown, setCountdown] = useState("—");
  // kept in a ref so the timer never needs to be rebuilt when a callback changes
  const cb = useRef(onNewDay);
  cb.current = onNewDay;

  const lastDay = useRef(day);
  const showCountdown = !onNewDay;
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    function schedule() {
      clearTimeout(timer);
      if (document.hidden) return;
      const today = utcDayNumber();
      if (lastDay.current !== today) {
        lastDay.current = today;
        setDay(today);
        cb.current?.(today);
      }
      const remaining = msUntilNextUtcMidnight();
      if (showCountdown) setCountdown(formatCountdown(remaining));
      timer = setTimeout(schedule, showCountdown ? Math.min(1000, remaining + 50) : remaining + 50);
    }
    schedule();
    document.addEventListener("visibilitychange", schedule);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", schedule);
    };
  }, [showCountdown]);

  return { day, countdown };
}

export default useUtcDay;
