import test from 'node:test';
import assert from 'node:assert/strict';
import {venue} from '../src/venues.js';
import {garage} from '../src/garage.js';
import {RaceSession} from '../src/race.js';
import {protection,railDepth} from '../src/barriers.js';
import {angle} from '../src/circuit.js';

const track=venue('bahrain'),[turn,next]=track.turns;
const round=n=>Number(n.toFixed(3));

// Independent of the response solver. Bound the distance to the *finite*
// front face drawn by fencePanel, using axes of the car and panel normal.
// A positive value proves there is that much empty space on at least one
// separating axis. Enclose the whole car from rear wing (-2.42 m) to
// nose (+2.98 m) with a full two metres of width, even across the tail.
function wallFaces(start,end,side,back=false){
  const step=track.length/Math.ceil(track.length/2),panels=[];
  let a;
  for(let i=Math.floor(start/step);i<=Math.ceil(end/step);i++){
    const d=i*step,b=track.at(d,side*(protection(track,d,side).width+(back?railDepth(track,d,side):0)));
    if(a){
      const dx=(b.x-a.x)/2,dy=(b.y-a.y)/2,len=Math.hypot(dx,dy);
      panels.push({d:d-step/2,x:a.x+dx,y:a.y+dy,dx,dy,c:dx/len,s:dy/len});
    }
    a=b;
  }
  return panels;
}
function freeSpace(panels,q,heading){
  const c=Math.cos(heading),s=Math.sin(heading);
  const cx=q.x+.28*c,cy=q.y+.28*s;
  let gap=Infinity;
  for(const p of panels){
    const x=p.x-cx,y=p.y-cy;
    const forward=Math.abs(x*c+y*s)-Math.abs(p.dx*c+p.dy*s)-2.70;
    const across=Math.abs(y*c-x*s)-Math.abs(p.dy*c-p.dx*s)-1;
    const normal=Math.abs(y*p.c-x*p.s)-Math.abs(s*p.c-c*p.s)*2.70-Math.abs(c*p.c+s*p.s);
    gap=Math.min(gap,Math.max(forward,across,normal));
  }
  return gap;
}

test('巴林 T1 · 右侧路肩上车体与可见护栏分离时不弹车、不扣翼、不判撞墙',()=>{
  const game=new RaceSession('standard',track,garage[0],{solo:true});
  const panels=wallFaces(turn.start-64,next.end+58,-1);
  const faults=[];
  let checked=0,kerbs=0,hits=0,closest={gap:Infinity};
  for(let d=turn.start-12;d<next.start+4;d+=.25){
    const edge=track.halfWidth(d);
    for(const inset of [1.82,1.35,.96,.65,.38,.12,0,-.27,-.56,-.91]){
      const q=track.at(d,inset-edge);
      for(const yaw of [-.47,-.26,-.12,0,.12,.26,.47]){
        const heading=q.heading+yaw;
        const gap=freeSpace(panels,q,heading);
        if(gap<closest.gap)closest={gap,d,inset,yaw};
        const s=game.state;
        const p=game.pose=track.project(q.x,q.y,d);
        Object.assign(s,{x:q.x,y:q.y,heading,speed:21,u:21,v:0,yawRate:0});
        game.hits=0;game.invalid=false;game.impact=null;
        checked++;
        if(game.sample().material.includes('kerb'))kerbs++;
        game.collide();
        const shift=Math.hypot(q.x-s.x,q.y-s.y);
        if(game.hits)hits++;
        if(shift>1e-6||game.invalid||game.hits||s.speed!==21){
          faults.push({d:round(d),offset:round(q.offset),yaw:round(angle(heading-p.heading)),
            gap:round(gap),shift:round(shift),hit:game.hits,kph:round(s.speed*3.6)});
        }
      }
    }
  }
  const worst=faults.sort((a,b)=>b.gap-a.gap);
  console.log('Sakhir kerb contacts',JSON.stringify({checked,kerbs,hits,closest,corrections:worst.length,
    farthest:worst[0],impact:worst.find(f=>f.hit),parallel:worst.find(f=>Math.abs(f.yaw)<.05)}));
  assert.equal(checked,29330);
  assert.ok(kerbs>20000);
  assert.ok(closest.gap>0,JSON.stringify(closest));
  assert.equal(worst.length,0,JSON.stringify(worst[0]));
  assert.equal(game.state.damage.frontWing+game.state.damage.rearWing,0);
});

