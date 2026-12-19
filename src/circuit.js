import { clamp, unit } from './spec.js';
import { openPit } from './pit-lane.js';

// Survey coordinates in metres. X is the launch direction, Y is left.
// Each vertex gives the intersection of the tangents and the fillet radius.
const survey = [
  [900,0,96], [900,470,80], [560,470,144], [380,295,135],
  [100,295,152], [-130,570,110], [200,900,210],
  [900,900,65], [900,1030,65], [480,1030,116],
  [330,1145,73], [205,1030,90], [-450,1030,225],
  [-700,740,189], [-700,440,102], [-475,315,86], [-475,0,112],
];
export const HALF = 8, KERB = HALF + 1.35, GRAVEL = 13;
export const wrap = (value, length) => ((value % length) + length) % length;
export const angle = a => Math.atan2(Math.sin(a),Math.cos(a));
const bearing = (p,q) => Math.atan2(q[1]-p[1],q[0]-p[0]);

function fillet(p,i,all) {
  const [x,y,radius] = p;
  const heading = bearing(all.at(i-1),p);
  const turn = angle(bearing(p,all[(i+1)%all.length])-heading);
  const side = Math.sign(turn);
  const trim = radius * Math.tan(Math.abs(turn)/2);
  const ax = x-trim*Math.cos(heading), ay = y-trim*Math.sin(heading);
  return {x:ax, y:ay, heading, turn, radius, side, id:i+1,
    cx:ax-side*radius*Math.sin(heading), cy:ay+side*radius*Math.cos(heading)};
}

function point(piece,t) {
  const a = piece.heading + piece.k*t;
  const c = Math.cos(a), s = Math.sin(a);
  return piece.k ? { x:piece.cx+s/piece.k, y:piece.cy-c/piece.k, heading:a, c, s }
    : { x:piece.x+c*t, y:piece.y+s*t, heading:a, c, s };
}

export class Circuit {
  constructor() {
    this.id='yunling';
    this.name='云岭试车场';
    this.turnCount=17;
    this.pieces = [];
    this.length = 0;
    const add = (p, length, k=0) => {
      p.start=this.length;
      p.end=this.length+=length;
      p.k=k;
      this.pieces.push(p);
      return point(p,length);
    };
    let from={x:0,y:0,heading:0};
    const straight = to => {
      const length=Math.hypot(to.x-from.x,to.y-from.y);
      if(length>1e-5) add(from,length);
    };
    for(const bend of survey.map(fillet)) {
      straight(bend);
      from=add(bend,Math.abs(bend.turn)*bend.radius,bend.side/bend.radius);
    }
    straight({x:0,y:0});
    this.bends = this.pieces.filter(p=>p.k);
    // T8 and T9 share one continuous hairpin and one braking reference.
    this.turns = this.bends.filter(b=>b.id!==9).map(b=>({
      ...b, end:b.id===8 ? this.bends[8].end : b.end,
      label:b.id===8?'08–09':String(b.id).padStart(2,'0'),
    }));
    this.zones = [[this.length-285,this.length],[0,565],
      [this.bends[6].end+35,this.bends[7].start-180]];
    this.sectors=[0,this.bends[4].end,this.bends[11].end,this.length];
  }
  sector(d) { return d<this.sectors[1] ? 1 : d<this.sectors[2] ? 2 : 3; }
  inDRS(d) { return this.zones.some(([a,b])=>d>=a && d<b); }
  next(d) { return this.turns.find(t=>t.end>d) ?? this.turns[0]; }
  inBend(d) { return this.turns.some(t=>d>=t.start && d<t.end); }
  gap(d,b=this.next(d)) { return d>=b.start && d<b.end ? 0 : wrap(b.start-d,this.length); }

  brakeBoard(bend,metres) {
    const p=this.at(bend.start-metres);
    // A chicane has one set of distance boards on its approach. Signs for
    // later turns must never jump across the preceding corner.
    // From Monaco's portal to the chicane the entire approach bends
    // gently to the right. The boards sit on that same continuous rail.
    const quay=this.id==='monaco'&&bend.id===10&&p.d>this.tunnel[1];
    if(this.next(p.d)!==bend || this.inBend(p.d) || Math.abs(p.k)>(quay?.004:.002)) return null;
    return p;
  }

