import {heights} from './data/earth-heights.js';
import {ridges} from './data/earth-ridges.js';
import {clamp,unit} from '../physics/spec.js';

const cache=new WeakMap(),tau=2*Math.PI;
const lerp=(a,b,t)=>a+(b-a)*t;

// Project public surroundings with the exact same origin, compass basis
// and lap-length calibration as the open circuit centreline.
export function fromWGS84(track,lon,lat) {
  const g=track.geo;
  const a=(lon-g.lon)*g.mx*g.scale,b=(lat-g.lat)*111319*g.scale;
  return {x:a*g.c+b*g.s,y:b*g.c-a*g.s};
}

export function toWGS84(track,x,y) {
  const g=track.geo;
  return {lon:g.lon+(x*g.c-y*g.s)/(g.scale*g.mx),lat:g.lat+(x*g.s+y*g.c)/(g.scale*111319)};
}

// Anchor a 1-arcsecond height field to the road's vertical reference using
// the median residual around the lap. A roof, bridge, tree or crowd in the
// original radar data should not pull the entire site up to its own height.
export function relief(track){
  if(!track.geo||!heights[track.source])return null;
  if(cache.has(track))return cache.get(track);
  const [west,north,w,h,base,raw]=heights[track.source];
  const grid=new Uint16Array(w*h);
  for(let i=0;i<h;i++){
    const line=atob(raw[i]);
    const wide=line.length===w*2;
    for(let j=0;j<w;j++)grid[i*w+j]=wide?line.charCodeAt(j*2)*256+line.charCodeAt(j*2+1):line.charCodeAt(j);
  }
  const g=track.geo;
  function cell(x,y){
    const u=g.lon*3600-west+(x*g.c-y*g.s)*(3600/g.scale/g.mx);
    const v=north-g.lat*3600-(x*g.s+y*g.c)*(3600/g.scale/111319);
    return {u,v};
  }
  function sample(x,y){
    const {u,v}=cell(x,y);
    const col=clamp(u,0,w-1.000001),row=clamp(v,0,h-1.000001);
    const j=Math.floor(col),i=Math.floor(row),k=i*w+j;
    return base+lerp(lerp(grid[k],grid[k+1],col-j),lerp(grid[k+w],grid[k+w+1],col-j),row-i);
  }
  const references=[];
  for(let i=0;i<track.line.length;i+=10){
    const q=track.line[i];
    references.push(sample(q.x,q.y)-track.sections[i].z);
  }
  references.sort((a,b)=>a-b);
  const datum=references[Math.floor(references.length/2)];
  const site={datum,low:base-datum,
    covers(x,y){const {u,v}=cell(x,y);return u>=0&&v>=0&&u<w-1&&v<h-1;},
    at(x,y){return sample(x,y)-datum;}
  };
  cache.set(track,site);
  return site;
}

// Near a barrier the engineered shoulder and the separate race and pit
// surfaces own their height. Fade towards the terrain outside this band.
export function sceneryHeight(site,f){
  // A metric route has no georeferenced raster. Keep its far field
  // above the floor and blend it with the actual shoulder heights below.
  const survey=site?.at(f.x,f.y)??(-2.5+1.8*Math.sin(f.x/92)*Math.cos(f.y/131));
  if(!f.weight)return survey;
  const grade=f.z/f.weight-1.7;
  const t=unit((Math.sqrt(f.near)-47)/105);
  return Math.min(f.top,lerp(grade,survey,t*t*(3-2*t)));
}

// The cylinder is parametrised from world +Z towards +X. The bearing table
// runs clockwise from true north. Each entry is a tangent, not an angle.
export function skyBearing(track,u){
  const turn=.5-u-Math.atan2(track.geo.s,track.geo.c)/tau;
  return turn-Math.floor(turn);
}
export function skylineSlope(track,u,layer){
  const arcs=ridges[track.source];
  if(!arcs)return null;
  const a=arcs[Math.min(layer,arcs.length-1)];
  const t=skyBearing(track,u)*a.length,i=Math.floor(t);
  const v=k=>a[(k+a.length)%a.length];
  const blur=k=>(v(k-1)+v(k)*2+v(k+1))*.25;
  return lerp(blur(i),blur(i+1),t-i)*.001;
}
