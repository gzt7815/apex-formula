import { Circuit, wrap, angle } from './circuit.js';
import {fitQuay,harbourPlan} from './quay.js';
import { routes } from './data/routes.js';
import { clamp, ambientPressure } from '../physics/spec.js';
import { sectionAt, prepareSections } from './sections.js';
import { additions, calendar } from './calendar.js';

// Route annotations are approximate source stations, not homologation data.
// For courses with an origin, measure from the mapped GP control line.
export const venues=[
  {id:'shanghai',name:'上海国际赛车场',place:'中国 · 上海',length:5451,turnCount:16,theme:'#47e8c3',description:'收紧的螺旋弯',source:'cn-2004',shift:222,
    turns:[[78,445,-1,'01–02'],[462,685,1,'03–04'],[906,995,-1,'05'],[1167,1257,-1,'06'],[1510,1815,1,'07'],[1860,2065,-1,'08'],[2120,2300,1,'09–10'],[2730,2788,1,'11'],[2800,3205,-1,'12–13'],[4370,4506,-1,'14–15'],[4760,4810,1,'16']],
    zones:[[0,258],[3480,4410],[5145,5451]],sectors:[0,1430,2999]},
  {id:'monza',name:'蒙扎国家赛车场',place:'意大利 · 蒙扎',length:5793,turnCount:11,theme:'#fb6050',description:'极速直道与急减速',source:'it-1922',shift:0,
    layoutId:'monza-rettifilo',smoothing:[[642,56,5.15],[1852,55,4.65]],
    guidance:[[641,58,.62],[1857,59,1.24]],
    turns:[[596,640,-1,'01'],[640,698,1,'02'],[752,1410,-1,'03'],[1814,1857,1,'04'],[1857,1912,-1,'05'],[2175,2315,-1,'06'],[2528,2608,-1,'07'],[3620,3682,1,'08'],[3700,3810,-1,'09'],[3810,3880,1,'10'],[4790,5190,-1,'11']],
    zones:[[0,408],[2770,3440],[5320,5793]],sectors:[0,1909,3732]},
  {id:'spielberg',name:'红牛环',place:'奥地利 · 施皮尔贝格',length:4326,turnCount:10,theme:'#90aaff',description:'上坡重刹与下坡弯',source:'at-1969',shift:0,
    turns:[[293,359,-1,'01'],[890,1080,1,'02'],[1234,1306,-1,'03'],[2034,2145,-1,'04'],[2158,2340,-1,'05'],[2500,2705,1,'06'],[2820,2994,1,'07'],[3010,3180,-1,'08'],[3600,3725,-1,'09'],[3820,3912,-1,'10']],
    zones:[[0,151],[486,1100],[1410,1890],[4058,4326]],sectors:[0,1215,2912]},
  {id:'silverstone',name:'银石赛道',place:'英国 · 银石',length:5891,turnCount:18,theme:'#829bff',description:'高速变向与机库直道',source:'gb-1948',origin:3050,
    turns:[[375,510,-1,'01','Abbey'],[535,710,1,'02','Farm Curve'],[845,965,-1,'03','Village'],
      [1000,1120,1,'04','The Loop'],[1135,1300,1,'05','Aintree'],[1885,2085,1,'06','Brooklands'],
      [2095,2345,-1,'07','Luffield'],[2405,2705,-1,'08','Woodcote'],[3012,3237,-1,'09','Copse'],
      [3578,3679,1,'10','Maggotts'],[3685,3801,-1,'11','Maggotts'],[3827,3954,1,'12','Becketts'],
      [3967,4146,-1,'13','Becketts'],[4161,4311,1,'14','Chapel'],[4926,5201,-1,'15','Stowe'],
      [5496,5571,1,'16','Vale'],[5576,5677,-1,'17','Club'],[5677,5851,-1,'18','Club']],
    zones:[[1315,1805],[4341,4916]],sectors:[0,1823,4287]},
  {id:'spa',name:'斯帕-弗朗科尔尚赛道',place:'比利时 · 阿登',length:7004,turnCount:19,theme:'#73d59e',description:'峡谷压缩、陡坡与高速扫弯',source:'be-1925',origin:6855,
    turns:[[359,450,-1,'01','La Source'],[1019,1098,1,'02','Eau Rouge'],[1105,1257,-1,'03','Raidillon'],
      [1259,1344,1,'04','Raidillon'],[2379,2470,-1,'05','Les Combes'],[2470,2563,1,'06','Les Combes'],
      [2614,2729,-1,'07','Malmedy'],[2967,3187,-1,'08','Bruxelles'],[3252,3360,1,'09','Rivage exit'],
      [3767,3929,1,'10','Pouhon'],[3939,4179,1,'11','Pouhon'],[4431,4599,-1,'12','Fagnes'],
      [4599,4756,1,'13','Fagnes'],[4906,5017,-1,'14','Stavelot'],[5109,5276,-1,'15','Courbe Paul Frère'],
      [5802,6037,1,'16','Blanchimont'],[6121,6309,1,'17','Blanchimont'],[6719,6783,-1,'18','Chicane'],
      [6783,6859,1,'19','Chicane']],
    zones:[[0,303],[1683,2349],[6891,7004]],sectors:[0,2254,5074]},
  {id:'interlagos',name:'英特拉格斯赛道',place:'巴西 · 圣保罗',length:4309,turnCount:15,theme:'#f0cb53',description:'反时针布局、塞纳 S 弯与上坡冲线',source:'br-1940',origin:4260,
    turns:[[293,441,1,'01','Senna S'],[441,514,-1,'02','Senna S'],[514,801,1,'03','Curva do Sol'],
      [1384,1519,1,'04','Descida do Lago'],[1532,1734,1,'05','Turn 5'],[1999,2124,-1,'06','Ferradura'],
      [2124,2289,-1,'07','Laranjinha'],[2299,2412,-1,'08','Infield'],[2412,2594,1,'09','Pinheirinho'],
      [2717,2839,-1,'10','Bico do Pato'],[2889,3127,1,'11','Mergulho'],[3239,3352,1,'12','Junção'],
      [3373,3497,1,'13','Subida dos Boxes'],[3509,3799,1,'14','Subida dos Boxes'],[3986,4169,1,'15','Arquibancadas']],
    zones:[[0,253],[831,1314],[4192,4309]],sectors:[0,1236,3179]},
  ...additions
];
export const defaultVenue='monza';
export const rounds=calendar.map((id,i)=>{
  const item=venues.find(v=>v.id===id);
  item.round=i+1;
  return item;
});

