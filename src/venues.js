import { Circuit, wrap, angle } from './circuit.js';
import { routes } from './routes.js';
import { clamp } from './spec.js';

// Distances below are annotations on the source survey, before start-line
// translation. Adjacent turns of the same handedness share a driving cue.
export const venues=[
  {id:'yunling',name:'云岭试车场',place:'中国 · 原创',length:6746,turnCount:17,theme:'#ff7138',description:'长直道与复合弯'},
  {id:'shanghai',name:'上海国际赛车场',place:'中国 · 上海',length:5451,turnCount:16,theme:'#47e8c3',description:'收紧的螺旋弯',source:'cn-2004',shift:222,
    turns:[[78,445,-1,'01–02'],[462,685,1,'03–04'],[906,995,-1,'05'],[1167,1257,-1,'06'],[1510,1815,1,'07'],[1860,2065,-1,'08'],[2120,2300,1,'09–10'],[2730,2788,1,'11'],[2800,3205,-1,'12–13'],[4370,4506,-1,'14–15'],[4760,4810,1,'16']],
    zones:[[0,258],[3480,4410],[5145,5451]],sectors:[0,1680,3460],hills:[[384,2160,5],[2550,4960,4]]},
  {id:'monza',name:'蒙扎国家赛车场',place:'意大利 · 蒙扎',length:5793,turnCount:11,theme:'#fb6050',description:'极速直道与急减速',source:'it-1922',shift:0,
    turns:[[596,640,-1,'01'],[640,698,1,'02'],[752,1410,-1,'03'],[1814,1857,1,'04'],[1857,1912,-1,'05'],[2175,2315,-1,'06'],[2528,2608,-1,'07'],[3620,3682,1,'08'],[3700,3810,-1,'09'],[3810,3880,1,'10'],[4790,5190,-1,'11']],
    zones:[[0,408],[2770,3440],[5320,5793]],sectors:[0,1660,3560],hills:[[344,3590,12],[3760,5400,-3]]},
  {id:'spielberg',name:'红牛环',place:'奥地利 · 施皮尔贝格',length:4318,turnCount:10,theme:'#90aaff',description:'上坡重刹与下坡弯',source:'at-1969',shift:0,
    turns:[[293,359,-1,'01'],[890,1080,1,'02'],[1234,1306,-1,'03'],[2034,2145,-1,'04'],[2158,2340,-1,'05'],[2500,2705,1,'06'],[2820,2994,1,'07'],[3010,3180,-1,'08'],[3600,3725,-1,'09'],[3820,3912,-1,'10']],
    zones:[[0,151],[486,1100],[1410,1890],[4050,4318]],sectors:[0,1160,2760],hills:[[212,3270,58],[3360,3970,-4]]}
];

function sampleRoute(config) {
  const raw=routes[config.source];
  const [lon,lat]=raw[0], mx=111319*Math.cos(lat*Math.PI/180);
  const pts=raw.map(([x,y])=>({x:(x-lon)*mx,y:(y-lat)*111319,d:0}));
  for(let i=1;i<pts.length;i++) {
    const a=pts[i-1],b=pts[i];
    b.d=a.d+Math.hypot(b.x-a.x,b.y-a.y);
  }
  const total=pts.at(-1).d,n=Math.ceil(config.length/2),step=config.length/n;
  let path=Array.from({length:n},(_,i)=>{
    const d=wrap(i*step-config.shift,config.length)*total/config.length;
    const j=pts.findIndex(p=>p.d>d);
    const a=pts[j-1],b=pts[j],t=(d-a.d)/(b.d-a.d);
    return {x:a.x+t*(b.x-a.x),y:a.y+t*(b.y-a.y)};
  });
  // Symmetric low pass, then restore arc-length parametrization. A raw
  // GPS polyline has an infinite steering impulse at every vertex.
  for(let pass=0;pass<9;pass++) path=path.map((_,i)=>{
    let x=0,y=0;
    for(let j=-4;j<=4;j++){const p=path[(i+j+n)%n];x+=p.x;y+=p.y;}
    return {x:x/9,y:y/9};
  });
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
    return {x:x*c+y*s,y:y*c-x*s};
  });
  for(let i=0;i<n;i++) {
    const a=line[(i+n-1)%n],b=line[(i+1)%n];
    line[i].heading=Math.atan2(b.y-a.y,b.x-a.x);
  }
  for(let i=0;i<n;i++) line[i].k=angle(line[(i+1)%n].heading-line[(i+n-1)%n].heading)/(2*step);
  return {line,step,measure:d=>arc[Math.round((d+config.shift)/step)]*scale};
}

// Stay on this stretch's side of the perpendicular bisector of the
// neighbouring track. Propagate tight clearances gradually up each approach.
function clearances(line,step){
  const n=line.length;
  const left=new Float32Array(n).fill(45),right=new Float32Array(n).fill(45);
  for(let i=0;i<n;i++){
    const a=line[i],c=Math.cos(a.heading),s=Math.sin(a.heading);
    for(let j=0;j<n;j+=4){
      const x=line[j].x-a.x,y=line[j].y-a.y;
      const r2=x*x+y*y;
      if(r2>90*90 || r2<16*16) continue;
      const yLocal=y*c-x*s;
      const edge=yLocal>0?left:right;
      edge[i]=Math.min(edge[i],Math.max(12,r2/(2*Math.abs(yLocal))-1.5));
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
    const {line,step,measure}=sampleRoute(config);
    this.line=line;
    this.step=step;
    this.clearance=clearances(line,step);
    this.bends=this.turns=config.turns.map(([a,b,side,label],i)=>{
      const start=measure(a),end=measure(b);
      let peak=.001,apex=start;
      for(let d=start;d<end;d+=step) {
        const k=side*this.at(d).k;
        if(k>peak) {peak=k;apex=d;}
      }
      return {id:i+1,start,end,side,label,apex,radius:1/peak};
    });
  }
  profile(d) {
    for(const [a,b,h] of this.hills) if(d>a && d<b) {
      const f=2*Math.PI/(b-a),t=f*(d-a);
      return {z:h*.5*(1-Math.cos(t)),slope:h*.5*f*Math.sin(t)};
    }
    return {z:0,slope:0};
  }
  at(distance,offset=0) {
    const d=wrap(distance,this.length),t=d/this.step;
    const i=Math.min(this.line.length-1,Math.floor(t)),f=t-i;
    const a=this.line[i],b=this.line[(i+1)%this.line.length];
    const heading=a.heading+angle(b.heading-a.heading)*f;
    const c=Math.cos(heading),s=Math.sin(heading);
    return {x:a.x+f*(b.x-a.x)-offset*s,y:a.y+f*(b.y-a.y)+offset*c,
      k:a.k+(b.k-a.k)*f,c,s,heading,d,offset,...this.profile(d)};
  }
  project(x,y,hint) {
    let best=Infinity,d=0;
    const span=hint==null?this.line.length:18;
    const from=hint==null?0:Math.round(hint/this.step)-9;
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
    return p;
  }
  wall(d) {
    let width=super.wall(d);
    for(const t of this.turns) if(t.radius<42) {
      const gap=Math.max(0,t.start-d,d-t.end);
      width=Math.min(width,13+gap*.16);
    }
    return width;
  }
}
export function venue(id) {
  const config=venues.find(v=>v.id===id);
  return config?.source?new GrandPrix(config):new Circuit();
}
