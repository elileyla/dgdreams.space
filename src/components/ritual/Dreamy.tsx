"use client";

import { useEffect, useId, useState } from "react";
import { Pause, Play } from "lucide-react";

const key = "dgdreams.pause";
type Mode = "checkIn" | "gm" | "gn" | "busy" | "complete";

export default function Dreamy({ mode, small = false }: { mode: Mode; small?: boolean }) {
  const [paused, setPaused] = useState(true);
  const uid = useId().replace(/:/g, "");
  const paint = (name: string) => `url(#${uid}-${name})`;
  const light = mode === "gn" ? "#bdaaff" : mode === "gm" ? "#ffce7e" : "#bafa99";
  useEffect(() => {
    try { setPaused(localStorage.getItem(key) === "1"); } catch { /* Motion stays off */ }
  }, []);
  return (
    <div className={small ? "dreamy mini" : "dreamy"} data-paused={paused}>
      <svg viewBox="0 0 220 188" role="img" aria-label="Dreamy, mission guide">
        <defs>
          <radialGradient id={uid+"-shell"} cx=".37" cy=".2" r=".83">
            <stop stopColor="#fff"/><stop offset=".44" stopColor="#ebeff0"/>
            <stop offset=".76" stopColor="#a5b0b8"/><stop offset=".92" stopColor="#586672"/>
            <stop offset="1" stopColor="#bbc8c7"/>
          </radialGradient>
          <linearGradient id={uid+"-metal"} x1="0" x2=".95" y1="0" y2=".6">
            <stop stopColor="#677781"/><stop offset=".24" stopColor="#20282e"/>
            <stop offset=".48" stopColor="#0b1014"/><stop offset=".81" stopColor="#424d55"/>
            <stop offset="1" stopColor="#151a20"/>
          </linearGradient>
          <linearGradient id={uid+"-glass"} x1="0" x2=".24" y1="0" y2="1">
            <stop stopColor="#475660"/><stop offset=".39" stopColor="#172228"/>
            <stop offset=".72" stopColor="#070c10"/><stop offset="1" stopColor="#1c2a30"/>
          </linearGradient>
          <radialGradient id={uid+"-mint"} cx=".37" cy=".22" r=".82">
            <stop stopColor="#e2ffcf"/><stop offset=".44" stopColor="#9fe7bd"/>
            <stop offset=".82" stopColor="#52af98"/><stop offset="1" stopColor="#246459"/>
          </radialGradient>
          <radialGradient id={uid+"-glow"}>
            <stop stopColor={light} stopOpacity=".32"/><stop offset="1" stopColor={light} stopOpacity="0"/>
          </radialGradient>
        </defs>
        <ellipse cx="110" cy="174" rx="54" ry="7" fill={paint("glow")} />
        <g className="dreamy-body" strokeLinejoin="round">
          <path d="M75 112Q64 163 110 164Q156 163 145 112Z" fill={paint("shell")} stroke="#566269"/>
          <path d="M80 119Q110 142 140 119L135 130Q110 145 85 130Z" fill={paint("metal")}/>
          <rect x="99" y="143" width="22" height="8" rx="4" fill="#192329"/>
          <path d="M104 147h12" stroke={light} strokeWidth="2.6" strokeLinecap="round"/>
          {[false,true].map(flip => (
            <g key={String(flip)} transform={flip ? "translate(220 0) scale(-1 1)" : undefined}>
              <path d="M74 120C53 117 42 150 56 152Q67 157 74 120" fill={paint("shell")} stroke="#6b7781"/>
              <path d="M75 35Q63 16 48 14" stroke="#76b7a3" strokeWidth="4" fill="none" strokeLinecap="round"/>
              <circle cx="48" cy="14" r="6" fill={light} stroke="#518475" strokeWidth="1.5"/>
              <circle cx="46" cy="12" r="1.8" fill="white"/>
              <rect x="31" y="58" width="26" height="43" rx="12" fill={paint("metal")} stroke="#66747c"/>
              <rect x="35" y="69" width="4" height="21" rx="2" fill={light}/>
            </g>
          ))}
          <path d="M42 70C42 32 71 14 110 14S178 32 178 70C178 95 141 134 110 134S42 95 42 70Z"
            fill={paint("mint")} stroke="#66bfa1" strokeWidth="1.5"/>
          <path d="M63 40Q80 19 112 19" fill="none" stroke="#fff" opacity=".55" strokeWidth="3" strokeLinecap="round"/>
          <g className={mode === "checkIn" ? "dreamy-eyes" : undefined}>
            {[false,true].map(flip => (
              <g key={String(flip)} transform={flip ? "translate(220 0) scale(-1 1)" : undefined}>
                {mode === "gn" ? (
                  <path d="M63 74Q74 91 96 85" fill="none" stroke="#102d2b" strokeWidth="5" strokeLinecap="round"/>
                ) : (
                  <>
                    <path d="M60 62C61 52 96 63 98 88C98 100 58 92 60 62Z"
                      fill={paint("glass")} stroke="#143c36" strokeWidth="2"/>
                    <ellipse cx="72" cy="67" rx="6" ry="3.5" transform="rotate(32 72 67)" fill="#eaffff" opacity=".9"/>
                    <circle cx="82" cy="76" r="2" fill={light}/>
                    {mode === "gm" && <path d="M68 81Q82 91 93 86" stroke={light} strokeWidth="3" strokeLinecap="round" fill="none"/>}
                  </>
                )}
                <path d="M65 94l4 4m4-2 3 3" stroke="#cafce2" strokeWidth="2.5" strokeLinecap="round" opacity=".8"/>
              </g>
            ))}
          </g>
          <path d="M102 105Q110 111 118 105" fill="none" stroke="#174c42" strokeWidth="3" strokeLinecap="round"/>
          <g fill="none" stroke="#276754" strokeWidth="3" strokeLinecap="round">
            {mode === "complete" ? <path d="M102 44l6 6 11-13"/> :
              mode === "busy" ? <path d="M101 45h18" strokeDasharray="1 7"/> :
              <path d="M105 44l5 4 5-4" opacity=".55"/>}
          </g>
        </g>
      </svg>
      <button type="button" aria-label={paused ? "Play Dreamy animation" : "Pause Dreamy animation"}
        onClick={() => {
          try { localStorage.setItem(key, paused ? "0" : "1"); } catch { /* session only */ }
          setPaused(!paused);
        }}>
        {paused ? <Play size={14}/> : <Pause size={14}/>}
      </button>
    </div>
  );
}
