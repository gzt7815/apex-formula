import {protection} from '../../src/circuits/barriers.js';
import {seated} from './landscape.js';

// Pedestrian crossing on the descent towards T11. Keep the span level,
// with its footings behind the real rail, clear of both braking lines.
function footbridge(track,frame){
  const d=track.fromSurvey(1924),{box,tube,face}=frame({...track.at(d),cross:0});
  const steel='#889398',dark='#353942',wine='#8e2044';
  const rail=(a,b,w=.048)=>tube(a,b,w,w,steel,5);
  box(0,0,6,4.08,38,.35,dark);
  for(let y=-18;y<=18;y+=2)box(0,y,5.85,4.06,.14,.18,'#424754');
  for(const side of [-1,1]){
    const x=side*2.04;
    for(const y of [side*19,side*(Math.max(...[-2,0,2].map(dx=>protection(track,d+dx,side).width))+2.22)]){
      box(0,y,-4,3.6,1.03,4.94,'#838488');
      for(const beam of [-1.46,1.46])box(beam,y,.94,.36,.43,5.07,dark);
      box(0,y,5.47,3.85,.55,.53,dark);
      tube([-1.46,y,1],[1.46,y,5.54],.117,.117,steel,5);
      tube([1.46,y,1],[-1.46,y,5.54],.117,.117,steel,5);
    }
    box(x,0,5.89,.14,38.2,1.63,wine);
    box(x,0,5.84,.19,38.2,.065,'#b4455b');
    for(const h of [7.5,7.81,8.16])rail([x,-19,h],[x,19,h]);
    for(let y=-19;y<=19;y+=2)rail([x,y,7.52],[x,y,8.19],.039);
    // One flight at each end. A shallow steel stringer joins the steps.
    for(let j=0;j<36;j++)box(0,side*(19.15+.3*j),6.01-.17*j,3.91,.307,.18,'#8a8886');
    for(const a of [-1.93,1.93]){
      const edge=(y,h)=>[a,side*y,h];
      face(edge(19,5.73),edge(29.8,-.39),edge(29.8,.12),edge(19,6.24),dark);
      for(const z of [7.1,7.61])rail(edge(19,z),edge(29.8,z-6.12));
      for(let j=0;j<=36;j+=4)rail(edge(19+.3*j,6-.17*j),edge(19+.3*j,7.61-.17*j));
    }
  }
}

// Each deck follows the approach grade. Distances are tied to the survey,
// not the rotating start grid or a time-based animation.
export function motorway(track,b,frame,loc){
  for(const [i,[start,end]] of track.crossings.entries()){
    const ink=i?'#06533e':'#0b356b',pitch=3.35;
    const span=(s,d)=>s*(protection(track,d,s).width+1.46);
    for(let d=start;d<end;d+=pitch){
      const e=Math.min(d+pitch,end),q=track.at(d),r=track.at(e);
      const join=(y,h,v,k,color)=>b.quad(loc(q,y,h),loc(r,y,h),loc(r,v,k),loc(q,v,k),color);
      join(-14,6.35,14,6.35,'#252832');
      join(-14,8.02,14,8.02,'#55575a');
      const {box}=frame(d);
      box(0,0,6.06,.32,27,.28,'#41414a');
      for(const s of [-1,1]){
        const a=span(s,d),c=span(s,e);
        const wall=(h,k,y,tint)=>b.quad(loc(q,a+s*y,h),loc(r,c+s*y,h),
          loc(r,c+s*y,k),loc(q,a+s*y,k),tint);
        wall(-.38,6.45,0,i?'#52433f':'#495158');
        wall(2.44,2.58,-.04,'#71665c');
        wall(4.6,4.77,-.04,'#282e38');
        join(s*5.15,5.76,s*5.81,5.76,'#141d2b');
        join(s*5.15,5.76,s*5.15,6.35,'#414950');
        for(const y of [5.27,5.52]){
          b.quad(loc(q,s*y,5.71,.25),loc(r,s*y,5.71,-.25),
            loc(r,s*(y+.16),5.71,-.25),loc(q,s*(y+.16),5.71,.25),'#fffcef');
        }
        box(.03,a-s*.11,0,.22,.19,6.36,'#34343b');
      }
    }
    for(const d of [start,end]){
      const {box}=frame(d);
      box(0,0,6.29,1.4,72,1.65,'#b5babf');
      box(0,0,5.84,1.65,25,1.36,ink);
      box(0,0,5.76,1.72,25,.1,'#c5d8dd');
      for(const s of [-1,1]){
        const a=span(s,d);
        box(0,a+s*12,-4,2.03,24,10.25,'#88837b');
        box(0,a+s*.6,-2,2,1.1,8.36,'#ccc9b9');
      }
      for(let x=-34;x<=34;x+=3.4)box(0,x,7.97,.12,.12,1.34,'#35414a');
      for(const z of [8.32,9.25])box(0,0,z,.13,70,.1,'#72879c');
    }
  }
  footbridge(track,frame);
  for(const [s,col,w] of [[1522,'#00847b',1.7],[2875,'#ba1926',3.1],[3207,'#f1b421',2.1],
    [4302,'#f3b327',7.7],[4447,'#edb71e',2]]){
    const d=track.fromSurvey(s),{box}=frame(d),ink='#343c47';
    box(0,0,5.64,w,24,1.24,col);
    box(0,0,5.55,w+.18,24,.13,ink);
    for(const side of [-1,1])box(0,side*11,-2,w*.55,.45,7.7,ink);
  }
}

// Curved stepped terraces: use longitudinal stations for the four
// corners of each tread. Straight 16 m boxes leave wedge-shaped gaps
// when their outer row is as much as 30 m off the centreline.
export function bowl(track,rows,b,fans,loc,rng,flags){
  const start=rows[0]?.d-8;
  for(const {d} of rows){
    const a=track.at(d-8),c=track.at(d+8);
    const front=p=>protection(track,p.d,1).width+3.8;
    const left=front(a),right=front(c);
    const slab=(y,z,u,h,color)=>b.quad(loc(a,left+y,z),loc(c,right+y,z),loc(c,right+u,h),loc(a,left+u,h),color);
    slab(0,-8,0,1.78,'#7f8c96');
    const k=Math.round((d-start-8)/16);
    for(let j=0;j<24;j++){
      const y=j*.79+(j>=13?1.5:0),z=1.78+j*.545+(j>=13?.74:0);
      const rail=j===13;
      if(rail){
        slab(y-1.5,z-1.285,y-1.5,z-.84,'#424450');
        slab(y-1.5,z-.84,y,z-.84,'#afb2b3');
      }
      slab(y,z-(rail?.84:.55),y,z,j%2?'#635951':'#635d58');
      slab(y,z,y+.79,z,'#b5aea2');
      const count=26+Math.round(y*.15);
      for(let n=1;n<count;n++){
        if(k%3===2&&n>count-4||rng()<.065)continue;
        const p=track.at(d-8+16*n/count),offset=left+(right-left)*n/count+y+.27;
        seated(fans,(u,h)=>loc(p,offset,z+h,u),rng);
      }
    }
    slab(21.25,-6,21.25,16.55,'#676569');
    slab(21.26,16.53,21.26,17.23,'#b7bab8');
    if(flags&&k%3===1){
      const q=track.at(d),y=front(q)+20;
      const pt=(x,z)=>loc(q,y,z,x);
      b.quad(pt(-.06,15),pt(.06,15),pt(.06,22),pt(-.06,22),'#c3b9a8');
      flags.add((x,z,f)=>loc(q,y+f,22+z,x),3.4,d);
    }
  }
}
