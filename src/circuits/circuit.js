import {quayKerb,quayMargin} from './quay.js';
import { unit } from '../physics/spec.js';
import { openPit } from './pit-lane.js';
import {vergeAt} from './verge.js';

export const HALF = 8, GRAVEL = 13;
export const wrap = (value, length) => ((value % length) + length) % length;
export const angle = a => Math.atan2(Math.sin(a),Math.cos(a));
export class Circuit {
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

  wall(distance) {
    const d=wrap(distance,this.length);
    return 12+9*unit((Math.min(d,this.length-d)-200)/165);
  }
  urbanWeight(d){
    if(this.street)return 1;
    if(!this.urban)return 0;
    const [start,end]=this.urban,t=unit(.5+Math.min(d-start,end-d)/120);
    return t*t*(3-2*t);
  }
  streetAt(d){return this.urbanWeight(d)>=.5;}
  pavedToWall(d){
    if(this.id==='montreal'&&(d>3840&&d<4055||d>781&&d<850))return true;
    return this.id==='miami'||this.id==='madrid'||this.streetAt(d);
  }
  kerb(distance,side=0) { return !!this.kerbSpec(distance,side); }
  kerbSpec(distance,side) {
    // Use the same two-metre panels for the mesh and all wheel samples.
    const step=this.length/Math.ceil(this.length/2);
    const d=(Math.floor(wrap(distance,this.length)/step)+.5)*step;
    // The Monaco tunnel is a continuous paved road between two rails.
    if(this.tunnel&&d>=this.tunnel[0]&&d<=this.tunnel[1])return null;
    if(this.quay&&side&&openPit(this,d,side))return null;
    // Baku's narrow climb is a public street between the rails.
    // Keep its edge lines flush. There is no room here for an apron.
    if(this.anderson&&d>=this.anderson[0]-28&&d<=this.anderson[1]+36)return null;
    if(this.castle&&d>=this.castle[0]&&d<this.castle[1])return null;
    // Low braking kerb against the right rail, ending before the
    // public road continues straight past the first left.
    if(this.quay&&side!==1&&d>=this.quay.entry-102&&d<this.quay.entry-5)
      return {braking:true,width:quayMargin(this,d)-.06,rise:.016,rib:.1};
    if(this.quay&&d>=this.quay.start&&d<=this.quay.end)
      return quayKerb(this.quay,d,side);
    // Inner apex kerbs end earlier. Outside exit kerbs cover the path
    // out to the white line. Double kerbs have a raised outer course.
    for(const t of this.turns) {
      const inside=side===t.side||(!side&&!!this.quay);
      const span=t.end-t.start;
      const start=inside?t.start-6:t.start-Math.min(26,span*.25);
      if(d<start || d>t.end+(inside?5:18)) continue;
      if(this.quay){
        // Through the Casino and Fairmont switchbacks, leave the
        // outside as bare street. Fit each kerb to BOTH rail endpoints.
        if(!inside||(!side&&openPit(this,d,t.side)))continue;
        const s=side||t.side;
        const clear=Math.min(vergeAt(this,d-step/2,s),vergeAt(this,d+step/2,s));
        const width=t.id===4?.56:t.id===6?1.06:.91;
        return {width:Math.min(width,clear-.07),rise:t.id===6?.024:.031,rib:.17};
      }
      if(this.id==='madrid'){
        // A low, almost flush inner apron runs right around the bowl.
        // Its two painted zones share the same physical contact strip.
        if(t.id===12)return {width:inside?1.3:.64,rise:inside?.016:.012,rib:.08};
        return {width:inside?1.2:1.16,rise:inside?.032:.018,rib:.19};
      }
      if(['austin','mexico','interlagos'].includes(this.id)){
        const next=this.turns[t.id];
        if(!inside&&next?.side===side&&d>=next.start-6&&d<=next.end+5)continue;
        const us=this.id==='austin',br=this.id==='interlagos';
        const raised=inside&&Math.abs(d-t.apex)<(us?29:21)&&
          (us?[1,3,4,5,6,7,8,9,11,12,13,15,19,20]:br?[2,8,10]:[1,2,5,6,13,14,16]).includes(t.id);
        return {width:raised?1.5:inside?1.17:1.33,rise:inside?.032:.018,rib:.21,
          second:raised?.03:0,paint:raised?us||br?'#f4ca26':'#eb4923':null};
      }
      if(this.id==='silverstone'){
        const raised=inside&&[3,4,7,16,17].includes(t.id)&&Math.abs(d-t.apex)<38;
        return {width:raised?1.58:inside?1.22:1.46,rise:inside?.031:.021,rib:.21,
          second:raised?.029:0,paint:raised?'#d82f29':null};
      }
      if(this.id==='lusail')return {width:inside?1.1:1.5,rise:inside?.029:.018,rib:.21};
      if(['portimao','istanbul','vegas','abudhabi'].includes(this.id)){
        const next=this.turns[t.id];
        if(!inside&&next?.side===side&&d>=next.start-6&&d<=next.end+5)continue;
        const street=this.id==='vegas';
        const raised=inside&&Math.abs(d-t.apex)<22&&
          (this.id==='abudhabi'?[6,7]:this.id==='portimao'?[3,5,11,13]:street?[7,8,9,15]:[4,5,9,13]).includes(t.id);
        return {width:street?1.17:raised?1.47:inside?1.18:1.34,rise:street?.023:inside?.03:.017,
          rib:.19,second:raised?.027:0,paint:raised?this.id==='abudhabi'?'#fb711b':'#eebd23':null};
      }
      if(this.id==='monza') {
        // Where consecutive strips overlap, the next inside apex takes
        // precedence over the previous outside extension.
        const next=this.turns[t.id];
        if(!inside&&next?.side===side&&d>=next.start-6&&d<=next.end+5)continue;
        const chicane=['01','02','04','05','08','09','10'].includes(t.label);
        return {width:inside && chicane?1.62:1.24,rise:inside?.034:.019,rib:.13,
          second:inside && chicane?.033:0,paint:inside&&t.id<=5&&chicane?'#ec7020':null};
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
    if(this.id==='monza'&&side){
      // The chicane exits meet the sand immediately after the last rib.
      const exit=this.turns[side>0?4:1];
      if(distance>exit.apex&&distance<exit.end+18)
        return GRAVEL-this.halfWidth(distance)-1.24;
    }
    if(this.id==='melbourne'&&side>0){
      const exit=this.turns[9];
      if(distance>=exit.apex&&distance<exit.end+17)return 2.5;
    }
    if(this.id==='lusail'&&side){
      const step=this.length/Math.ceil(this.length/2);
      const d=(Math.floor(wrap(distance,this.length)/step)+.5)*step;
      // Two metres behind the outside kerb at the specified exits.
      // In 2025 T14 starts earlier and T6, T10 and T16 also have strips.
      return this.turns.some(t=>[1,2,3,4,5,6,10,12,13,14,15,16].includes(t.id)&&
        side===-t.side&&d>=t.apex-(t.id===14?34:t.id===10?18:0)&&d<t.end+18)?2:0;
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
    // City circuits have pavement right up to the white line. The separate
    // kerb and four-wheel track-limit rules still take precedence.
    if(this.pavedToWall(distance))return {start:this.halfWidth(distance),material:'asphalt'};
    const step=this.length/Math.ceil(this.length/2);
    const d=(Math.floor(wrap(distance,this.length)/step)+.5)*step;
    // The enlarged tarmac on the left of Raidillon has painted stripes.
    // Its station limits are estimates. Keep the original white-line limits.
    if(this.id==='spa' && side===1) {
      const raidillon=this.turns[2];
      if(d>=raidillon.start-14 && d<=raidillon.end+31)
        return {start:this.halfWidth(d)+2.16,material:'asphalt',raidillon:true};
    }
    if(this.id==='spielberg'&&side===1){
      for(const i of [3,9,10]){
        const t=this.turns[i-1];
        if(d<t.apex-28||d>t.end+45)continue;
        const width=this.kerbSpec(d,side)?.width??0;
        // The tricolour starts outboard of the exit gravel, with a
        // narrow drainage verge. The gravel contact has priority.
        const start=i===3?GRAVEL+.18:this.halfWidth(d)+width+2.68;
        return {start,material:'asphalt',flag:true};
      }
    }
    if(this.id==='monza'){
      for(const i of [0,1,3,4]){
        const t=this.turns[i];
        if(d<t.start-5||d>t.end+5||side!==t.side)continue;
        return {start:this.apron(d,side),end:this.halfWidth(d)+5.2,material:'asphalt',island:true};
      }
      if(d>this.turns[9].apex&&d<this.turns[9].end+45&&side===-1||
        d>this.turns[10].apex-30&&d<this.turns[10].end&&side===1)
        return {start:this.apron(d,side),material:'asphalt'};
    }
    if(this.id==='lusail'){
      const gravel=this.gravelStrip(d,side);
      return {start:this.apron(d,side)+gravel,material:'asphalt'};
    }
    if(this.id==='abudhabi'){
      return {start:this.apron(d,side),material:'asphalt'};
    }
    if(this.id==='mexico'&&(d>3540&&d<4135||d>2020&&d<2160&&side<0)||
       this.id==='interlagos'&&(d>429&&d<532&&side<0||d>2310&&d<2435&&side<0||d>3870&&d<4050&&side<0))
      return {start:this.apron(d,side),material:'asphalt'};
    if(this.id==='hungary'){
      const t=this.turns;
      if(side===1&&(d>t[0].start-20&&d<t[0].end+45||d>t[10].apex&&d<t[10].end+48)||
        d>t[5].start-10&&d<t[6].end+3||side===-1&&d>t[12].apex&&d<t[12].end+23)
        return {start:this.apron(d,side),material:'asphalt'};
    }
    // Both Degner exits have gravel directly behind the painted ribbon.
    if(this.id==='suzuka'&&side>0&&d>this.turns[7].apex-8&&d<this.turns[8].end+15)
      return {start:this.apron(d,side),material:'gravel'};
    if(this.id==='silverstone'||this.id==='spa'){
      const left=side>0;
      const paved=this.id==='silverstone'?
        (!left&&d>2088&&d<2328||left&&d>3080&&d<3300||d>5435&&d<5645||left&&d>5650&&d<5840):
        (left&&d>337&&d<483||!left&&d>1040&&d<1205||left&&d>2950&&d<3210||d>6685&&d<6830);
      if(paved){
        const kerb=this.kerbSpec(d,side);
        return {start:this.halfWidth(d)+(kerb?kerb.width+.77:0),material:'asphalt'};
      }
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
        if(['06','11','12–13','14–15'].includes(t.label))
          return {start:this.apron(d,side),material:'asphalt'};
      }
      if(this.id==='portimao'&&[1,2,3,7,8,10,11,14,15].includes(t.id)||this.id==='istanbul')
        return {start:this.apron(d,side),material:'asphalt'};
      if(this.id==='austin'||this.id==='mexico'||this.id==='interlagos')
        return {start:this.apron(d,side),material:'asphalt'};
      if(this.id==='bahrain'&&[1,4,8,10,11,13,14,15].includes(t.id))
        return {start:this.apron(d,side),material:'asphalt'};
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
    if(lane && a<=(lane.fast?lane.apron:lane.outer))return 'asphalt';
    const kerb=this.kerbSpec(distance,side);
    if(kerb && a<edge+kerb.width) return 'kerb';
    if(kerb && a<edge+kerb.width+this.gravelStrip(distance,side)) return 'gravel';
    if(a<this.apron(distance,side)) return 'asphalt';
    const runoff=this.runoff(distance,side);
    return a<runoff.start||a>(runoff.end??Infinity)?'grass':runoff.material;
  }
}
