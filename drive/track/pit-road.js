import {activeLane, pitBox, MAX_GRID, pitStrip,pitPose,yasPass,pitWallHeight} from '../../src/circuits/pit-lane.js';
import {livery} from './landmarks.js';
import {texture,title} from '../../model/parts/studio.js';

const white='#fffdf0',gold='#ffd536';
const laneColours=['#09b4aa','#ff7653','#4072cb','#d13c44','#2c3d54','#447459'];
function cones(g,w,h,speed) {
  g.fillStyle='#0b1724';g.fillRect(0,0,w,h);
  g.fillStyle='#fff';g.fillRect(4,4,w/2-8,h-8);
  g.strokeStyle='#dc2033';g.lineWidth=17;
  g.beginPath();g.arc(w/4,h/2,h*.42,0,Math.PI*2);g.stroke();
  title(g,String(speed),w/4,h/2,w*.264,h*.48,'#12171c',false);
  title(g,'PIT',w*.75,h*.38,w*.39,h*.49,white,false);
  title(g,'LANE',w*.75,h*.76,w*.35,h*.215,'#2aded0',false);
}

function entrance(g,w,h,side){
  g.fillStyle='#101824';g.fillRect(0,0,w,h);
  g.lineWidth=8;g.strokeStyle='#faf9f4';g.strokeRect(7,7,w-14,h-14);
  title(g,'PIT IN',w*(side<0?.37:.63),h*.5,w*.55,h*.52,white,false);
  g.translate(w*(side<0?.81:.19),h*.5);g.scale(-side,1);
  g.fillStyle='#34efd3';
  g.beginPath();g.moveTo(-56,-18);g.lineTo(-4,-18);g.lineTo(-4,-49);
  g.lineTo(57,0);g.lineTo(-4,49);g.lineTo(-4,18);g.lineTo(-56,18);g.fill();
}

