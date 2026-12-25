import { clamp, unit } from '../physics/spec.js';
import {vergeAt} from './verge.js';

// Start offset in control-line metres. Event diagrams, competition visas
// and race distances span several seasons (see README). Negative
// stations are on the approach to the pits.
// Entry, limiter, release, merge and intermediate waypoints are estimates
// from event diagrams, in the local smoothed route frame. See README.
function layout(laps,start,pole,side,split,limit,release,merge,bends=[],speedLimit=80) {
  return Object.freeze({laps,start,pole,side,split,limit,release,merge,
    speedLimit,
    entry:split-96,exit:merge+42,wallStart:limit-5,wallEnd:merge-68,
    bends:[[release,16.6],...bends,[merge-68,16.6]]});
}
export const raceVenues=Object.freeze({
  shanghai:layout(56,190,1,-1,-302,-138,242,375),
  monza:layout(53,309,1,-1,-312,-131,360,731),
  spielberg:layout(71,119.7,1,-1,-451,-147,203,503,[[280,15.3],[340,14.9]]),
  spa:layout(44,122,-1,-1,-205,-114,223,562,[[307,15.4],[368,9.87],[426,9.87],[483,15.4]]),
  silverstone:layout(52,134,1,-1,-370,-130,228,355),
  interlagos:layout(71,60,-1,1,-439,-158,201,904,[[341,14.9],[427,15.5],[497,20.5],[708,17.4]]),
  bahrain:layout(57,246,1,-1,-332,-179,330,496,[[377,15.2],[404,14.6]]),
  jeddah:layout(50,131,-1,1,-359,-151,205,525,[[310,15.4],[375,15],[434,14.4]]),
  melbourne:layout(58,0,1,-1,-592,-165,174,305,[],60),
  suzuka:layout(53,300,1,-1,-250,-111,315,606,[[485,14.7]]),
  miami:layout(57,158,1,-1,-366,-156,265,483,[[345,15.5],[388,13.1]]),
  montreal:layout(70,0,1,1,-442,-202,157,414,[[188,16.2],[251,17.8],[310,16.7]]),
  monaco:layout(78,0,-1,-1,-308,-114,153,287,[[186,14.5],[206,13.8]],60),
  portimao:layout(66,272,1,-1,-352,-152,330,551,[[440,15.6]]),
  hungary:layout(70,40,1,-1,-463,-192,238,466,[[340,15.1]]),
  madrid:layout(57,199,-1,-1,-293,-121,352,692,[[484,17.7],[577,21.6]]),
  baku:layout(51,111,-1,1,-376,-154,225,426,[[317,15.8],[348,15.1]]),
  istanbul:layout(58,208,-1,1,-375,-151,305,656,[[448,16.7],[492,15.3],[539,17.8]]),
  singapore:layout(62,80,-1,1,-465,-180,185,392,[[246,15.8],[301,13.7]],60),
  austin:layout(56,296,-1,1,-376,-124,318,506,[[420,15.2]]),
  mexico:layout(71,230,1,-1,-303,-132,236,506,[[300,15.2],[376,14.7]]),
  vegas:layout(50,49,-1,1,-245,-111,205,370,[[272,15.2]]),
  lusail:layout(57,0,1,-1,-771,-255,241,486,[[345,15.2]]),
  abudhabi:layout(58,110,-1,-1,-347,-139,204,816,[[344,18.6],[405,18],[522,17.3],[612,21],[698,15]])
});

