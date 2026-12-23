import {exposed} from './weather.js';
import { activeLane,gridSlot,MAX_GRID,pitStrip,openPit } from '../../src/circuits/pit-lane.js';
import { angle } from '../../src/circuits/circuit.js';
import { clamp, CAR } from '../../src/physics/spec.js';
import { guideColor,lessonZones } from '../../src/driving/instructor.js';
import { brakeMarker } from '../../src/driving/brake-cue.js';
import { barriers,protection } from '../../src/circuits/barriers.js';

// The same survey and wheel pose as the 3D view, drawn in metres. No secondary
// track geometry, collision rules, timing or input logic in the fallback.
function circuitDrawing(track) {
  const count=Math.ceil(track.length/2);
  const distances=Array.from({length:count+1},(_,i)=>i*track.length/count);
  function path(offset) {
    const p=new Path2D();
    distances.forEach((d,i)=>{
      const q=track.at(d,offset(d));
      i ? p.lineTo(q.x,q.y) : p.moveTo(q.x,q.y);
    });
    p.closePath();
    return p;
  }
  function ribbon(outside,inside) {
    const p=path(outside);
    p.addPath(path(inside));
    return p;
  }
  const tarmac=ribbon(d=>track.apron(d,1),d=>-track.apron(d,-1));
  const shoulder=ribbon(d=>protection(track,d,1).width,d=>-protection(track,d,-1).width);
  const runoff={gravel:new Path2D(),asphalt:new Path2D()};
  const boundaries=Object.fromEntries(Object.keys(barriers).map(id=>[id,new Path2D()]));
  for(const side of [-1,1]){
    let a=track.at(0,side*protection(track,0,side).width);
    for(const d of distances.slice(1)){
      const b=track.at(d,side*protection(track,d,side).width);
      const mid=d-track.length/count/2;
      const path=boundaries[protection(track,mid,side).type];
      const {start,material}=track.runoff(mid,side),bed=runoff[material];
      if(bed && (Math.abs(a.offset)>start || Math.abs(b.offset)>start)){
        const c=track.at(d,side*Math.min(start,Math.abs(b.offset)));
        const e=track.at(d-track.length/count,side*Math.min(start,Math.abs(a.offset)));
        bed.moveTo(a.x,a.y);bed.lineTo(b.x,b.y);bed.lineTo(c.x,c.y);bed.lineTo(e.x,e.y);bed.closePath();
      }
      if(!openPit(track,mid,side)){
        path.moveTo(a.x,a.y);path.lineTo(b.x,b.y);
      }
      a=b;
    }
  }
  const edges=[path(d=>track.halfWidth(d)-.1),path(d=>-track.halfWidth(d)+.1)];
  const kerbs=[new Path2D(),new Path2D(),new Path2D()];
  const strips=new Path2D();
  const stripe=track.length/Math.ceil(track.length/2);
  for(let d=0,j=0;d<track.length;d+=stripe,j++){
    const end=Math.min(d+stripe,track.length);
    for(const side of [-1,1]){
      const spec=track.kerbSpec((d+end)*.5,side);
      if(!spec) continue;
      const left=track.halfWidth(d),right=track.halfWidth(end);
      const quad=[track.at(d,side*left),track.at(end,side*right),
        track.at(end,side*(right+spec.width)),track.at(d,side*(left+spec.width))];
      const p=kerbs[j%(track.id==='monza'?3:2)];
      p.moveTo(quad[0].x,quad[0].y);
      quad.slice(1).forEach(q=>p.lineTo(q.x,q.y));
      p.closePath();
      const width=track.gravelStrip((d+end)*.5,side);
      if(width) {
        const a=track.at(d,side*(left+spec.width+width)),b=track.at(end,side*(right+spec.width+width));
        strips.moveTo(quad[3].x,quad[3].y);strips.lineTo(quad[2].x,quad[2].y);
        strips.lineTo(b.x,b.y);strips.lineTo(a.x,a.y);strips.closePath();
      }
    }
  }
  const grid=new Path2D(),pit=new Path2D(),divider=new Path2D(),line=new Path2D(),underpass=new Path2D();
  if(track.pitLane){
    const {split,merge}=activeLane(track);
    const segment=[];
    const close=()=>{
      if(!segment.length)return;
      for(const q of segment.reverse())pit.lineTo(q.x,q.y);
      pit.closePath();
      segment.length=0;
    };
    let underground=false;
    for(let d=split;d<=merge;d++){
      const strip=pitStrip(track,d),side=strip.side;
      if(strip.under){
        close();
        const p=track.at(d,strip.offset);
        if(underground)underpass.lineTo(p.x,p.y);
        else underpass.moveTo(p.x,p.y);
        underground=true;
        continue;
      }
      underground=false;
      const q=track.at(d,side*strip.apron);
      if(!segment.length)pit.moveTo(q.x,q.y);
      else pit.lineTo(q.x,q.y);
      const w=track.at(d,side*strip.boundary);
      if(segment.length&&strip.fast)divider.lineTo(w.x,w.y);
      else divider.moveTo(w.x,w.y);
      const r=track.at(d,side*(strip.centre+1.9));
      if(!segment.length)line.moveTo(r.x,r.y);
      else line.lineTo(r.x,r.y);
      segment.push(strip.depth?w:track.at(d,side*track.halfWidth(d)));
    }
    close();
  }
  for(let i=0;i<MAX_GRID;i++){
    const {mark,offset}=gridSlot(track,i);
    const q=track.at(mark-1.8,offset);
    grid.moveTo(q.x-1.8*q.c+1.12*q.s,q.y-1.8*q.s-1.12*q.c);
    grid.lineTo(q.x+1.8*q.c+1.12*q.s,q.y+1.8*q.s-1.12*q.c);
    grid.lineTo(q.x+1.8*q.c-1.12*q.s,q.y+1.8*q.s+1.12*q.c);
    grid.lineTo(q.x-1.8*q.c-1.12*q.s,q.y-1.8*q.s+1.12*q.c);
  }
  return {tarmac,shoulder,runoff,boundaries,edges,kerbs,strips,grid,pit,divider,line,underpass};
}

