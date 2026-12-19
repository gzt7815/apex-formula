import {deckFrame,deckPiers} from '../src/overpass.js';

// Concrete flyovers in Miami Gardens and the island crossing in Montreal.
// Bridge positions and skew follow the mapped roads. Piers, soffit heights,
// profiles and architectural finishes are visual estimates.
export function drawOverpass(track,deck,frame){
  const {span,width:w,height:h}=deck;
  const {box,tube}=frame(deckFrame(track,deck));
  const turnpike=track.id==='miami',slim=w<4.5;
  const fascia=turnpike?'#3b8382':slim?'#4a657d':'#1a8561';
  const rib='#576270',concrete='#c4c3b8',white='#efeee4',r=slim?.42:.79;
  box(0,0,h+r,span,w,.45,concrete);
  const n=Math.max(2,Math.ceil(w/1.76));
  for(let i=0;i<n;i++){
    const y=w*((i+.5)/n-.5);
    box(0,y,h,span,.6,.17,rib);
    box(0,y,h+.17,span,.24,r-.15,'#9ca4a4');
  }
  for(const s of [-1,1]){
    const y=s*w*.5;
    box(0,y,h,span,.22,r+.45,fascia);
    box(0,y,h+r+.45,span,.28,.81,turnpike?concrete:fascia);
    box(0,y,h+r+1.26,span,.33,.088,white);
    box(0,y+s*.16,h+.16,span,.044,.12,turnpike?'#c7d9ce':'#8fd9d3');
    box(0,y,h+r+1.73,span,.064,.083,rib);
    for(let i=-span/2;i<=span/2;i+=3.1)
      box(i,y,h+r+1.24,.066,.075,.56,rib);
  }
  for(const x of deckPiers(track,deck)){
    tube([x,0,-6],[x,0,h-1.36],1.09,1.01,'#acaeaa',12);
    tube([x,0,h-1.36],[x,0,h-.53],1.01,1.71,'#a0a3a2',12);
    box(x,0,h-.72,2.42,w-.28,.68,concrete);
  }
}
