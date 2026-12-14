"use client";
import {useState} from "react";
import Image from "next/image";
import {ChevronLeft, ChevronRight} from "lucide-react";
import {ALL_NETWORKS} from "@/config/chains";
import {badgeAddress,badgeImage} from "@/lib/badge";
import {GENLAYER_BADGE_CONTRACT} from "@/lib/genlayer/badge";
import Planet from "./Planet";

export default function Museum({owned,connected}:{owned:Record<number,boolean>;connected:boolean}){
  const [index,setIndex]=useState(0);
  const chain=ALL_NETWORKS[index];
  const address=chain.id===4221?GENLAYER_BADGE_CONTRACT:badgeAddress(chain);
  function step(delta:number){
    setIndex(i=>(i+delta+ALL_NETWORKS.length)%ALL_NETWORKS.length);
  }
  return <section className="u-museum" aria-label="Badge preview">
    <div>
      <p className="orbit-tag">DGDreams / Orbital museum</p>
      <h1>Badge gallery</h1>
      <select aria-label="Preview network" value={index} onChange={e=>setIndex(Number(e.target.value))}>
        {ALL_NETWORKS.map((n,i)=><option key={n.id} value={i}>{n.name}</option>)}
      </select>
      <p aria-live="polite">{chain.isTestnet?"Testnet":"Mainnet"} · #{chain.id} · {!address?"Exhibit only":!connected?"Wallet disconnected":owned[chain.id]?"Collected":owned[chain.id]===false?"Not collected":"Checking collection"}</p>
      {address&&<details><summary>Contract details</summary><code>{address}</code></details>}
    </div>
    <div className="u-exhibit">
      <button aria-label="Previous badge" onClick={()=>step(-1)}><ChevronLeft/></button>
      <div><Planet id={chain.id}/><Image unoptimized key={chain.id} src={badgeImage(chain)||"/logo.svg"} alt={chain.name+" badge"} width={166} height={166}/></div>
      <button aria-label="Next badge" onClick={()=>step(1)}><ChevronRight/></button>
    </div>
  </section>;
}
