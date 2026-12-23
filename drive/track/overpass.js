import {andersonFrame,deckFrame,deckPiers} from '../../src/circuits/overpass.js';

// Public roads and footbridges crossing the race course.
// Bridge positions and skew follow the mapped roads. Piers, soffit heights,
// profiles and architectural finishes are visual estimates.
export function drawOverpass(track,deck,frame){
  const {span,width:w,height:h}=deck;
  const {box,tube}=frame(deckFrame(track,deck));
  const turnpike=track.id==='miami',slim=w<4.5;
  const parkway=track.id==='singapore',strip=track.id==='vegas';
  const monorail=strip&&deck.d>5500;
  if(monorail){
    box(0,0,h,span,.9,1.64,'#bcbfbd');
    box(0,0,h+1.64,span,1.1,.18,'#434d5c');
    for(const x of deckPiers(track,deck)){
      box(x,0,-5,1.42,1.49,h+4.45,'#9ca6af');
      box(x,0,h-.74,2.26,2.25,.74,'#bdc2c1');
    }
    return;
  }
  const fascia=strip?'#363c56':parkway?'#c0c1b8':turnpike?'#3b8382':slim?'#4a657d':'#1a8561';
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
    box(0,y+s*.16,h+.16,span,.044,.12,parkway?'#f8edca':turnpike?'#c7d9ce':'#8fd9d3');
    box(0,y,h+r+1.73,span,.064,.083,rib);
    if(strip){
      box(0,y,h+r+1.83,span,.085,.11,'#dbaf74');
      box(0,y,h+r+1.7,span,.11,.112,'#fff1cc');
      box(0,y,h+r+3.63,span,.17,.14,'#bbc2cb');
      for(let x=-span*.5+1;x<span*.5;x+=2.95)box(x,y,h+r+1.75,.115,.125,1.95,'#a8a8b0');
      if(s===1&&w>6)box(0,0,h+r+3.77,span,w+.52,.36,'#788399');
    }
    for(let i=-span/2;i<=span/2;i+=3.1)
      box(i,y,h+r+1.24,.066,.075,.56,rib);
  }
  if(parkway){
    const extent=Math.min(15,span*.44);
    for(let x=-extent;x<=extent;x+=5)for(const side of [-1,1]){
      box(x,side*w*.37,h-.12,1.93,.59,.27,'#404850');
      box(x,side*w*.37,h-.13,1.67,.43,.09,'#fff5d0');
    }
  }
  for(const x of deckPiers(track,deck)){
    tube([x,0,-6],[x,0,h-1.36],1.09,1.01,'#acaeaa',12);
    tube([x,0,h-1.36],[x,0,h-.53],1.01,1.71,'#a0a3a2',12);
    box(x,0,h-.72,2.42,w-.28,.68,concrete);
  }
}

// Race traffic uses just the east carriageway. The three bowstrings run
// lengthwise. Nothing spans the view towards the Fullerton hairpin.
export function drawAnderson(track,frame){
  const {centre,left,right}=andersonFrame(track),far=right-10.6;
  const {box,tube}=frame(centre);
  const enamel='#f5f4e9',shade='#b0c0ca',stone='#cbc6b7',bronze='#63574b';
  box(0,(left+far)*.5,-2.54,70,left-far+4.2,1.17,'#6e7b83');
  box(0,right-5.3,-1.35,68,9.2,1.32,'#515964');
  for(const y of [far,right,left]){
    const truss=(x,h=0)=>[x,y,1.48+6.44*(1-(x/33)**2)+h];
    box(0,y,.42,66,.53,.44,enamel);
    for(let i=0;i<18;i++){
      const x=66*(i/18-.5),next=x+66/18;
      for(const h of [0,.43])tube(truss(x,h),truss(next,h),.19,.19,enamel,6);
      tube([x,y,.84],truss(x,.42),.117,.117,enamel,5);
      tube([x,y,.82],truss(next),.081,.081,shade,5);
      tube([next,y,.82],truss(x),.087,.087,enamel,5);
      if(i%2===0)box(x,y,1.48,.5,.26,.18,shade);
    }
    for(const sign of [-1,1]){
      const x=sign*34;
      box(x,y,-2,1.67,1.26,5.94,stone);
      box(x,y,3.79,1.95,1.62,.29,enamel);
      for(let z=1;z<3.8;z+=.47)box(x,y,z,1.71,1.31,.054,shade);
      box(x,y,4.08,.72,.61,.49,bronze);
      tube([x,y,4.55],[x,y,5.7],.096,.09,bronze);
      tube([x,y,5.69],[x,y,6.27],.208,.29,'#fff0c8',8);
    }
  }
  for(const y of [far-1.53,left+1.53]){
    box(0,y,-1.68,69,2.14,1.87,stone);
    for(let x=-33;x<=33;x+=2.75){
      box(x,y,.16,.12,.12,1.32,enamel);
      if(Math.abs(x)%11===0){
        box(x,y,1.36,.097,.097,4.1,bronze);
        box(x,y,5.46,.22,.22,.52,'#fff5d7');
      }
    }
    for(const z of [.62,1.44])box(0,y,z,68,.145,.155,enamel);
  }
}