// Distance from our control line to survey station zero. These fits use
// independent turn and split references. They are NOT grid offsets.
// Round to one mesh sample when rotating a finished survey, preserving the
// wheel/kerb profile and WGS84 registration on both sides of the seam.
export const origins={bahrain:132,jeddah:24,shanghai:152,monza:288,suzuka:244,miami:116,montreal:-210,portimao:260,
  hungary:296,madrid:234,baku:128,austin:296,lusail:104,abudhabi:86,
  istanbul:208,mexico:38,vegas:78,spielberg:90,singapore:96};
function relocate(track,geo){
  const {line,step}=track,n=line.length;
  const shift=Math.round((origins[track.id]??0)/step);
  if(!shift)return 0;
  const rotate=rows=>rows.slice(-shift).concat(rows.slice(0,-shift));
  const base=line[(n-shift)%n],a=base.heading,c=Math.cos(a),s=Math.sin(a);
  track.line=rotate(line).map(p=>{
    const x=p.x-base.x,y=p.y-base.y;
    const station=x*c+y*s,lateral=y*c-x*s,heading=angle(p.heading-a);
    // Retain exact left/right symmetry on survey tangents. Rounding in
    // longitude projection can otherwise put opposing wheels on different
    // phases of a submillimetre ripple at launch. Never snap the vehicle.
    if(Math.abs(lateral)<1e-6&&Math.abs(heading)<1e-8&&Math.abs(p.k)<1e-8)
      return {x:station,y:0,k:0,heading:0};
    return {x:station,y:lateral,k:p.k,heading};
  });
  track.sections=rotate(track.sections);
  track.geo={...geo,lon:geo.lon+(geo.c*base.x-geo.s*base.y)/(geo.mx*geo.scale),
    lat:geo.lat+(geo.s*base.x+geo.c*base.y)/(111319*geo.scale),
    c:geo.c*c-geo.s*s,s:geo.s*c+geo.c*s};
  return shift*step;
}

