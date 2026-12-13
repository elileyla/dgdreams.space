import Image from "next/image";
import { ALL_NETWORKS } from "@/config/chains";

const satellites = [
  [8453, 13, 61], [1, 76, 17], [42161, 88, 46],
  [10, 28, 83], [56, 23, 24], [130, 73, 79],
] as const;

export default function ChainOrbit() {
  return (
    <div className="chain-orbit" aria-hidden="true">
      <svg viewBox="0 0 600 500" fill="none">
        <defs>
          <radialGradient id="dg-world" cx=".28" cy=".1" r=".92">
            <stop stopColor="#dfff88" />
            <stop offset=".23" stopColor="#51d9a5" />
            <stop offset=".58" stopColor="#164e50" />
            <stop offset=".91" stopColor="#06121e" />
            <stop offset="1" stopColor="#15515c" />
          </radialGradient>
          <linearGradient id="dg-ring">
            <stop stopColor="#bffe68" />
            <stop offset="1" stopColor="#60e9ff" />
          </linearGradient>
          <clipPath id="dg-disc"><circle cx="300" cy="250" r="152" /></clipPath>
          <pattern id="dg-stars" width="157" height="123" patternUnits="userSpaceOnUse">
            <path stroke="currentColor" opacity=".6" strokeLinecap="round" strokeWidth="2" d="M25 29h.1 M76 92h.1 M129 40h.1" />
            <path stroke="currentColor" opacity=".35" d="M108 68h6m-3 -3v6" />
          </pattern>
        </defs>
        <rect width="600" height="500" fill="url(#dg-stars)" />
        <g stroke="currentColor" opacity=".34">
          <circle cx="300" cy="250" r="211" strokeDasharray="2 7" />
          <ellipse cx="300" cy="250" rx="242" ry="127" transform="rotate(32 300 250)" />
          <ellipse cx="300" cy="250" rx="266" ry="96" transform="rotate(-22 300 250)" />
        </g>
        <circle cx="300" cy="250" r="152" fill="url(#dg-world)" stroke="url(#dg-ring)" />
        <g clipPath="url(#dg-disc)">
          <g transform="rotate(-22 300 250)">
            {Array.from({ length: 68 }, (_, i) => (
              <path key={i} transform={`translate(0 ${65+i*5})`}
                d="M110 0 Q205 80 275 46 T500 0"
                stroke={i % 7 === 0 ? "#daffac" : "#051b26"}
                strokeWidth={i % 5 === 0 ? 3 : 1} opacity=".3" />
            ))}
          </g>
        </g>
        <g transform="rotate(-22 300 250)" stroke="url(#dg-ring)">
          <path d="M34 250a266 96 0 0 0 532 0" strokeWidth="2" />
          <path d="M48 250a252 88 0 0 0 504 0" opacity=".5" />
          <path d="M24 250a276 104 0 0 0 552 0" opacity=".4" strokeDasharray="2 5" />
        </g>
      </svg>
      {satellites.map(([id, x, y], i) => {
        const network = ALL_NETWORKS.find(n => n.id === id);
        return network?.logo ? (
          <span key={id} style={{ left: x + "%", top: y + "%", animationDelay: -i + "s" }}>
            <Image src={network.logo} alt="" width={32} height={32} unoptimized />
          </span>
        ) : null;
      })}
    </div>
  );
}