export const PIT_LIMIT=80/3.6;
export const MAX_GRID=12;
export const pitBox=slot=>-50+16*slot;
// Metric layouts reserve a level 800 m strip astride the control line.
const compactLane=layout(1,92,1,-1,-238,-109,155,318);
export const activeLane=track=>raceVenues[track.id]??(track.points?compactLane:raceVenues.monza);
export const station=(d,len)=>d-len*Math.floor(d/len+.5);
export function gridSlot(track,index) {
  const {start,pole}=activeLane(track);
  const mark=start-8*index;
  const distance=mark-2.97;
  const offset=(index%2?-pole:pole)*Math.min(3.35,track.halfWidth(distance)-1.5);
  return {mark,distance,offset};
}
const ease=t=>unit(t)**2*(3-2*unit(t));
const blend=(x,a,b,u,v)=>u+(v-u)*ease((x-a)/(b-a));
// At pickup match the car's actual tangent, then decay that term locally
// instead of projecting a manual steering error all the way to the limiter.
function joinLane(initial,x,end,target){
  const dx=x-initial.x;
  const u=unit(dx/(end-initial.x));
  // An ordinary smoothstep times dx has a non-zero second derivative at
  // the far end. For a car still turning on pickup this used to give the
  // wheel a second kick, especially on the approach to the Yas branch.
  // This quintic tangent basis has zero curvature at BOTH ends.
  const t=unit(dx/Math.min(initial.capture,end-initial.x));
  const fade=(1-t)**3*(1+3*t);
  return initial.y+(target-initial.y)*u*u*u*(10-15*u+6*u*u)
    +initial.rate*Math.max(-1,dx)*fade;
}

// Yas Marina drops to a lower level outside T1, passes beneath the race
// line and rejoins from the left. The portal and ramp grades are estimates.
export const yasPass=Object.freeze({start:173,end:411,roof:233,daylight:337,depth:6.8});
export function pitDepth(track,x){
  if(track.id!=='abudhabi')return 0;
  const {start,end,roof,daylight,depth}=yasPass;
  return depth*ease((x-start)/(roof-start))*ease((end-x)/(end-daylight));
}
// Concrete along the ramps may stand above ground, but the tunnel shell
// (including the top edge of both walls) stays underneath the road deck.
export const pitWallHeight=strip=>strip.under?4.42:Math.max(1.09,strip.depth+.4);

// Distances in the race table always advance in control-line stations.
// The car itself travels the physical length of the separate lane, including
// the curved exit and the lateral distance of the turn into its own stall.
export function pitPath(track,x,box=null,initial=0) {
  const cfg=activeLane(track),{entry,split,limit,release,merge,exit,side,bends}=cfg;
  const edge=track.halfWidth(x),apron=edge-1.85;
  let y=16.6;
  if(typeof initial==='object'&&x<(initial.manual?limit:split)){
    y=side*joinLane(initial,x,initial.manual?limit:split,initial.manual?16.6*side:apron*side);
  }
  else if(x<split)y=blend(x,entry,split,initial*side,apron);
  // At Spielberg the approach forks before the last right hander.
  // Clear its apex, then run parallel to the wall up to the limiter.
  else if(x<limit)y=blend(x,split,track.id==='spielberg'?limit-72:limit,apron,16.6);
  else if(x>merge){
    const u=unit((x-merge)/(exit-merge));
    const goal=track.id==='austin'?0:track.id==='bahrain'?-2.8:track.halfWidth(exit)*.48;
    y=apron+(goal-apron)*u*u*u*(10-15*u+6*u*u);
  }
  else if(x>cfg.wallEnd)y=blend(x,cfg.wallEnd,merge,16.6,apron);
  else if(x>release) {
    for(let j=1;j<bends.length;j++){
      const [d,h]=bends[j];
      if(x<=d){const [prev,k]=bends[j-1];y=blend(x,prev,d,k,h);break;}
    }
  }
  const cross=track.id==='abudhabi'?1-2*ease((x-247)/72):1;
  if(track.season){
    // A tight inside wall must never make the road fold back on itself.
    // Limit the offset on the approach as well as at the apex.
    const cap=insideLimit(track,x,cross<0?-side:side);
    // Round over the transition onto the cap, always on its safe side.
    const join=Math.max(0,1-Math.abs(y-cap));
    y=Math.min(y,cap)-.25*join*join;
  }
  if(box!=null){
    // Roll the last 2.6 metres straight along the marks. Both slope and
    // curvature of the lateral movement go to zero before the jacks engage.
    // A cubic with a single peak would still be countersteering at rest.
    const t=unit((26.1-Math.abs(x-box))/23.5);
    y+=4.63*t*t*t*(10+t*(6*t-15));
  }
  return side*cross*y;
}

