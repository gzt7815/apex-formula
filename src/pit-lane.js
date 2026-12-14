import { clamp, unit } from './spec.js';

// The start line is ahead of the timing line. The six offsets are the
// difference between the nominal aggregate lap length and the published
// 2025 race distance. Negative stations are on the approach to the pits.
// Entry, limiter, release, merge and intermediate waypoints are estimates
// from event diagrams, in the local smoothed route frame. See README.
function layout(laps,start,pole,side,split,limit,release,merge,bends=[]) {
  return Object.freeze({laps,start,pole,side,split,limit,release,merge,
    entry:split-96,exit:merge+42,wallStart:limit-5,wallEnd:merge-68,
    bends:[[release,16.6],...bends,[merge-68,16.6]]});
}
export const raceVenues=Object.freeze({
  yunling:layout(46,40,1,-1,-310,-144,198,343),
  shanghai:layout(56,190,1,-1,-328,-167,217,323),
  monza:layout(53,309,1,-1,-486,-194,235,462),
  spielberg:layout(71,128,1,-1,-451,-147,203,503,[[280,15.3],[340,14.9]]),
  spa:layout(44,124,-1,-1,-205,-114,223,562,[[307,15.4],[368,9.87],[426,9.87],[483,15.4]]),
  silverstone:layout(52,134,1,-1,-370,-130,228,355),
  interlagos:layout(71,60,-1,1,-439,-158,201,904,[[341,14.9],[427,15.5],[497,20.5],[708,17.4]])
});

export const PIT_LIMIT=80/3.6;
export const MAX_GRID=12;
export const pitBox=slot=>-50+16*slot;
export const activeLane=track=>raceVenues[track.id]??raceVenues.yunling;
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

// Distances in the race table always advance in control-line stations.
// The car itself travels the physical length of the separate lane, including
// the curved exit and the lateral distance of the turn into its own stall.
export function pitPath(track,x,box=null,initial=0) {
  const cfg=activeLane(track),{entry,split,limit,release,merge,exit,side,bends}=cfg;
  const edge=track.halfWidth(x),apron=edge-1.85;
  let y=16.6;
  if(x<split)y=blend(x,entry,split,initial*side,apron);
  else if(x<limit)y=blend(x,split,limit,apron,16.6);
  else if(x>merge)y=blend(x,merge,exit,apron,edge*.48);
  else if(x>cfg.wallEnd)y=blend(x,cfg.wallEnd,merge,16.6,apron);
  else if(x>release) {
    for(let j=1;j<bends.length;j++){
      const [d,h]=bends[j];
      if(x<=d){const [prev,k]=bends[j-1];y=blend(x,prev,d,k,h);break;}
    }
  }
  if(box!=null)y+=4.63*ease(1-Math.abs(x-box)/23);
  return side*y;
}

export function pitPose(track,x,box=null,initial=0) {
  const offset=pitPath(track,x,box,initial);
  const rate=pitPath(track,x+.5,box,initial)-pitPath(track,x-.5,box,initial);
  const q=track.at(x,offset),forward=Math.max(.16,1-q.k*offset);
  const yaw=Math.atan2(rate,forward);
  const lengthScale=Math.hypot(forward,rate,q.slope*forward);
  return {...q,roadHeading:q.heading,heading:q.heading+yaw,lengthScale};
}

export function pitStrip(track,x) {
  const cfg=activeLane(track);
  if(x<cfg.split || x>cfg.merge)return null;
  const centre=Math.abs(pitPath(track,x));
  const fast=x>=cfg.wallStart&&x<=cfg.wallEnd;
  const garage=ease((x+129)/22)*ease((187-x)/15);
  // The smoothed inside of La Source has only 11.9 m of radius.
  // Taper the wall, shoulder and lane together, keeping every edge outside
  // the local centre of curvature (otherwise the strip turns inside out).
  const boundary=clamp(centre-2.04,track.id==='spa' && x>310 && x<486?7.82:12,12.4);
  const apron=centre+1.82+.55*ease((centre-10)/3)+6.7*garage;
  return {centre,fast,boundary,apron};
}

export const starterPosition=track=>activeLane(track).start+22;
export function openPit(track,d,side) {
  if(!track.pitLane || side!==activeLane(track).side)return null;
  return pitStrip(track,station(d,track.length));
}