const rivalWheels=[CAR.wheelbase*(1-CAR.frontFraction),-CAR.wheelbase*CAR.frontFraction]
  .flatMap((x,i)=>[-1,1].map(side=>({x,y:side*(i?CAR.rearTrack:CAR.frontTrack)*.5,rotation:0})));

function drawCar(ctx,s,color) {
  ctx.save();
  ctx.translate(s.x,s.y);
  ctx.rotate(s.heading);
  ctx.fillStyle='#10121b8f';
  ctx.beginPath();
  ctx.ellipse(-.12,-.12,2.94,1.14,0,0,2*Math.PI);
  ctx.fill();
  for(const w of s.wheels??rivalWheels){
    ctx.save();
    ctx.translate(w.x,w.y);
    ctx.rotate(w.steer || 0);
    ctx.fillStyle='#15191e';
    ctx.fillRect(-.36,-.205,.72,.41);
    ctx.fillStyle='#a1a09a';
    ctx.fillRect(.29*Math.sin(w.rotation)-.06,-.17,.12,.34);
    ctx.fillStyle='#ecb62c';
    ctx.fillRect(.27,-.19,.065,.38);
    ctx.restore();
  }
  ctx.fillStyle='#141c24';
  ctx.fillRect(2.16,-1.01,.36,2.02);
  ctx.fillRect(-2.66,-.88,.4,1.76);
  ctx.fillStyle=color;
  ctx.beginPath();
  ctx.moveTo(2.47,-.16);ctx.lineTo(.91,-.29);ctx.lineTo(.27,-.68);
  ctx.lineTo(-1.31,-.57);ctx.lineTo(-2.54,-.25);ctx.lineTo(-2.54,.25);
  ctx.lineTo(-1.31,.57);ctx.lineTo(.27,.68);ctx.lineTo(.91,.29);ctx.lineTo(2.47,.16);
  ctx.closePath();ctx.fill();
  ctx.fillStyle='#ffe7c8';
  ctx.fillRect(-.43,-.18,.38,.36);
  ctx.fillStyle=s.drs?'#56e7ae':s.braking?'#ff4f31':'#ed5423';
  ctx.fillRect(-2.69,-.74,.11,1.48);
  ctx.restore();
}

