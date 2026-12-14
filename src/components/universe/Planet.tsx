import Image from "next/image";
import { getNetworkConfig } from "@/config/chains";
import type { CSSProperties } from "react";

const worlds: Record<number,[string,string,string]> = {
  8453: ["#50cef7","#1839c1","ocean"],
  1: ["#dfadff","#7137be","crystal"],
  56: ["#ffe29b","#bf5d0b","rings"],
  42161: ["#a6f1ff","#2458a6","city"],
  10: ["#ff9078","#b11940","rings"],
  130: ["#ffc8ea","#d2268b","crystal"],
};

export function world(id:number) {
  const hue = id*137%360;
  return worlds[id] ?? [`hsl(${hue} 84% 78%)`,`hsl(${(hue+28)%360} 70% 39%)`,["ocean","crystal","rings","city"][id%4]];
}

export default function Planet({id}:{id:number}) {
  const logo = id === 4441 ? "/logos/litvm-icon.svg" : getNetworkConfig(id)?.logo;
  const [light,dark,kind] = world(id);
  return <span aria-hidden className="u-planet" data-surface={kind}
    style={{"--ice":light,"--sea":dark,"--axis":(id%42-21)+"deg"} as CSSProperties}>
    <i/><b/>
    {logo && <Image className="u-emblem" alt="" unoptimized src={logo} width={80} height={80}/>}
  </span>;
}