test('巴林 T1 · 弯心右侧护栏不折返，留出完整路肩和铺装边带',()=>{
  const panels=wallFaces(turn.start,turn.end,-1).concat(wallFaces(turn.apex-8,turn.apex+8,-1,true));
  for(const face of panels){
    const p=track.at(face.d);
    const forward=2*(face.dx*p.c+face.dy*p.s);
    const width=(face.x-p.x)*p.s-(face.y-p.y)*p.c;
    assert.ok(forward>0,JSON.stringify({d:p.d,forward}));
    assert.ok(width>track.apron(face.d,-1)+.75,JSON.stringify({d:p.d,width}));
  }
});

test('巴林 T1 · 连续物理步驶过右侧路肩，车速和位置连续，仍是有效圈',()=>{
  let kerbSteps=0,steps=0,minSpeed=Infinity;
  for(const [d,inset,yaw] of [
    [turn.start+43.75,1.82,-.12], // originally 75.6 → 29.6 km/h in a single tick
    [turn.apex-6,.18,-.14],[turn.apex,0,-.08],[turn.apex+5,.24,-.18]
  ]){
    const game=new RaceSession('standard',track,garage[0],{solo:true});
    const q=track.at(d,inset-track.halfWidth(d)),s=game.car.reset(21);
    Object.assign(s,{x:q.x,y:q.y,heading:q.heading+yaw,yawRate:-.8});
    game.pose=track.project(s.x,s.y,d);
    game.distance=game.pose.d;
    game.started=true;
    game.resetPresentation();
    for(let i=0;i<52;i++){
      const {x,y}=s;
      game.step({steer:-.5,throttle:.12});
      if(game.road.material.includes('kerb'))kerbSteps++;
      steps++;
      minSpeed=Math.min(minSpeed,s.speed);
      assert.ok(Math.hypot(s.x-x,s.y-y)<.10);
      assert.equal(game.hits,0);
      assert.equal(game.invalid,false);
      assert.equal(s.damage.frontWing+s.damage.rearWing,0);
    }
  }
  console.log('Sakhir kerb driving',JSON.stringify({steps,kerbSteps,minKph:round(minSpeed*3.6)}));
  assert.ok(kerbSteps>20&&minSpeed>18);
});

test('巴林 T1 · 正面真正撞上右侧护栏仍会回弹、受损并取消圈速',()=>{
  const panels=wallFaces(turn.apex-19,turn.apex+19,-1);
  for(const offset of [-16,0,16]){
    const face=panels.find(p=>Math.abs(p.d-turn.apex-offset)<=1);
    const game=new RaceSession('standard',track,garage[0],{solo:true});
    const s=game.car.reset(14);
    // Approach to 2 cm short of the face before putting the tip 8 cm past it.
    Object.assign(s,{x:face.x-3*face.s,y:face.y+3*face.c,heading:Math.atan2(-face.c,face.s)});
    const {x,y}=s;
    game.pose=track.project(x,y,face.d);
    game.collide();
    assert.deepEqual([s.x,s.y,s.speed,game.hits,game.invalid],[x,y,14,0,false],JSON.stringify({offset,face,x,y,sx:s.x,sy:s.y}));
    Object.assign(s,{x:face.x-2.90*face.s,y:face.y+2.90*face.c});
    game.pose=track.project(s.x,s.y,face.d);
    game.collide();
    assert.equal(game.hits,1);
    assert.equal(game.impact.side,-1);
    assert.ok(game.invalid&&s.damage.frontWing>0&&s.u<0&&s.speed<14);
  }
});