function sourcePoints(config){
  // Authored centre lines are already metric and closed. From here on
  // they use the same curvature, clearance and projection as survey data.
  if(config.points){
    let d=0;
    const pts=config.points.map(([x,y],i,points)=>{
      if(i)d+=Math.hypot(x-points[i-1][0],y-points[i-1][1]);
      return {x,y,d};
    });
    return {pts,lon:0,lat:0,mx:111319};
  }
  const raw=config.reverse?routes[config.source].slice().reverse():routes[config.source];
  // Two kinks in the simplified GPS polyline made a car launched on its
  // tangent run off the Rettifilo before T1. Fit one straight between the
  // Alboreto exit and the first chicane, retaining the survey's zero point
  // in latitude. Do this before filtering and WGS84 registration, for the
  // map, physics, pit wall, scenery and racing line alike.
  const survey=config.id==='monza'?raw.map(([x,y])=>{
    if(y<45.615573||y>45.624449||x>9.281905)return [x,y];
    const t=(y-45.615573)/(45.624449-45.615573);
    return [9.280709+(9.281905-9.280709)*t,y];
  }):raw;
  const [lon,lat]=survey[0], mx=111319*Math.cos(lat*Math.PI/180);
  const pts=survey.map(([x,y])=>({x:(x-lon)*mx,y:(y-lat)*111319,d:0}));
  for(let i=1;i<pts.length;i++) {
    const a=pts[i-1],b=pts[i];
    b.d=a.d+Math.hypot(b.x-a.x,b.y-a.y);
  }
  return {pts,lon,lat,mx};
}

// Both previews and the physics line interpolate between the last
// point at or before d and the first point after d. Skip repeated
// coordinates exactly as a strict linear search would.
function after(pts,d){
  let lo=1,hi=pts.length-1;
  while(lo<hi){
    const mid=(lo+hi)>>1;
    if(pts[mid].d>d)hi=mid;
    else lo=mid+1;
  }
  return lo;
}

