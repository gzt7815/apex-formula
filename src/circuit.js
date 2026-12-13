import { clamp, unit } from './spec.js';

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
    if(this.next(p.d)!==bend || this.inBend(p.d) || Math.abs(p.k)>.002) return null;
    return p;
  }

  // Smooth grades with flat start boxes. The renderer and gravity use this profile.
  profile(distance) {
    const d=wrap(distance,this.length);
    const hills=[[410,2150,24],[2180,3870,14],[3910,this.length-390,31]];
    let z=0, slope=0;
    for(const [a,b,h] of hills) if(d>a && d<b) {
      const w=2*Math.PI/(b-a), t=(d-a)*w;
      z+=.5*h*(1-Math.cos(t));
      slope+=.5*h*w*Math.sin(t);
    }
    return {z,slope};
  }
  at(distance,offset=0) {
    const d=wrap(distance,this.length);
    const p=this.pieces.find(p=>d<p.end) ?? this.pieces[0];
    const q=point(p,d-p.start);
    q.x-=q.s*offset;
    q.y+=q.c*offset;
    return {...q,...this.profile(d),d,k:p.k,offset};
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
    return result;
  }
  wall(distance) {
    const d=wrap(distance,this.length);
    return 12+9*unit((Math.min(d,this.length-d)-200)/165);
  }
  kerb(distance) {
    // Use the same two-metre panels for the mesh and all wheel samples.
    const step=this.length/Math.ceil(this.length/2);
    const d=(Math.floor(wrap(distance,this.length)/step)+.5)*step;
    return this.bends.some(b=>d>=b.start-12 && d<=b.end+18);
  }
  gravelStrip(distance,side) {
    if(this.id!=='spielberg' || !side) return 0;
    const step=this.length/Math.ceil(this.length/2);
    const d=(Math.floor(wrap(distance,this.length)/step)+.5)*step;
    // FIA 2024 Austrian GP. Outside exits only, on the same panels as the
    // painted kerb. The two final bends have a measured 2.5 m gravel strip.
    for(const t of this.turns) if(side===-t.side && d>=t.apex && d<=t.end+18) {
      if(t.id===9 || t.id===10) return 2.5;
      if([1,3,4,6].includes(t.id)) return GRAVEL-KERB;
    }
    return 0;
  }
  apron(distance,side=0) {
    const d=wrap(distance,this.length);
    if(this.gravelStrip(d,side)) return KERB;
    return this.kerb(d)?KERB+.77:Math.min(d,this.length-d)<210?HALF+.78:HALF;
  }
  material(distance,offset) {
    const a=Math.abs(offset);
    if(a<=HALF) return 'asphalt';
    if(a<KERB && this.kerb(distance)) return 'kerb';
    const side=Math.sign(offset);
    if(a>=KERB && a<KERB+this.gravelStrip(distance,side)) return 'gravel';
    if(a<this.apron(distance,side)) return 'asphalt';
    if(a<GRAVEL) return 'grass';
    return 'gravel';
  }
}
