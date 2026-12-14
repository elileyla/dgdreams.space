"use client";
import {useEffect,useRef,useId} from "react";

export default function Dreamy({sleep,happy,still}:{sleep:boolean;happy:boolean;still:boolean}) {
  const face=useRef<SVGSVGElement>(null);
  const id=useId();
  useEffect(()=>{
    const svg=face.current;
    if(!svg || sleep || still || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let frame=0;
    function follow(e:PointerEvent){
      if(frame || !svg || e.pointerType==="touch") return;
      frame=requestAnimationFrame(()=>{
        frame=0;
        const box=svg.getBoundingClientRect();
        if(box.bottom<0 || box.top>innerHeight) return;
        const x=Math.tanh((e.clientX-box.x-box.width/2)/160)*4;
        const y=Math.tanh((e.clientY-box.y-box.height/2)/130)*3;
        svg.style.setProperty("--look",`translate(${x}px,${y}px)`);
      });
    }
    window.addEventListener("pointermove",follow,{passive:true});
    return ()=>{cancelAnimationFrame(frame);window.removeEventListener("pointermove",follow);svg.style.removeProperty("--look")};
  },[sleep,still]);
  return <svg ref={face} aria-label={happy?"Dreamy celebrating":sleep?"Dreamy sleeping":"Dreamy in the observatory"} role="img"
    className="u-dreamy" data-happy={happy} viewBox="0 0 180 190">
    <defs>
      <radialGradient id={id+"skin"} cx=".37" cy=".22" r=".8"><stop stopColor="#f1ffbb"/><stop offset=".62" stopColor="#a1e991"/><stop offset="1" stopColor="#459684"/></radialGradient>
      <linearGradient id={id+"suit"} x2=".8" y2="1"><stop stopColor="white"/><stop offset=".6" stopColor="#cbcfee"/><stop offset="1" stopColor="#786da4"/></linearGradient>
    </defs>
    <g fill={"url(#"+id+"suit)"} stroke="#24213d" strokeWidth="4">
      <path d="M47 186Q40 108 90 114Q140 108 133 186Z"/>
      <path d="M60 129Q31 131 25 165Q38 182 56 160M120 129Q149 131 155 165Q142 182 124 160"/>
      <rect x="60" y="146" width="60" height="28" rx="8" fill="#26243e"/>
      <path d="M72 157h17m-17 7h10" stroke="#bef264"/><circle cx="107" cy="160" r="6" fill="#c5a6ff"/>
    </g>
    <g className="u-head">
      <circle cx="90" cy="77" r="68" fill="#aaa0ff28" stroke="#d7ddff" strokeWidth="3"/>
      <path d="M34 59Q42 29 73 21" stroke="#fff9" strokeWidth="7" strokeLinecap="round" fill="none"/>
      <g fill={"url(#"+id+"skin)"} stroke="#305960" strokeWidth="2">
        <path d="M68 55L56 30M112 55L124 30" stroke="#8ac974" strokeWidth="5"/>
        <circle cx="56" cy="30" r="6"/><circle cx="124" cy="30" r="6"/>
        <path d="M30 78C30 24 150 24 150 78C150 111 116 132 90 132S30 111 30 78"/>
      </g>
      <g fill="#28273e" stroke="#c6c6ef" strokeWidth="6"><rect x="16" y="67" width="16" height="38" rx="8"/><rect x="148" y="67" width="16" height="38" rx="8"/></g>
      <g fill="#16182b">
        {sleep || happy ? <path d={happy?"M50 88q12-23 24 0m32 0q12-23 24 0":"M50 83q12 18 24 0m32 0q12 18 24 0"} fill="none" stroke="#192139" strokeLinecap="round" strokeWidth="5"/> :
          <g className="u-look"><g className="u-blink">{[62,118].map(x=><g key={x}>
            <ellipse cx={x} cy="84" rx="13" ry="17" transform={`rotate(${x===62?-35:35} ${x} 84)`}/>
            <circle cx={x-4} cy="78" r="4" fill="white"/><circle cx={x+3} cy="90" r="2" fill="#a8adff"/>
          </g>)}</g></g>}
        {sleep&&!happy?<circle cx="90" cy="110" r="4"/>:<path d={happy?"M77 106q13 28 26 0Z":"M82 108q8 8 16 0"} stroke="#192139" strokeWidth="3" strokeLinecap="round"/>}
      </g>
    </g>
  </svg>
}