// Keep the selection grid light. Only the selected event needs sampled
// sections, racing geometry and clearance calculations.
export function outline(config){
  const {pts}=sourcePoints(config),total=pts.at(-1).d;
  const origin=config.origin??0,shift=config.shift??0;
  return {length:config.length,at(distance){
    const d=wrap(distance+origin-shift-(origins[config.id]??0),config.length)*total/config.length;
    const j=after(pts,d),a=pts[j-1],b=pts[j],t=(d-a.d)/(b.d-a.d);
    return {x:a.x+t*(b.x-a.x),y:a.y+t*(b.y-a.y)};
  }};
}
function sampleRoute(config) {
  const {pts,lon,lat,mx}=sourcePoints(config);
  const total=pts.at(-1).d,n=Math.ceil(config.length/2),step=config.length/n;
  const origin=config.origin??0,shift=config.shift??0;
  let path=Array.from({length:n},(_,i)=>{
    const d=wrap(i*step+origin-shift,config.length)*total/config.length;
    const j=after(pts,d);
    const a=pts[j-1],b=pts[j],t=(d-a.d)/(b.d-a.d);
    return {x:a.x+t*(b.x-a.x),y:a.y+t*(b.y-a.y)};
  });
  // Symmetric low pass, then restore arc-length parametrization. A raw
  // GPS polyline has an infinite steering impulse at every vertex.
  // At Fairmont the distance between the two branches is about one filter
  // width. Reconstruct the hairpin with a tangent arc in the source's metre
  // frame. An unconstrained average here would collapse it into a cusp.
  if(config.id==='monaco'){
    const r=14.3,span=Math.PI*r/2,theta=-.81;
    for(let i=0;i<n;i++){
      const u=i*step-1259;
      if(Math.abs(u)>60)continue;
      const t=clamp(u,-span,span),a=theta+t/r;
      const x=194.8+r*Math.cos(a)-(u-t)*Math.sin(a);
      const y=101.8+r*Math.sin(a)+(u-t)*Math.cos(a);
      const f=clamp((60-Math.abs(u))/(60-span),0,1),w=f*f*(3-2*f);
      path[i].x+=w*(x-path[i].x);path[i].y+=w*(y-path[i].y);
    }
  }
  if(config.id==='baku'){
    // The two public-road traces run in opposite directions alongside
    // Mugham. Move both AWAY from the median in the original east/north
    // frame, tapering before the junctions. No vertical separation trick.
    for(let i=0;i<n;i++){
      const d=i*step;
      const ease=t=>.5-.5*Math.cos(Math.PI*clamp(t,0,1));
      const move=8.5*ease((d-1880)/150)*ease((2540-d)/160)
        -9.5*ease((d-4400)/160)*ease((5100-d)/170);
      path[i].x-=.607*move;path[i].y+=.795*move;
    }
  }
  const baseline=config.id==='monaco'?15:9;
  const passes=Math.max(baseline,...(config.smoothing??[]).map(row=>row[2]));
  for(let pass=0;pass<passes;pass++) path=path.map((p,i)=>{
    let x=0,y=0;
    for(let j=-4;j<=4;j++){const q=path[(i+j+n)%n];x+=q.x;y+=q.y;}
    const extra=pass>=baseline;
    let w=extra?0:1;
    if(config.smoothing){
      // Short street chicanes need their two turns to survive smoothing.
      // At fast multi-apex bends spread out the impulse at each sparse
      // map vertex without moving the adjacent braking points.
      const d=i*step*(config.scaleFrom??config.length)/config.length;
      for(const [centre,reach,count] of config.smoothing){
        const t=clamp((Math.abs(d-centre)-reach)/38,0,1),fade=t*t*(3-2*t);
        if(extra)w=Math.max(w,clamp(count-pass,0,1)*(1-fade));
        else if(count<baseline)w=Math.min(w,Math.max(count-pass,fade));
      }
    }
    if(config.id==='monaco'&&pass>0){
      const d=i*step;
      w=clamp((Math.abs(d-1259)-26)/37,0,1);
      const preserve=(centre,reach,passes,blend)=>{
        if(pass<passes-1)return;
        const t=clamp((Math.abs(d-centre)-reach)/blend,0,1);
        w=Math.min(w,Math.max(passes-pass,t*t*(3-2*t)));
      };
      // Piscine's fast left/right entry and slower right/left exit need
      // different radii. Preserve the final turn back onto the grid too.
      preserve(2550,43,5,34);
      preserve(2710,36,2.25,33);
      preserve(3020,39,4,34);
    }
    return {x:p.x+(x/9-p.x)*w,y:p.y+(y/9-p.y)*w};
  });
  if(config.widenRight){
    // Albert Park T6. Taper the extra asphalt along the right side of the
    // original road. Moving both white lines symmetrically would add a
    // spurious strip outside the corner. Follow a single bisector so a
    // rotating normal cannot compress the inner edge on the approach.
    const [apex,reach,metres]=config.widenRight;
    const a=path[Math.round((apex-21)/step)],b=path[Math.round((apex+21)/step)];
    const heading=Math.atan2(b.y-a.y,b.x-a.x);
    for(let i=Math.floor((apex-reach)/step);i<=Math.ceil((apex+reach)/step);i++){
      const q=path[i],t=clamp((i*step-apex)/reach,-1,1);
      const half=q.flare=metres*.25*(1+Math.cos(Math.PI*t));
      q.x+=half*Math.sin(heading);
      q.y-=half*Math.cos(heading);
    }
  }
  if(config.id==='monaco')fitQuay(path,step,{lon,lat,mx});
  const base=path[0],dx=path[1].x-path[n-1].x,dy=path[1].y-path[n-1].y;
  const c=dx/Math.hypot(dx,dy),s=dy/Math.hypot(dx,dy);
  const arc=[0];
  for(let i=0;i<n;i++) {
    const a=path[i],b=path[(i+1)%n];
    arc.push(arc[i]+Math.hypot(b.x-a.x,b.y-a.y));
  }
  let j=0;
  const scale=config.length/arc[n];
  const line=path.map((_,i)=>{
    const d=i*step/scale;
    while(arc[j+1]<d) j++;
    const f=(d-arc[j])/(arc[j+1]-arc[j]),a=path[j],b=path[(j+1)%n];
    const x=(a.x+f*(b.x-a.x)-base.x)*scale,y=(a.y+f*(b.y-a.y)-base.y)*scale;
    const p={x:x*c+y*s,y:y*c-x*s};
    if(config.widenRight)p.flare=(a.flare??0)*(1-f)+(b.flare??0)*f;
    return p;
  });
  for(let i=0;i<n;i++) {
    const a=line[(i+n-1)%n],b=line[(i+1)%n];
    line[i].heading=Math.atan2(b.y-a.y,b.x-a.x);
  }
  for(let i=0;i<n;i++) line[i].k=angle(line[(i+1)%n].heading-line[(i+n-1)%n].heading)/(2*step);
  const measure=config.origin==null?d=>arc[Math.round((d+shift)/step)]*scale:d=>{
    if(d>=config.length)return config.length;
    const u=Math.max(0,d/step),i=Math.floor(u);
    return (arc[i]+(u-i)*(arc[i+1]-arc[i]))*scale;
  };
  const geo={lon:lon+base.x/mx,lat:lat+base.y/111319,mx,c,s,scale};
  return {line,step,measure,geo};
}

