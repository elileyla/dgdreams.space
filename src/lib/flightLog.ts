import type { MissionId } from "./ritual";

type Entry = { chain:number; id:MissionId; hash:string; time:number };
const key=(wallet:string)=>"dg.flights."+wallet.toLowerCase();
export function flights(wallet:string):Entry[] {
  try {
    const records=JSON.parse(localStorage.getItem(key(wallet))??"[]");
    return Array.isArray(records)?records.filter(e=>e && Number.isSafeInteger(e.chain) && ["checkIn","gm","gn"].includes(e.id) && /^0x[a-f0-9]{64}$/i.test(e.hash) && Number.isFinite(new Date(e.time).getTime())).slice(0,40):[];
  } catch {return []}
}
export function recordFlight(wallet:string,entry:Entry){
  try {
    const prior=flights(wallet).filter(e=>e.hash!==entry.hash);
    localStorage.setItem(key(wallet),JSON.stringify([entry,...prior].slice(0,40)));
  } catch { /* Optional local history must never affect confirmation. */ }
  window.dispatchEvent(new CustomEvent("dg-flight",{detail:{wallet,chain:entry.chain}}));
}
