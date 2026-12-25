import { places } from './data/place-data.js';
import { waterfronts } from './data/waterfront-data.js';
import { fromWGS84 } from './relief.js';
import { station,activeLane } from './pit-lane.js';
import { protection } from './barriers.js';
import {straightFor,mainBanks} from './start-straight.js';
import { occupied } from './trackside.js';
import {monacoFronts} from './monaco-fronts.js';

// The data is in geographic coordinates. Project only the active circuit.
// Each polygon retains its original way identifier for placement corrections.
function unpack(track,[id,kind,value,...raw]){
  let west=Infinity,south=Infinity,east=-Infinity,north=-Infinity;
  let lon=0,lat=0,twice=0;
  const pts=[];
  for(let i=0;i<raw.length;i+=2){
    lon+=raw[i];lat+=raw[i+1];
    const p=fromWGS84(track,lon/1e6,lat/1e6);
    west=Math.min(west,p.x);east=Math.max(east,p.x);
    north=Math.max(north,p.y);south=Math.min(south,p.y);
    pts.push(p);
  }
  let a=pts.at(-1);
  for(const b of pts){twice+=a.x*b.y-a.y*b.x;a=b;}
  return {id,kind,value:value/10,pts,west,east,north,south,area:Math.abs(twice)/2,ccw:twice>0};
}

export function within(x,y,shape){
  if(x<shape.west||x>shape.east||y<shape.south||y>shape.north)return false;
  let inside=false,a=shape.pts.at(-1);
  for(const b of shape.pts){
    if((a.y>y)!==(b.y>y)&&x<a.x+(b.x-a.x)*(y-a.y)/(b.y-a.y))inside=!inside;
    a=b;
  }
  return inside&&!shape.holes?.some(hole=>within(x,y,hole));
}

function basin(track,rings,id,level){
  const parts=rings.map(points=>unpack(track,[id,'w',0,...points]));
  const [shape,...holes]=parts;
  return {...shape,level,holes,waterfront:true,
    area:shape.area-holes.reduce((a,h)=>a+h.area,0)};
}

export function along(a,b,spacing,visit){
  const n=Math.max(1,Math.ceil(Math.hypot(a.x-b.x,a.y-b.y)/spacing));
  for(let i=0;i<=n;i++){
    const t=i/n;
    if(visit(a.x+(b.x-a.x)*t,a.y+(b.y-a.y)*t,t))return true;
  }
  return false;
}

// Estimate which mapped facades look onto the course. The normal points
// into the footprint, so stairs recede away from traffic. Clip the usable
// rectangle at every change in the back wall, including concave footprints.
export function seatingBay(track,shape,a,b) {
  const length=Math.hypot(b.x-a.x,b.y-a.y);
  if(length<5)return null;
  const u=(b.x-a.x)/length,v=(b.y-a.y)/length;
  const nx=shape.ccw?-v:v,ny=shape.ccw?u:-u;
  const x=(a.x+b.x)/2,y=(a.y+b.y)/2;
  const q=track.project(x,y);
  const distance=Math.hypot(x-q.x,y-q.y);
  if(distance>330||nx*(x-q.x)+ny*(y-q.y)<distance*.65)return null;
  const lo=Math.min(1.45,length*.1),hi=length-lo;
  let depth=14;
  const toLocal=p=>({x:(p.x-a.x)*u+(p.y-a.y)*v,y:(p.x-a.x)*nx+(p.y-a.y)*ny});
  let old=shape.pts.at(-1),p=toLocal(old);
  for(const point of shape.pts){
    const r=toLocal(point);
    if(old!==a||point!==b){
      for(const e of [p,r])if(e.x>=lo&&e.x<=hi&&e.y>0)depth=Math.min(depth,e.y);
      if(Math.abs(p.x-r.x)>1e-6)for(const edge of [lo,hi]){
        const t=(edge-p.x)/(r.x-p.x),y=p.y+(r.y-p.y)*t;
        if(t>=0&&t<=1&&y>0)depth=Math.min(depth,y);
      }
    }
    old=point;p=r;
  }
  if(depth<3.4)return null;
  const position=(s,k)=>({x:a.x+u*s+nx*k,y:a.y+v*s+ny*k});
  const centre=position(length/2,depth*.5);
  if(!within(centre.x,centre.y,shape))return null;
  return {lo,hi,length,depth:depth-.16,position};
}

