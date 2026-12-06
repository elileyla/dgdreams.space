"use client";

import { getWeekDays, weekdayTitle, type WeekDay } from "@/lib/ritual";

interface WeekDotsProps {
  /** UTC day keys that had a completed mission */
  completed: Record<string, true>;
}

/**
 * The week strip — seven days, Monday to Sunday (UTC).
 *
 * A filled dot is a day the ritual was completed. Today's dot is outlined
 * until the day is done. Future days are barely there. The strip is the
 * quietest possible answer to "did I keep the streak?".
 *
 * Rebuild note — the dates used to live only in the hover tooltip, so the
 * strip read as "M T W T F S S" with no way to tell which week it was
 * (the audit saw a strip that looked a week out of date). Each column now
 * shows its day-of-month number in plain text. The week itself comes from
 * getWeekDays(), which is already the Monday–Sunday UTC week containing
 * today — e.g. for Sunday 6 December 2026 that is Mon 30 Nov – Sun 6 Dec.
 * Step 4: a visible "This week" label, a lime-outlined glowing today dot,
 * and a soft glow on done dots, so the strip reads at a glance.
 */
export default function WeekDots({ completed }: WeekDotsProps) {
  const days: WeekDay[] = getWeekDays();

  return (
    <div>
      <div className="flex items-baseline justify-between mb-2">
        <p className="kicker">This week</p>
        <span
          className="font-mono text-[11px] leading-none tabular-nums"
          style={{ color: "var(--text-faint)" }}
        >
          Mon–Sun · UTC
        </span>
      </div>
      <div className="flex items-start gap-2 sm:gap-3" role="list" aria-label="This week">
        {days.map((day, i) => {
          const isDone = !!completed[day.key] && !day.isFuture;
          return (
            <div
              key={day.key}
              role="listitem"
              className="flex flex-col items-center gap-1"
              title={`${weekdayTitle(i)} ${day.date}`}
              aria-label={`${weekdayTitle(i)} ${day.date}${isDone ? ", done" : day.isToday ? ", today" : ""}`}
            >
              <span
                className="block w-3.5 h-3.5 rounded-full transition-transform"
                style={{
                  background: isDone ? "var(--accent)" : "transparent",
                  border: isDone
                    ? "1px solid var(--accent)"
                    : day.isToday
                      ? "1.5px solid var(--accent)"
                      : "1px solid var(--border-default)",
                  boxShadow:
                    isDone || day.isToday
                      ? "0 0 8px rgba(198, 242, 78, 0.45)"
                      : undefined,
                }}
                aria-hidden
              />
              <span
                className="font-mono text-[12px] leading-none tabular-nums"
                style={{
                  color: day.isToday
                    ? "var(--text-bright)"
                    : "var(--text-tertiary)",
                  fontWeight: day.isToday ? 600 : 500,
                }}
              >
                {day.date}
              </span>
              <span
                className="text-[11px] leading-none"
                style={{
                  color: "var(--text-faint)",
                }}
              >
                {day.label}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