  // Smooth grades with flat start boxes. The renderer and gravity use this profile.
  profile(distance,offset=0) {
    const d=wrap(distance,this.length);
    const hills=[[410,2150,24],[2180,3870,14],[3910,this.length-390,31]];
    let z=0, slope=0;
    for(const [a,b,h] of hills) if(d>a && d<b) {
      const w=2*Math.PI/(b-a), t=(d-a)*w;
      z+=.5*h*(1-Math.cos(t));
      slope+=.5*h*w*Math.sin(t);
    }
    // Original course: roll the surface into the turn, with flat links
    // where the banking of consecutive opposite corners changes sign.
    let cross=0,rate=0;
    for(const b of this.bends){
      if(d<b.start || d>b.end)continue;
      const run=Math.min(65,(b.end-b.start)/2),x=Math.min(d-b.start,b.end-d);
      const theta=Math.PI*unit(x/run);
      const bank=-b.side*Math.min(.072,.00155*run);
      cross=bank*.5*(1-Math.cos(theta));
      rate=bank*.5*Math.sin(theta)*Math.PI/run*(d-b.start<b.end-d?1:-1);
      break;
    }
    const y=clamp(offset,-HALF-2,HALF+2);
    return {z:z+y*cross,slope:slope+y*rate,cross:y===offset?cross:0};
  }
  at(distance,offset=0) {
    const d=wrap(distance,this.length);
    const p=this.pieces.find(p=>d<p.end) ?? this.pieces[0];
    const q=point(p,d-p.start);
    q.x-=q.s*offset;
    q.y+=q.c*offset;
    return {...q,...this.profile(d,offset),d,k:p.k,offset};
  }
  project(x,y,hint) {
    let best=Infinity, distance=0;
    for(const p of this.pieces) {
      if(hint!=null) {
        const a=wrap(hint-p.start,this.length);
        if(a>p.end-p.start+60 && a<this.length-60) continue;
      }
      let t;
      if(!p.k) t=(x-p.x)*Math.cos(p.heading)+(y-p.y)*Math.sin(p.heading);
      else {
        const a=Math.atan2((x-p.cx)*p.side,(p.cy-y)*p.side);
        t=angle(a-p.heading)/p.k;
      }
      t=clamp(t,0,p.end-p.start);
      const q=point(p,t), cost=(q.x-x)**2+(q.y-y)**2;
      if(cost<best){ best=cost; distance=p.start+t; }
    }
    if(hint!=null && best>32**2) return this.project(x,y);
    const result=this.at(distance);
    result.offset=(y-result.y)*result.c-(x-result.x)*result.s;
    Object.assign(result,this.profile(distance,result.offset));
    return result;
  }
  wall(distance) {
    const d=wrap(distance,this.length);
    return 12+9*unit((Math.min(d,this.length-d)-200)/165);
  }
  halfWidth(){return HALF;}
  urbanWeight(d){
    if(this.street)return 1;
    if(!this.urban)return 0;
    const [start,end]=this.urban,t=unit(.5+Math.min(d-start,end-d)/120);
    return t*t*(3-2*t);
  }
  streetAt(d){return this.urbanWeight(d)>=.5;}
  kerb(distance,side=0) { return !!this.kerbSpec(distance,side); }
  kerbSpec(distance,side) {
    // Use the same two-metre panels for the mesh and all wheel samples.
    const step=this.length/Math.ceil(this.length/2);
    const d=(Math.floor(wrap(distance,this.length)/step)+.5)*step;
    // The Monaco tunnel is a continuous paved road between two rails.
    if(this.tunnel&&d>=this.tunnel[0]&&d<=this.tunnel[1])return null;
    if(this.id==='monaco'){
      // The inner red/white strips switch sides twice. The generic
      // outside kerb of T10 previously covered the inside of T11.
      const first=this.turns[9],last=this.turns[10];
      if(d>=first.start-8&&d<last.end+15){
        const left=Math.abs(d-first.apex)<11||Math.abs(d-(last.end-13))<9;
        const right=d>=last.apex-9&&d<=last.apex+20;
        if(side>0?!left:side<0?!right:!left&&!right)return null;
        return {width:1.3,rise:.034,rib:.2};
      }
    }
    if(!this.line) return this.bends.some(b=>d>=b.start-12 && d<=b.end+18)
      ? {width:KERB-HALF,rise:.029,rib:.17} : null;
    // Inner apex kerbs end earlier. Outside exit kerbs cover the path
    // out to the white line. Double kerbs have a raised outer course.
    for(const t of this.turns) {
      const inside=side===t.side;
      const span=t.end-t.start;
      const start=inside?t.start-6:t.start-Math.min(26,span*.25);
      if(d<start || d>t.end+(inside?5:18)) continue;
      if(this.id==='lusail')return {width:inside?1.1:1.45,rise:inside?.031:.018,rib:.28};
      if(this.id==='monza') {
        const chicane=['01','02','04','05','08','09','10'].includes(t.label);
        return {width:inside && chicane?1.62:1.24,rise:inside?.034:.019,rib:.13,
          second:inside && chicane?.033:0};
      }
      if(this.id==='shanghai'){
        const combo=inside && ['01–02','06','09–10','11','16'].includes(t.label)
          && Math.abs(d-t.apex)<46;
        return {width:combo?1.68:1.28,rise:inside?.032:.021,rib:.18,second:combo?.04:0};
      }
      return {width:inside?1.2:1.35,rise:inside?.038:.022,rib:.21};
    }
    return null;
  }
  kerbHeight(d,y) {
    const a=Math.abs(y)-this.halfWidth(d);
    if(a<=0) return 0;
    const spec=this.kerbSpec(d,Math.sign(y));
    if(!spec || a>=spec.width) return 0;
    const u=a/spec.width;
    const top=spec.rise*(1-spec.rib*(1+Math.cos(d*Math.PI)));
    return (top+(spec.second||0)*unit((u-.6)/.18))*unit(Math.min(u,1-u)*6);
  }
  gravelStrip(distance,side) {
    if(this.id==='lusail'&&side){
      const step=this.length/Math.ceil(this.length/2);
      const d=(Math.floor(wrap(distance,this.length)/step)+.5)*step;
      return this.turns.some(t=>side===-t.side&&d>=t.apex&&d<t.end+18)?2.5:0;
    }
    if(this.id!=='spielberg' || !side) return 0;
    const step=this.length/Math.ceil(this.length/2);
    const d=(Math.floor(wrap(distance,this.length)/step)+.5)*step;
    // FIA 2024 Austrian GP. Outside exits only, on the same panels as the
    // painted kerb. The two final bends have a measured 2.5 m gravel strip.
    for(const t of this.turns) if(side===-t.side && d>=t.apex && d<=t.end+18) {
      if(t.id===9 || t.id===10) return 2.5;
      if([1,3,4,6].includes(t.id)) return GRAVEL-this.halfWidth(d)-1.35;
    }
    return 0;
  }
  apron(distance,side=0) {
    const d=wrap(distance,this.length);
    const edge=this.halfWidth(d),kerb=this.kerbSpec(d,side);
    if(this.id==='spa' && side===1 && this.runoff(d,side).raidillon)return edge+2.16;
    if(kerb) return edge+kerb.width+(this.gravelStrip(d,side)?0:.77);
    return edge+(Math.min(d,this.length-d)<210?.78:0);
  }
  // Beyond the kerb/apron and the narrow exit strips. Station limits are
  // approximations. A strip and the main run-off can have different surfaces.
  runoff(distance,side) {
    if(!this.line) return {start:GRAVEL,material:'gravel'};
    // City circuits have pavement right up to the white line. The separate
    // kerb and four-wheel track-limit rules still take precedence.
    if(this.streetAt(distance))return {start:this.halfWidth(distance),material:'asphalt'};
    const step=this.length/Math.ceil(this.length/2);
    const d=(Math.floor(wrap(distance,this.length)/step)+.5)*step;
    // The enlarged tarmac on the left of Raidillon has painted stripes.
    // Its station limits are estimates. Keep the original white-line limits.
    if(this.id==='spa' && side===1) {
      const raidillon=this.turns[2];
      if(d>=raidillon.start-14 && d<=raidillon.end+31)
        return {start:this.halfWidth(d)+2.16,material:'asphalt',raidillon:true};
    }
    for(const t of this.turns){
      if(side===t.side || d<t.start-34 || d>t.end+64)continue;
      if(this.id==='monza' && (t.label==='01' || t.label==='04')){
        // The two escape roads continue beyond the chicane entry.
        const next=this.turns[t.id];
        if(d>=t.start-8 && d<next.end+12) return {start:this.halfWidth(d)+2.5,material:'asphalt'};
      }
      if(this.id==='shanghai'){
        if(t.label==='01–02' && d>t.apex-102) return {start:this.halfWidth(d)+4.2,material:'asphalt'};
        if(t.label==='12–13' && d<t.start+125) return {start:this.halfWidth(d)+2.6,material:'asphalt'};
      }
      if(this.id==='spielberg' && (t.id===9 || t.id===10)) continue;
      if(this.id==='monza' && t.label==='03') continue;
      return {start:GRAVEL,material:'gravel'};
    }
    return {start:GRAVEL,material:'grass'};
  }
  material(distance,offset) {
    const a=Math.abs(offset);
    const edge=this.halfWidth(distance);
    if(a<=edge) return 'asphalt';
    const side=Math.sign(offset),lane=openPit(this,distance,side);
    if(lane && a<=(lane.fast?lane.apron:Math.max(12,lane.apron+.2)))return 'asphalt';
    const kerb=this.kerbSpec(distance,side);
    if(kerb && a<edge+kerb.width) return 'kerb';
    if(kerb && a<edge+kerb.width+this.gravelStrip(distance,side)) return 'gravel';
    if(a<this.apron(distance,side)) return 'asphalt';
    const runoff=this.runoff(distance,side);
    return a<runoff.start?'grass':runoff.material;
  }
}
