import { utcDayKey, utcDayStart } from "@/lib/utcDay";

export default function ActivityHistory({ day, log }: {
  day: number;
  log: Record<string, true>;
}) {
  const monday = day - (utcDayStart(day).getUTCDay() + 6) % 7;
  const dates = Array.from({ length: 84 }, (_, i) => monday - 77 + i);
  const count = dates.filter(d => d <= day && log[utcDayKey(d)]).length;

  return (
    <details className="activity-history">
      <summary>12-week activity · {count} active {count === 1 ? "day" : "days"}</summary>
      <p className="mt-2 text-[13px]">
        Days with at least one mission recorded in this browser, across wallets and networks (UTC).
      </p>
      <div className="activity-weeks">
        {dates.map(d => {
          const key = utcDayKey(d);
          const active = d <= day && !!log[key];
          const description = key + (active ? " · Mission recorded" : " · No record");
          return <span key={key} role="img" aria-label={description} title={description}
            data-active={active} style={{ visibility: d > day ? "hidden" : "visible" }} />;
        })}
      </div>
      <div className="flex justify-between font-mono text-[12px]">
        <span>{utcDayKey(dates[0])}</span><span>{utcDayKey(day)}</span>
      </div>
    </details>
  );
}
