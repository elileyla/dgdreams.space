import { useMemo, useState } from "react";
import { utcDayKey, utcDayStart, DAY_MS } from "@/lib/utcDay";

const tips = [
  "Pin your usual networks with a star.",
  "Use Ctrl or ⌘ + K to search networks by chain ID.",
  "A new activity day begins at midnight UTC.",
  "Your downloaded card leaves out wallet addresses.",
  "Pause Dreamy with the small button beside the character.",
];

function summarize(log: Record<string, true>, day: number) {
  const keys = Object.keys(log).filter(key => log[key] === true &&
    /^\d{4}-\d{2}-\d{2}$/.test(key) && Date.parse(key) <= day * DAY_MS).sort();
  let best = 0, run = 0, previous = -Infinity;
  for (const key of keys) {
    const current = Date.parse(key);
    run = current - previous === DAY_MS ? run + 1 : 1;
    best = Math.max(best, run);
    previous = current;
  }
  return { best, count: keys.length, recent: keys.slice(-3).reverse() };
}

function saveCard(days: number, best: number) {
  const canvas = document.createElement("canvas");
  canvas.width = 1200;
  canvas.height = 630;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  ctx.fillStyle = "#101315";
  ctx.fillRect(0, 0, 1200, 630);
  ctx.fillStyle = "#c4ee86";
  ctx.font = "bold 34px monospace";
  ctx.fillText("DGDREAMS   /   LOCAL ACTIVITY", 76, 100);
  ctx.font = "bold 90px sans-serif";
  ctx.fillText(`${days} active ${days === 1 ? "day" : "days"}`, 76, 264);
  ctx.fillStyle = "#f3f5f2";
  ctx.font = "bold 48px sans-serif";
  ctx.fillText(`Best run   ${best}d`, 76, 380);
  ctx.font = "32px sans-serif";
  ctx.fillText("Recorded on this device   ·   dgdreams.space", 76, 545);
  const link = document.createElement("a");
  link.download = "DGDreams-progress.png";
  link.href = canvas.toDataURL();
  link.click();
}

export default function ActivityHistory({ day, log }: {
  day: number;
  log: Record<string, true>;
}) {
  const { best, count, recent } = useMemo(() => summarize(log, day), [log, day]);
  const [picked,setPicked]=useState<number>();
  const monday = day - (utcDayStart(day).getUTCDay() + 6) % 7;
  const dates = Array.from({ length: 84 }, (_, i) => monday - 77 + i);
  const current=picked!==undefined&&dates.includes(picked)&&picked<=day?picked:day;
  return (
    <details className="activity-history" open>
      <summary>Local activity · {count} active {count === 1 ? "day" : "days"}</summary>
      <p className="text-[14px]">
        An active day has at least one recorded mission in UTC.
        This browser combines activity across wallets and networks. Clearing site data resets these stats.
      </p>
      <p className="my-4"><strong>Best run · {best}d</strong></p>
      <p className="mb-4 text-[14px]">Daily tip · {tips[day % tips.length]}</p>
      <strong>Last 12 weeks</strong>
      <div className="activity-weeks">
        {dates.map(d => {
          const key = utcDayKey(d);
          const active = d <= day && !!log[key];
          const description = key + (active ? " · Mission recorded" : " · No record");
          return <button key={key} type="button" onClick={()=>setPicked(d)} aria-pressed={current===d} disabled={d>day} aria-label={description} title={description}
            data-active={active} style={{ visibility: d > day ? "hidden" : "visible" }} />;
        })}
      </div>
      <div className="flex justify-between font-mono text-[12px]">
        <span>{utcDayKey(dates[0])}</span><span>{utcDayKey(day)}</span>
      </div>
      <p className="mt-3 text-sm" aria-live="polite">{utcDayKey(current)} · {log[utcDayKey(current)]?"Mission recorded":"No local record"}</p>
      {count > 0 && <>
        <p className="my-4 text-[14px]">Recent days · {recent.join(" · ")}</p>
        <button className="btn-ghost" type="button" onClick={() => saveCard(count, best)}>
          Download progress card
        </button>
      </>}
    </details>
  );
}