export function createPlanView(container,track) {
  const canvas=document.createElement('canvas');
  const ctx=canvas.getContext('2d',{alpha:false});
  if(!ctx) throw Error('Canvas 2D unavailable');
  canvas.setAttribute('role','img');
  canvas.setAttribute('aria-label',track.name+' · 轻量俯视');
  container.append(canvas);
  container.dataset.renderer='plan';
  const paths=circuitDrawing(track);
  const reducedMotion=matchMedia('(prefers-reduced-motion: reduce)').matches;
  const start=track.at(0);
  let density=1,width=0,height=0,bearing=0,rainTime=0,displacement=0;
  function resize(){
    width=Math.max(1,container.clientWidth);
    height=Math.max(1,container.clientHeight);
    density=Math.min(devicePixelRatio || 1,1.5,Math.sqrt(1700000/(width*height)));
    canvas.width=Math.max(1,Math.round(width*density));
    canvas.height=Math.max(1,Math.round(height*density));
  }
  function draw(session,mode,dt=0,snap=false,rivals=session.rivals,_remainder=0,handRoll=0){
    const s=session.state;
    bearing+=angle(s.heading-bearing)*(snap?1:1-Math.exp(-dt*(reducedMotion?5:8)));
    const scale=clamp(Math.min(width/84,height/112),2.3,7.2)*[1,1.32,.74][mode];
    ctx.setTransform(density,0,0,density,0,0);
    ctx.fillStyle='#182a2a';ctx.fillRect(0,0,width,height);
    ctx.save();
    ctx.translate(width/2,height*.64);
    if(handRoll)ctx.rotate(handRoll);
    ctx.scale(scale,scale);
    const sn=Math.sin(bearing), c=Math.cos(bearing);
    ctx.transform(sn,-c,-c,-sn,0,0);
    ctx.translate(-s.x,-s.y);
    ctx.fillStyle='#345146';ctx.fill(paths.shoulder,'evenodd');
    ctx.fillStyle='#857866';ctx.fill(paths.runoff.gravel);
    ctx.fillStyle='#454b55';ctx.fill(paths.runoff.asphalt);
    ctx.fillStyle=session.wet?'#435467':'#2a303b';ctx.fill(paths.tarmac,'evenodd');
    ctx.fillStyle='#bfa477';ctx.fill(paths.strips);
    ctx.lineJoin='round';ctx.lineCap='round';
    for(const [id,path] of Object.entries(paths.boundaries)){
      ctx.strokeStyle=barriers[id].color;ctx.lineWidth=barriers[id].stroke+.29;
      ctx.stroke(path);
    }
    ctx.fillStyle='#ad483a';ctx.fill(paths.kerbs[0]);
    ctx.fillStyle='#dbc5a9';ctx.fill(paths.kerbs[1]);
    ctx.fillStyle='#20875a';ctx.fill(paths.kerbs[2]);
    if(track.pitLane){
      ctx.fillStyle='#434957';ctx.fill(paths.pit);
      ctx.strokeStyle='#828794';ctx.lineWidth=.54;ctx.stroke(paths.divider);
      ctx.strokeStyle='#e5eaf2';ctx.lineWidth=.13;ctx.stroke(paths.line);
      if(track.id==='abudhabi'){
        ctx.save();
        if(session.guided?.pose.depth){
          ctx.strokeStyle='#303944';ctx.lineWidth=5;ctx.stroke(paths.underpass);
        }
        ctx.setLineDash([2,2]);ctx.lineWidth=.46;ctx.strokeStyle='#39d5ca';
        ctx.stroke(paths.underpass);ctx.restore();
      }
    }
    ctx.strokeStyle='#bec5bc';ctx.lineWidth=.17;
    for(const p of paths.edges) ctx.stroke(p);
    ctx.lineWidth=.13;ctx.stroke(paths.grid);
    ctx.save();ctx.translate(start.x,start.y);ctx.rotate(start.heading);
    for(let i=0;i<20;i++){
      ctx.fillStyle=i%2?'#dce1db':'#68707b';
      const edge=track.halfWidth(0);
      ctx.fillRect(-.42,-edge+i*(2*edge/20),.84,2*edge/20);
    }
    ctx.restore();
    session.spray.sample(s.time,(a,x,y,z,u)=>{
      ctx.globalAlpha=(1-u)*(a.water?.18:a.dust?.25:1);
      ctx.fillStyle=a.water?'#daefff':a.gravel?'#f3cb8e':'#9dd357';
      const size=a.dust||a.water?1+u:Math.max(.23,a.size*4);
      ctx.fillRect(x-size*.5,y-size*.5,size,size);
    });
    ctx.globalAlpha=1;
    const marker=brakeMarker(session);
    const marks=marker?[marker]:session.projection===false&&session.lesson!=='free'?lessonZones(session):[];
    for(const z of marks){
      const p=track.at(z.start);
      ctx.save();ctx.translate(p.x,p.y);ctx.rotate(p.heading);
      ctx.fillStyle='#ff483c';ctx.fillRect(-.55,-track.halfWidth(p.d),1.1,track.halfWidth(p.d)*2);
      ctx.fillStyle='#fff';ctx.fillRect(.55,-track.halfWidth(p.d),.35,track.halfWidth(p.d)*2);
      ctx.restore();
    }
    if(session.guide!=='off'&&!session.guided) {
      for(let d=0;d<165;d+=4){
        const p=session.line.at(session.pose.d+d);
        if(session.guide==='corners' && !p.corner) continue;
        ctx.save();ctx.translate(p.x,p.y);ctx.rotate(p.direction);
        ctx.fillStyle=guideColor(session,p,d);
        ctx.fillRect(-1.3,-.51,2.6,1.02);ctx.restore();
      }
    }
    const cars=Array.isArray(rivals)?rivals:rivals?.cars;
    if(cars)for(const rival of cars)if(!rival.hidden)drawCar(ctx,rival,rival.color);
    const ghost=session.ghost?.car;
    if(ghost?.fade){
      ctx.save();ctx.globalAlpha=.62*ghost.fade;
      drawCar(ctx,ghost,ghost.coach?'#f6d398':'#9bd9ee');
      ctx.restore();
    }
    drawCar(ctx,s,session.vehicle.accent);
    ctx.restore();
    if(!session.wet)return;
    ctx.fillStyle=session.weather==='heavy'?'#607c992e':'#8bacc619';
    ctx.fillRect(0,0,width,height);
    if(!session.surface.rain||!exposed(session))return;
    // Integrate travel instead of multiplying the entire elapsed time by
    // the current speed, which reverses rain under braking.
    const elapsed=Math.min(.1,dt);
    rainTime+=elapsed;
    displacement+=s.speed*elapsed*3;
    const count=(session.weather==='heavy'?360:117)*(reducedMotion?.45:1);
    ctx.beginPath();ctx.lineWidth=1;ctx.strokeStyle='#dcf0ff66';
    for(let i=0;i<count;i++){
      const x=(i*415.76+rainTime*51)%width,y=(i*337.11+rainTime*(195+i%13*14)+displacement)%height;
      ctx.moveTo(x,y);ctx.lineTo(x+1.3,y+4+s.speed*.08);
    }
    ctx.stroke();
  }
  resize();
  // Canvas 2D has no WebGL GPU fence to wait for.
  return {draw,resize,ready:()=>true};
}