// Stay on this stretch's side of the perpendicular bisector of the
// neighbouring track. Propagate tight clearances gradually up each approach.
function clearances(line,step){
  const n=line.length;
  const left=new Float32Array(n).fill(45),right=new Float32Array(n).fill(45);
  // Each candidate within 90 m lies in the same cell or one of its
  // eight neighbours. Retain the original stride, thresholds and taper.
  const cells=new Map(),key=(x,y)=>x+65536*y;
  for(let j=0;j<n;j+=4){
    const p=line[j],k=key(Math.floor(p.x/90),Math.floor(p.y/90));
    if(!cells.has(k))cells.set(k,[]);
    cells.get(k).push(p);
  }
  for(let i=0;i<n;i++){
    const a=line[i],c=Math.cos(a.heading),s=Math.sin(a.heading);
    const centre=key(Math.floor(a.x/90),Math.floor(a.y/90));
    for(let u=-1;u<=1;u++)for(let v=-1;v<=1;v++){
      const points=cells.get(centre+key(u,v));
      if(!points)continue;
      for(const p of points){
        const x=p.x-a.x,y=p.y-a.y;
        const r2=x*x+y*y;
        if(r2>90*90 || r2<16*16)continue;
        const yLocal=y*c-x*s;
        const edge=yLocal>0?left:right;
        edge[i]=Math.min(edge[i],Math.max(12,r2/(2*Math.abs(yLocal))-1.5));
      }
    }
  }
  for(const edge of [left,right]){
    for(let j=0;j<2*n;j++){
      const i=j%n;
      edge[i]=Math.min(edge[i],edge[(i+n-1)%n]+step*.31);
      edge[n-1-i]=Math.min(edge[n-1-i],edge[(n-i)%n]+step*.31);
    }
  }
  return {left,right};
}

