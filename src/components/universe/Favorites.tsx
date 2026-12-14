"use client";
import {useEffect,useState} from "react";
import {ALL_NETWORKS} from "@/config/chains";
import {useActiveNetwork} from "@/lib/activeNetwork";
import Planet from "./Planet";

export default function Favorites(){
  const [ids,setIds]=useState<number[]>([]);
  const {selectNetwork,activeChainId,switching}=useActiveNetwork();
  useEffect(()=>{
    function read(event?:Event){
      try{
        const value=event instanceof CustomEvent?event.detail:JSON.parse(localStorage.getItem("dg.favorites")??"[]");
        if(Array.isArray(value)) setIds(value);
      }catch{}
    }
    read();
    window.addEventListener("dg-favorites",read);
    window.addEventListener("storage",read);
    return ()=>{window.removeEventListener("dg-favorites",read);window.removeEventListener("storage",read)};
  },[]);
  const saved=ALL_NETWORKS.filter(n=>ids.includes(n.id));
  return saved.length?<div className="u-pins" role="group" aria-label="Favorite networks">
    {saved.map(n=><button type="button" key={n.id} aria-pressed={activeChainId===n.id}
      disabled={switching} onClick={()=>selectNetwork(n.id,{promptConnect:false})}>
      <Planet id={n.id}/>{n.name}
    </button>)}
  </div>:null;
}