const key=(i,j)=>i*32768+j;
const bin=x=>Math.floor(x/55);
function index(){
  const cells=new Map();
  return {
    add(item,x1,x2,y1,y2){
      for(let i=bin(x1);i<=bin(x2);i++)for(let j=bin(y1);j<=bin(y2);j++){
        const k=key(i,j);
        if(!cells.has(k))cells.set(k,[]);
        cells.get(k).push(item);
      }
    },
    some(x,y,fn){return cells.get(key(bin(x),bin(y)))?.some(fn)??false;}
  };
}

// The surveyed centreline, interpreted runoffs, detailed stands and garage
// models can differ from contemporary maps. Reserve *both* sides at all
// stations, including where two stretches almost touch.
function corridor(track){
  const mask=index(),sample=[],lane=activeLane(track);
  const grid=straightFor(track),banks=mainBanks(track);
  const fronts=monacoFronts(track);
  for(let d=0;d<track.length;d+=5){
    const q=track.at(d),local=station(d,track.length);
    for(const side of [-1,1]){
      let r=protection(track,d,side).width+4;
      // Keep generic building shells and tree trunks behind the modelled
      // street fronts, without widening the opposite side or the water mask.
      if(fronts.length){
        const facade=fronts.find(f=>f.side===side&&d>=f.start-4&&d<=f.end+4);
        if(facade)r+=facade.gap;
      }
      // Water may sit below a terrace or beyond a gravel trap. It needs
      // clearance from the drivable surfaces, not a stand's roof span.
      let wet=track.halfWidth(d)+9;
      if(track.quay&&d>track.quay.start-32&&d<track.quay.end+127){
        // At the harbour the Armco sits on top of the seawall. Stop
        // reserving a second nine-metre verge behind the parapet.
        wet=track.halfWidth(d)+.95;
        if(side<0&&d>track.quay.start-16&&d<track.quay.end+55)r=Math.max(r,32);
      }
      if(occupied(track.id,d,side))r+=18;
      if(side===lane.side){
        if(local>=Math.min(-60,grid.from)-12&&local<Math.max(140,grid.to)+12)
          r=Math.max(r,grid.face+21);
      }else{
        for(const bank of banks)if(local>=bank.a-10&&local<=bank.b+10)r=Math.max(r,bank.back+8);
        if(track.id==='monaco'&&local>=-151&&local<198)r=Math.max(r,local>128?74:50);
      }
      if(local>=-170&&local<=Math.max(193,lane.start+16))r=Math.max(r,26);
      if((side===lane.side||track.id==='abudhabi'&&local>165)&&local>=lane.split&&local<=lane.merge){
        r=Math.max(r,36);wet=Math.max(wet,32);
      }
      const reach=r+17;
      mask.add({q,side,r,wet},q.x-reach,q.x+reach,q.y-reach,q.y+reach);
    }
    sample.push(q);
  }
  const blocked=(x,y,pad=0,lake=false)=>mask.some(x,y,({q,side,r,wet})=>{
    const u=x-q.x,v=y-q.y;
    return u*u+v*v<((lake?wet:r)+pad)**2&&(v*q.c-u*q.s)*side>=-pad;
  });
  function clips(shape){
    const {pts}=shape;
    let a=pts.at(-1);
    for(const b of pts){
      if(along(a,b,5,shape.kind==='w'?roadPoint:blockedPoint))return true;
      a=b;
    }
    return shape.area>800&&sample.some(p=>within(p.x,p.y,shape));
  }
  const blockedPoint=(x,y)=>blocked(x,y),roadPoint=(x,y)=>blocked(x,y,0,true);
  return {blocked,clips,sample};
}

