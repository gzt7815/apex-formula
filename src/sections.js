import { widths } from './widths.js';
import { clamp } from './spec.js';

// Elevation relative to the timing line in metres. Published extrema and
// landmarks constrain these interpolations. Crossfall is dz/dy (+y left).
// Intermediate stations and individual bank angles are estimates, not scans.
const layouts={
  shanghai:{
    start:188,min:13,max:20,bias:1.12,
    heights:[[0,0],[174,0],[340,.96],[628,6.4],[758,-.18],[913,-.55],[1195,.17],
      [1430,1.2],[1870,-.5],[2180,.1],[2510,1.52],[2915,-.45],[3140,.23],
      [3420,1.2],[3850,-1],[4330,-.76],[4600,.15],[4920,.8],[5220,0],[5451,0]],
    banks:[[0,0],[225,0],[380,.032],[580,.047],[666,0],[746,-.041],[905,-.019],[1060,0],
      [1160,.014],[1250,0],[1380,.033],[1515,0],[1760,-.02],[1910,-.034],[2050,0],
      [2180,.035],[2330,0],[2430,-.028],[2620,0],[2910,-.026],[3010,0],
      [3120,.051],[3230,.103],[3320,.118],[3460,.021],[3600,0],[4470,0],[4640,.031],
      [4790,0],[5010,-.032],[5160,0],[5451,0]]
  },
  monza:{
    start:310,min:10,max:12,bias:1.2,
    heights:[[0,0],[165,0],[640,1.2],[1200,4.3],[1800,8.15],[2250,9.4],[2580,8.5],
      [2810,7.1],[3240,-3.4],[3450,1.6],[3690,3.4],[3880,3.08],[4520,.2],
      [4840,-2.5],[5120,-1.65],[5600,0],[5793,0]],
    banks:[[0,0],[515,0],[610,.024],[640,0],[670,-.028],[733,0],[1010,.029],[1390,.019],
      [1570,0],[1830,-.016],[1860,0],[1895,.02],[2010,0],[2220,.025],[2365,0],
      [2560,.036],[2720,0],[3180,-.008],[3530,0],[3660,-.025],[3750,.019],[3860,-.025],
      [3970,0],[4650,0],[4850,.038],[5000,.044],[5220,.014],[5450,0],[5793,0]]
  },
  spielberg:{
    start:121,min:12,max:13,bias:1.13,
    heights:[[0,0],[172,0],[393,16.8],[585,19.3],[885,33.1],[1303,65],[1570,58.8],
      [2075,37.2],[2270,34.4],[2550,24.2],[2840,12.2],[3080,18.7],
      [3385,29.9],[3670,19.1],[3996,0],[4318,0]],
    banks:[[0,0],[212,0],[332,.029],[442,0],[885,0],[1020,-.019],[1160,0],[1280,.018],
      [1380,0],[1930,0],[2095,-.032],[2190,-.014],[2330,.018],[2440,0],
      [2630,-.04],[2760,0],[2900,-.034],[3000,0],[3110,.019],[3230,0],[3510,0],
      [3660,.038],[3770,0],[3890,.026],[4020,0],[4318,0]]
  }
};

function curve(nodes,d){
  for(let i=1;i<nodes.length;i++){
    const [end,h]=nodes[i];
    if(end<d) continue;
    const [start,z]=nodes[i-1], f=Math.PI/(end-start),a=f*(d-start);
    return [z+(h-z)*.5*(1-Math.cos(a)),(h-z)*.5*f*Math.sin(a)];
  }
  return [0,0];
}

// TUM station zero and our timing line differ. Filter the satellite
// silhouette, rescale for its systematic under-read, then honour the
// published range. Smooth width changes before generating either edge.
export function prepareSections(config,line,step) {
  const spec=layouts[config.id],table=widths[config.id];
  return line.map((_,i)=>{
    const d=i*step;
    const [z,slope]=curve(spec.heights,d);
    const [cross,rate]=curve(spec.banks,d);
    const u=(d+spec.start)/config.length*table.length, j=Math.floor(u);
    let sum=0;
    for(let k=-7;k<=7;k++){
      const a=(j+k+table.length)%table.length;
      sum+=(8-Math.abs(k))*(table[a]+(u-j)*(table[(a+1)%table.length]-table[a]));
    }
    let width=sum*spec.bias/64000;
    if(config.id==='shanghai' && Math.abs(d-4630)<112)
      width=Math.max(width,14+5.8*Math.cos((d-4630)*Math.PI/224)**2);
    return {z,slope,cross,rate,edge:clamp(width,spec.min,spec.max)/2};
  });
}

export function sectionAt(track,d,y=0) {
  const t=d/track.step,i=Math.min(track.sections.length-1,Math.floor(t));
  const a=track.sections[i],b=track.sections[(i+1)%track.sections.length];
  const lerp=k=>a[k]+(t-i)*(b[k]-a[k]);
  const edge=lerp('edge'),cross=lerp('cross');
  const span=clamp(y,-edge-2,edge+2);
  return {edge,z:lerp('z')+span*cross,cross:span===y?cross:0,
    slope:(lerp('slope')+span*lerp('rate'))/Math.max(.45,1-track.line[i].k*span)};
}
