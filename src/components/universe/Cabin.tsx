"use client";
import {useEffect,useState,type CSSProperties} from "react";
import {LampDesk,Orbit,Pause,Play,Rocket,Sprout,Telescope} from "lucide-react";
import {useRitual} from "@/hooks/useRitual";
import {BADGE_TIERS} from "@/lib/soulbound";
import Dreamy from "./Dreamy";
import Planet,{world} from "./Planet";

const additions=["Observation window","Moon plant","Research desk","Telescope","Personal shuttle"];
const lights=["Orbit","Aurora","Sunset"];
export default function Cabin(){
  const {network,streak,account,allDone,busy,error,doneCount}=useRitual();
  const [preview,setPreview]=useState(0);
  const [light,setLight]=useState(0);
  const [still,setStill]=useState(false);
  const [night,setNight]=useState(false);
  const [happy,setHappy]=useState(false);
  useEffect(()=>{
    try{
      const value=Number(localStorage.getItem("dg.light"));
      if([0,1,2].includes(value)) setLight(value);
      setStill(localStorage.getItem("dg.pause")==="yes");
    }catch{}
    function clock(){
      const h=new Date().getHours();
      setNight(h>=22||h<6);
    }
    clock();
    const timer=setInterval(clock,60000);
    let celebration:number;
    function cheer(event:Event){
      const detail=(event as CustomEvent).detail;
      if(detail?.wallet!==account || detail?.chain!==network?.id) return;
      setHappy(true);
      clearTimeout(celebration);
      celebration=window.setTimeout(()=>setHappy(false),4400);
    }
    window.addEventListener("dg-flight",cheer);
    return ()=>{clearInterval(timer);clearTimeout(celebration);window.removeEventListener("dg-flight",cheer)};
  },[account,network?.id]);
  const id=network?.id??8453;
  const day=preview|| (account?streak:0);
  const tint=[world(id)[0],"#73ffd3","#ff9c74"][light];
  const note=preview?additions[BADGE_TIERS.findIndex(t=>t.threshold===preview)]:
    happy?"Confirmed! Nice flight.":busy?"Waiting for your wallet…":error?"Let’s check the mission details.":allDone?"All done. See you tomorrow!":night?"Resting until sunrise…":doneCount?doneCount+" of 3 missions complete.":"Choose a mission below.";
  return <section className="u-cabin" data-still={still} style={{"--tint":tint} as CSSProperties} aria-label="Dreamy’s room">
    <div className="u-scene">
      <div className="u-caption">
        <p><Orbit size={15}/> {preview?"Preview · Day "+preview:"Dreamy’s room"}</p>
        <h2>{network?.name ?? "Orbit"}</h2>
        <span aria-live="polite">{note}</span>
      </div>
      <div className="u-window" data-open={day>=1} key={id}>
        <Planet id={id}/>
        <div className="u-moon"/>
      </div>
      {day>=365&&<Rocket className="u-ship"/>}
      <Dreamy sleep={night&&!busy} happy={happy} still={still}/>
      {night&&!happy&&!busy&&<span className="u-zzz">z Z</span>}
      <div className="u-sill"/>
      {day>=7&&<div className="u-pot"><Sprout/></div>}
      {day>=30&&<div className="u-desk"><LampDesk/></div>}
      {day>=100&&<Telescope className="u-scope"/>}
    </div>
    <div className="u-controls">
      <div role="group" aria-label="Preview room by streak">
        {[0,...BADGE_TIERS.map(t=>t.threshold)].map(d=><button type="button" key={d}
          onClick={()=>setPreview(d)} aria-pressed={preview===d}
          title={d?"Preview day "+d:"Show current streak"}>{d?d+"d":"Live"}</button>)}
      </div>
      <div>
        <button type="button" onClick={()=>{
          const next=(light+1)%lights.length;
          setLight(next);
          try{localStorage.setItem("dg.light",String(next))}catch{}
        }}><i/>{lights[light]}</button>
        <button type="button" aria-label={still?"Resume motion":"Pause motion"} onClick={()=>{
          setStill(!still);
          try{localStorage.setItem("dg.pause",still?"no":"yes")}catch{}
        }}>{still?<Play size={16}/>:<Pause size={16}/>}</button>
      </div>
    </div>
  </section>;
}