const plans=new WeakMap();
export function surroundings(track){
  if(!places[track.source])return null;
  if(plans.has(track))return plans.get(track);
  const {blocked,clips,sample}=corridor(track);
  const built=[],water=[],woods=[],lines=[],ground=index(),cover=index();
  const window={west:Infinity,east:-Infinity,south:Infinity,north:-Infinity};
  for(const p of sample){
    window.west=Math.min(window.west,p.x-390);window.east=Math.max(window.east,p.x+390);
    window.north=Math.max(window.north,p.y+390);window.south=Math.min(window.south,p.y-390);
  }
  const coast=waterfronts[track.source];
  if(coast)for(const [i,rings] of coast.basins.entries()){
    const shape=basin(track,rings,-i-1,coast.level);
    if(clips(shape))continue;
    water.push(shape);
    ground.add(shape,shape.west,shape.east,shape.south,shape.north);
  }
  const waterside=(x,y)=>ground.some(x,y,p=>p.waterfront&&within(x,y,p));
  for(const row of places[track.source]){
    const shape=unpack(track,row);
    const {kind,west,east,south,north}=shape;
    if(west>window.east||east<window.west||south>window.north||north<window.south)continue;
    if(kind==='f'){
      woods.push(shape);
      cover.add(shape,west,east,south,north);
    }else if(kind==='s'||kind==='t'){
      lines.push(shape);
    }else if(shape.area>15&&!clips(shape)){
      // Keep a single surface where the expanded lake or harbour extract
      // includes a smaller polygon already present in the building survey.
      if(coast&&shape.pts.some(p=>waterside(p.x,p.y)))continue;
      if(kind==='w')water.push(shape);
      else built.push(shape);
      ground.add(shape,west,east,south,north);
    }
  }
  const paved=(x,y)=>ground.some(x,y,p=>within(x,y,p));
  const wooded=(x,y)=>cover.some(x,y,p=>within(x,y,p));
  const decks=[],boats=[];
  if(coast){
    for(const [i,rings] of coast.decks.entries()){
      const pier=basin(track,rings,i+1,coast.level+.73);
      if(!clips(pier)&&pier.pts.some(p=>waterside(p.x,p.y)))decks.push(pier);
    }
    const basis=Math.atan2(track.geo.s,track.geo.c);
    for(const [lon,lat,a,length] of coast.boats){
      const {x,y}=fromWGS84(track,lon/1e6,lat/1e6);
      const span=length*.1*track.geo.scale,heading=a*.0001-basis;
      const c=Math.cos(heading),s=Math.sin(heading);
      if(![-.5,0,.5].every(t=>waterside(x+c*t*span,y+s*t*span)))continue;
      if(along({x:x-c*span/2,y:y-s*span/2},{x:x+c*span/2,y:y+s*span/2},3,
        (u,v)=>blocked(u,v,span*.13)))continue;
      boats.push({x,y,c,s,span,z:coast.level});
    }
  }
  const plan={built,water,woods,lines,blocked,paved,wooded,window,decks,boats,waterside,coast};
  plans.set(track,plan);
  return plan;
}

// Spacing jitter is deterministic. Never populate an entire forest's
// unbounded extent if only its corner intersects the visible terrain.
export function plant(plan,random,add){
  const {window:w,blocked,paved}=plan,trees=index();
  function put(x,y){
    if(x<w.west||x>w.east||y<w.south||y>w.north||blocked(x,y,11)||paved(x,y))return;
    if(trees.some(x,y,p=>(p.x-x)**2+(p.y-y)**2<49))return;
    trees.add({x,y},x-7,x+7,y-7,y+7);
    add(x,y);
  }
  for(const row of plan.lines)if(row.kind==='t'){
    for(let i=1;i<row.pts.length;i++)along(row.pts[i-1],row.pts[i],12,put);
  }
  for(const wood of plan.woods){
    const step=17;
    for(let j=Math.max(wood.south,w.south);j<Math.min(wood.north,w.north);j+=step){
      for(let i=Math.max(wood.west,w.west);i<Math.min(wood.east,w.east);i+=step){
        const x=i+random()*step,y=j+random()*step;
        if(within(x,y,wood))put(x,y);
      }
    }
  }
}