class GrandPrix extends Circuit {
  constructor(config) {
    super();
    Object.assign(this,config);
    const {line,step,measure,geo}=sampleRoute(config);
    this.geo=geo;
    this.line=line;
    this.step=step;
    this.pressureKPa=ambientPressure(config.altitude??0);
    this.density=this.pressureKPa/101.325;
    const station=config.origin==null?d=>d:measure;
    this.sections=prepareSections(config,line,step,station);
    const bias=this.surveyShift=relocate(this,geo);
    this.clearance=clearances(this.line,step);
    if(this.id==='monaco')this.quay=harbourPlan(this,measure);
    const shift=d=>measure(d)+bias;
    const L=this.length;
    this.zones=config.zones.flatMap(([a,b])=>{
      const from=station(a)+bias,to=station(b)+bias;
      if(from>=L)return [[from-L,to-L]];
      if(to<=0)return [[from+L,to+L]];
      if(from<0)return [[from+L,L],[0,to]];
      if(to>L)return [[from,L],[0,to-L]];
      return [[from,to]];
    }).sort((a,b)=>a[0]-b[0]).reduce((list,zone)=>{
      if(list.length&&zone[0]<=list.at(-1)[1]+.01)list.at(-1)[1]=Math.max(zone[1],list.at(-1)[1]);
      else list.push(zone);
      return list;
    },[]);
    this.fromSurvey=d=>shift(d*L/(config.scaleFrom??L));
    if(config.decks)this.decks=config.decks.map(([d,angle,width,height,span])=>
      ({d:this.fromSurvey(d),angle:angle*Math.PI/180,width,height,span}));
    if(config.guidance)this.guidance=config.guidance.map(([d,reach,inset])=>[this.fromSurvey(d),reach,inset]);
    if(config.crossings)this.crossings=config.crossings.map(pair=>pair.map(this.fromSurvey));
    if(config.bridge)this.bridge=config.bridge.map(shift);
    if(config.tunnel)this.tunnel=config.tunnel.map(shift);
    if(config.anderson)this.anderson=config.anderson.map(this.fromSurvey);
    if(config.castle)this.castle=config.castle.map(this.fromSurvey);
    if(config.urban)this.urban=config.urban.map(this.fromSurvey);
    this.bends=this.turns=config.turns.map(([a,b,side,label,name],i)=>{
      const start=shift(a),end=shift(b);
      let peak=.001,apex=start;
      for(let d=start;d<end;d+=step) {
        const k=side*this.at(d).k;
        if(k>peak) {peak=k;apex=d;}
      }
      return {id:i+1,start,end,side,label,name,apex,radius:1/peak};
    });
    // Numeric entries are already cumulative control-line metres. Relative
    // diagrams are anchored only after determining the actual curvature peak.
    this.sectors=config.sectors.map(gate=>Array.isArray(gate)?
      this.turns[gate[0]-1][gate[2]??'apex']+gate[1]:gate);
  }
  profile(d,y=0) { return sectionAt(this,wrap(d,this.length),y); }
  halfWidth(d) { return this.profile(d).edge; }
  at(distance,offset=0) {
    const d=wrap(distance,this.length),t=d/this.step;
    const i=Math.min(this.line.length-1,Math.floor(t)),f=t-i;
    const a=this.line[i],b=this.line[(i+1)%this.line.length];
    const heading=a.heading+angle(b.heading-a.heading)*f;
    const c=Math.cos(heading),s=Math.sin(heading);
    return {x:a.x+f*(b.x-a.x)-offset*s,y:a.y+f*(b.y-a.y)+offset*c,
      k:a.k+(b.k-a.k)*f,c,s,heading,d,offset,...sectionAt(this,d,offset)};
  }
  project(x,y,hint) {
    let best=Infinity,d=0;
    // A car running straight through the open harbour junction can pass
    // the bisector of two separated arms of the chicane in one step.
    const reach=this.quay&&hint>=this.quay.start-18&&hint<this.quay.end+18?37:9;
    const span=hint==null?this.line.length:2*reach;
    const from=hint==null?0:Math.round(hint/this.step)-reach;
    for(let j=from;j<from+span;j++) {
      const i=(j+this.line.length)%this.line.length;
      const a=this.line[i],b=this.line[(i+1)%this.line.length];
      const u=b.x-a.x,v=b.y-a.y;
      const f=clamp(((x-a.x)*u+(y-a.y)*v)/(u*u+v*v),0,1);
      const cost=(x-a.x-u*f)**2+(y-a.y-v*f)**2;
      if(cost<best){best=cost;d=(i+f)*this.step;}
    }
    if(best>44**2 && hint!=null) return this.project(x,y);
    const p=this.at(d);
    p.offset=(y-p.y)*p.c-(x-p.x)*p.s;
    Object.assign(p,sectionAt(this,p.d,p.offset));
    return p;
  }
  wall(d) {
    let width=super.wall(d);
    width-=Math.max(0,width-12)*.81*this.urbanWeight(d);
    for(const t of this.turns) if(t.radius<42) {
      const gap=Math.max(0,t.start-d,d-t.end);
      width=Math.min(width,13+gap*.16);
    }
    return width;
  }
}
export function venue(id) {
  if(id?.points)return new GrandPrix(id);
  const config=venues.find(v=>v.id===id)??venues.find(v=>v.id===defaultVenue);
  return new GrandPrix(config);
}