// Lay out the fast lane, speed lines and service bays in the same frame as
// the tyre change controller. No screen-space substitution for the pit road.
export function drawPitLane(scene,track,light,Batch,mat,loc,solid,marking,asphalt) {
  const cfg=activeLane(track),{side,limit,release,merge,split}=cfg;
  const b=new Batch(light),paint=new Batch(light),metal=new Batch(),signs=new Batch();
  const yas=track.id==='abudhabi'&&track.pitLane;
  const point=(x,y,z=0)=>loc(track.at(x),y*(yas&&x>=yasPass.end?-side:side),z);
  const quad=(mesh,x,end,y0,y1,z,color,a=y0,c=y1,uv=false)=>{
    mesh.quad(point(x,y0,z),point(x,y1,z),point(end,c,z),point(end,a,z),color,
      uv?Math.abs(y1-y0)/9:1,uv?end/9:1,0,uv?x/9:0);
  };
  function stripe(x,l,y,w,color=white,z=.041){
    // At uphill exits a single 13.4 m chord can float several centimetres
    // above the stall. Share integer stations with the lane and use the
    // same subdivision for the apron, its paint and wheel alignment marks.
    const end=x+l;
    while(x<end){
      const to=Math.min(end,Math.floor(x)+1);
      quad(paint,x,to,y,y+w,z,color);
      x=to;
    }
  }
  function box(x,y,z,w,d,h,col){
    const a=x-w/2,j=x+w/2,c=y-d/2,k=y+d/2;
    quad(metal,a,j,c,k,z+h,col);
    for(const [u,v,r,s] of [[a,c,j,c],[j,c,j,k],[j,k,a,k],[a,k,a,c]])
      metal.quad(point(u,v,z),point(r,s,z),point(r,s,z+h),point(u,v,z+h),col);
  }
  if(track.pitLane){
    // The board is on the verge before the branch, well outside the racing
    // surface. The markings then lead through the opening to the speed line.
    const x=split-54,y=track.halfWidth(x)+2.31,board=new Batch();
    box(x,y,.01,.16,.22,2.94,'#64737d');
    const at=(d,z)=>point(x-.092,y+d*side,z);
    board.quad(at(1.68,1.61),at(-1.68,1.61),at(-1.68,2.88),at(1.68,2.88));
    board.mesh(scene,mat(texture(512,192,(g,w,h)=>entrance(g,w,h,side))));
  }
  // Sweeping the whole lane in signed coordinates lets it cross the main
  // circuit at a different height. Build both walls down to the very same
  // road the pilot follows, including the curved ramps at either end.
  function tunnel(x,to,a,c){
    const {roof,daylight}=yasPass;
    const covered=x>=roof&&x<daylight;
    const section=(d,strip)=>{
      // Sweep normal to the *pit* tangent. These tangents diverge by more
      // than thirty degrees as the lane crosses under the first corner.
      const centre=pitPose(track,d);
      centre.c=Math.cos(centre.heading);centre.s=Math.sin(centre.heading);
      return (y,z=0)=>{
        const pt=loc(centre,y,z);
        pt.offset=strip.offset+y;
        return pt;
      };
    };
    const p=section(x,a),q=section(to,c);
    const slab=(mesh,y,r,h,color,uv=false)=>
      mesh.quad(p(y,h),p(r,h),q(r,h),q(y,h),color,uv?(r-y)/7:1,uv?to/7:1,0,uv?x/7:0);
    const face=(y,low,high,color)=>metal.quad(p(y,low),q(y,low),q(y,high),p(y,high),color);
    const w=2.64;
    slab(b,-w,w,.016,covered?'#959fae':'#c1c6ce',true);
    for(const s of [-1,1]){
      slab(paint,1.77*s,1.91*s,.033,white);
      slab(paint,1.93*s,w*s,.028,covered?'#1b7e89':'#13b3b9');
      const y=w*s;
      face(y,.01,.43,'#343b44');
      face(y,.43,.92,'#15acb4');
      face(y,.92,1.04,white);
      const top=pitWallHeight;
      metal.quad(p(y,1.04),q(y,1.04),q(y,top(c)),p(y,top(a)),covered?'#788596':'#b5c2ca');
      metal.quad(p(y,top(a)),q(y,top(c)),q(y+.38*s,top(c)),p(y+.38*s,top(a)),'#e3e6e7');
      if(covered){
        face((w-.012)*s,3.57,3.77,'#454e5d');
        if((x-roof)%10===0){
          face((w-.023)*s,3.60,3.74,'#fbffff');
          slab(metal,1.23*s,1.54*s,4.16,'#e8ffff');
        }
      }
    }
    if(covered){
      slab(metal,-w,w,4.18,'#4f5b67');
      // Seal the outer edge of the deck on both sides of the crossing.
      slab(metal,-w-.37,w+.37,5.56,'#8f979e');
    }
    if(x===roof||to===daylight){
      const f=x===roof?p:q;
      metal.quad(f(-w-.38,4.18),f(w+.38,4.18),f(w+.38,6.91),f(-w-.38,6.91),'#818e98');
      metal.quad(f(-w,4.175),f(w,4.175),f(w,4.425),f(-w,4.425),'#15bdc3');
    }
  }
  const first=track.pitLane?split:limit,last=track.pitLane?merge:release;
  const pavedEdge=p=>track.quay?p.outer+.12:Math.max(12.25,p.apron+.32);
  for(let x=first;x<last;x+=2){
    const to=Math.min(last,x+2),a=pitStrip(track,x),c=pitStrip(track,to);
    if(yas&&x>=yasPass.start&&x<yasPass.end){tunnel(x,to,a,c);continue;}
    const f=track.pitLane&&(!a.fast||!c.fast);
    const edge=track.halfWidth(x),next=track.halfWidth(to);
    const left=f?edge-.12:a.boundary-.21,right=f?next-.12:c.boundary-.21;
    const end=f?pavedEdge(a):a.apron,far=f?pavedEdge(c):c.apron;
    // Add a vertex at the end of the camber before running into the flat boxes.
    const mid=Math.min(end,Math.max(left,edge+2)),mid2=Math.min(far,Math.max(right,next+2));
    if(f || mid>left || mid2>right)quad(b,x,to,left,mid,.016,'#d6d9dd',right,mid2,true);
    quad(b,x,to,mid,Math.max(mid,end),.016,'#d6d9dd',mid2,Math.max(mid2,far),true);
    for(const y of [-1.72,1.62])quad(paint,x,to,a.centre+y,a.centre+y+.13,.033,
      y<0?white:'#e1cc53',c.centre+y,c.centre+y+.13);
    if(a.fast&&c.fast){
      quad(paint,x,to,a.boundary,a.centre-1.79,.031,livery(track.id),c.boundary,c.centre-1.79);
      if(x< -100||x>173)metal.quad(point(x,end,0),point(to,far,0),point(to,far,1.12),point(x,end,1.12),'#bec3c7');
    }
    if(x>limit && x<release && (x-first)%8===0)
      for(const y of [15.91,17.29])stripe(x,1.72,y,.12,'#454849',.024);
    if(f&&(x-first)%6===0){
      const y=a.centre;
      for(const sign of [-1,1])quad(paint,x,x+1.27,y+sign*.87,y+sign*.87+.19,.037,
        x<limit?'#48f5da':white,c.centre,c.centre+.19);
    }
  }
  for(const x of [limit,release]){
    stripe(x-.29,.58,14.1,5.1,white);
    stripe(x+.38,.17,14.1,5.1,livery(track.id));
    box(x,19.21,.01,.108,.09,2.526,'#646e76');
    const y=19.21,half=.68;
    signs.quad(point(x-.061,y+side*half,1.9),point(x-.061,y-side*half,1.9),
      point(x-.061,y-side*half,2.58),point(x-.061,y+side*half,2.58));
  }
  for(let i=0;i<MAX_GRID;i++){
    const x=pitBox(i),col=laneColours[i%laneColours.length];
    stripe(x-6.7,13.4,19,6.45,'#858991',.03);
    stripe(x-6.7,13.4,24.71,.69,col);
    stripe(x-6.7,13.4,19,.21,col);
    for(const n of [-1,1]){
      const y=21.23+1.55*n;
      stripe(x-2.7,5.9,y,.103);
      for(const axle of [-1.63,1.95])stripe(x+axle,.127,y-(n>0?.44:.06),.6,gold);
    }
    stripe(x+3.16,.136,19.65,3.15,gold);
    // Service gantry, pneumatic supply posts and timing lights.
    box(x-4.1,24.05,.02,.29,.29,3.05,'#222935');
    box(x-4.1,22.3,3.02,.41,3.98,.16,'#687587');
    box(x-4.1,21.24,2.62,.486,1.17,.39,col);
    for(const z of [.26,.82,1.38])box(x-2.2,24.37,z,1.5,.68,.52,z===.82?col:'#343e4e');
    for(const offset of [-1,1])box(x-4.1,21.24+offset*.45,2.48,.125,.11,.16,'#ffdd47');
  }
  b.mesh(scene,asphalt);paint.mesh(scene,marking);metal.mesh(scene,solid);
  signs.mesh(scene,mat(texture(512,256,(g,w,h)=>cones(g,w,h,cfg.speedLimit))));
}
