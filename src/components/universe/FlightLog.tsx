"use client";
import {useEffect,useState} from "react";
import {getNetworkConfig} from "@/config/chains";
import {flights} from "@/lib/flightLog";
import {getExplorerUrl,shortenHash} from "@/utils/transactions";
import {MISSION_BY_ID} from "@/lib/ritual";
import Planet from "./Planet";

export default function FlightLog({wallet}:{wallet?:string}){
  const [entries,setEntries]=useState<ReturnType<typeof flights>>([]);
  useEffect(()=>{
    const update=()=>setEntries(wallet?flights(wallet):[]);
    update();
    window.addEventListener("dg-flight",update);
    window.addEventListener("storage",update);
    return ()=>{window.removeEventListener("dg-flight",update);window.removeEventListener("storage",update)};
  },[wallet]);
  return <details className="u-log">
    <summary>Flight log · {entries.length} confirmed</summary>
    <p>{wallet?"Last 40 individual missions confirmed in this browser for this wallet.":"Connect your wallet to view local mission history."}</p>
    {entries.map(e=>{
      const chain=getNetworkConfig(e.chain);
      return chain && <a key={e.hash} href={getExplorerUrl(chain,e.hash)} target="_blank" rel="noopener noreferrer">
        <Planet id={e.chain}/><span><b>{MISSION_BY_ID[e.id].label} · {chain.name}</b><br/>{new Date(e.time).toISOString().slice(0,16).replace("T"," ")} UTC</span>
        <span>{shortenHash(e.hash,4)} ↗</span>
      </a>;
    })}
  </details>;
}
