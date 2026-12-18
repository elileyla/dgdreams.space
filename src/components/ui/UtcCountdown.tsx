"use client";

import { useEffect, useState, type CSSProperties } from "react";
import { formatCountdown, msUntilNextUtcMidnight } from "@/lib/utcDay";

/**
 * The "Resets in …" countdown as a leaf component: its per-second state
 * lives here, so only this text node re-renders each second — not the
 * hero/card that contains it. (It used to live in useUtcDay, which sits
 * inside useRitual and re-rendered the whole dashboard every second.)
 */
export default function UtcCountdown({
  className = "font-mono font-medium tabular-nums",
  style = { color: "var(--text-primary)" },
}: {
  className?: string;
  style?: CSSProperties;
}) {
  // "—" until mounted: a plausible-looking but wrong countdown on the
  // first server render would briefly claim the day was already over.
  const [countdown, setCountdown] = useState("—");

  useEffect(() => {
    const tick = () =>
      setCountdown(formatCountdown(msUntilNextUtcMidnight()));
    tick();
    const interval = setInterval(tick, 1000);
    return () => clearInterval(interval);
  }, []);

  return (
    <span className={className} style={style}>
      {countdown}
    </span>
  );
}