const leftLimits=new WeakMap(),rightLimits=new WeakMap();
function insideLimit(track,x,side){
  const limits=side>0?leftLimits:rightLimits;
  let caps=limits.get(track);
  const {entry,exit,limit}=activeLane(track);
  if(!caps){
    caps=Array.from({length:exit-entry+3},(_,i)=>{
      const p=track.at(entry+i-1);
      // At COTA the split goes around the inside of T20. An offset of
      // 14 m on the 17.6 m radius left barely a car length to turn. Run
      // closer to the track here, before the wall and the speed line.
      const fraction=track.id==='austin'&&entry+i-1<limit ? .57 : .8;
      return Math.min(25,fraction/Math.max(.001,p.k*side));
    });
    for(let i=1;i<caps.length;i++)caps[i]=Math.min(caps[i],caps[i-1]+.12);
    for(let i=caps.length-2;i>=0;i--)caps[i]=Math.min(caps[i],caps[i+1]+.12);
    // Filtering the 1 m caps prevents a sharp change of direction at
    // the bottom of a taper. The 12% slope bound limits the maximum
    // possible increase from this triangular kernel to 0.2334 m.
    caps=caps.map((_,i)=>{
      let sum=0;
      for(let j=-5;j<=5;j++)sum+=(6-Math.abs(j))*caps[clamp(i+j,0,caps.length-1)];
      return sum/36-.234;
    });
    limits.set(track,caps);
  }
  const u=clamp(x-entry+1,0,caps.length-1.001),j=Math.floor(u);
  return caps[j]+(caps[j+1]-caps[j])*(u-j);
}

export function pitPose(track,x,box=null,initial=0) {
  const offset=pitPath(track,x,box,initial);
  const rate=pitPath(track,x+.5,box,initial)-pitPath(track,x-.5,box,initial);
  const q=track.at(x,offset),forward=Math.max(.16,1-q.k*offset);
  const yaw=Math.atan2(rate,forward);
  const depth=pitDepth(track,x);
  if(depth){
    q.z-=depth;
    q.slope-=(pitDepth(track,x+.5)-pitDepth(track,x-.5))/forward;
  }
  const lengthScale=Math.hypot(forward,rate,q.slope*forward+(q.cross??0)*rate);
  return {...q,depth,roadHeading:q.heading,heading:q.heading+yaw,lengthScale};
}

export function pitStrip(track,x) {
  const cfg=activeLane(track);
  if(x<cfg.split || x>cfg.merge)return null;
  const offset=pitPath(track,x),centre=Math.abs(offset),depth=pitDepth(track,x);
  const side=Math.sign(offset)||cfg.side;
  const fast=x>=cfg.wallStart&&x<=cfg.wallEnd;
  const garage=ease((x+129)/22)*ease((187-x)/15);
  // The smoothed inside of La Source has only 11.9 m of radius.
  // Taper the wall, shoulder and lane together, keeping every edge outside
  // the local centre of curvature (otherwise the strip turns inside out).
  // At Monaco the divider sits at the street edge. Opening the pits
  // must not move it back to the generic 12 m straight.
  const boundary=track.quay?track.halfWidth(x)+vergeAt(track,x<0?x+track.length:x,side):
    clamp(centre-2.04,track.season||track.id==='spa' && x>310 && x<486?7.82:12,12.4);
  const apron=centre+1.82+.55*ease((centre-10)/3)+6.7*garage;
  const outer=Math.max(track.quay?boundary:12,apron+.2);
  return {offset,side,depth,under:depth>5.4,centre,fast,boundary,apron,outer};
}

export const starterPosition=track=>activeLane(track).start+22;
export function openPit(track,d,side) {
  if(!track.pitLane || track.id!=='abudhabi'&&side!==activeLane(track).side)return null;
  const strip=pitStrip(track,station(d,track.length));
  return strip?.side===side&&!strip.under?strip:null;
}
