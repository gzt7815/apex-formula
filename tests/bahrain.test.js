import test from 'node:test';
import assert from 'node:assert/strict';
import {venue} from '../src/venues.js';
import {garage} from '../src/garage.js';
import {RaceSession} from '../src/race.js';
import {contact,protection} from '../src/barriers.js';
import {angle} from '../src/circuit.js';

const track=venue('bahrain'),[turn,next]=track.turns;
const round=n=>Number(n.toFixed(3));

// Independent of the response solver. Bound the distance to the *finite*
// front face drawn by fencePanel, using axes of the car and panel normal.
// A positive value proves there is that much empty space on at least one
// separating axis. Include a generous full-width nose and tail.
function wallFaces(start,end,side){
  const step=track.length/Math.ceil(track.length/2),panels=[];
  let a;
  for(let i=Math.floor(start/step);i<=Math.ceil(end/step);i++){
    const d=i*step,b=track.at(d,side*protection(track,d,side).width);
    if(a){
      const dx=(b.x-a.x)/2,dy=(b.y-a.y)/2,len=Math.hypot(dx,dy);
      panels.push({x:a.x+dx,y:a.y+dy,dx,dy,c:dx/len,s:dy/len});
    }
    a=b;
  }
  return panels;
}
function freeSpace(panels,q,heading){
  const c=Math.cos(heading),s=Math.sin(heading);
  let gap=Infinity;
  for(const p of panels){
    const x=p.x-q.x,y=p.y-q.y;
    const forward=Math.abs(x*c+y*s)-Math.abs(p.dx*c+p.dy*s)-3.28;
    const across=Math.abs(y*c-x*s)-Math.abs(p.dy*c-p.dx*s)-1.02;
    const normal=Math.abs(y*p.c-x*p.s)-Math.abs(s*p.c-c*p.s)*3.28-Math.abs(c*p.c+s*p.s)*1.02;
    gap=Math.min(gap,Math.max(forward,across,normal));
  }
  return gap;
}

test('巴林 T1 · 右侧路肩上车体与可见护栏分离时不弹车、不扣翼、不判撞墙',()=>{
  const game=new RaceSession('standard',track,garage[0],{solo:true});
  const panels=wallFaces(turn.start-64,next.end+58,-1);
  const rows=[],faults=[];
  let checked=0,kerbs=0,hits=0;
  for(let i=Math.floor(turn.start)-12;i<=Math.ceil(next.start)+2;i+=2){
    const q=track.at(i),wall=contact(track,q,-1);
    rows.push([i,round(q.k),round(q.edge),round(wall.width),round(wall.angle),round(game.line.at(i).offset)]);
  }
  console.log('Sakhir T1',JSON.stringify({turn,next,rows}));
  for(let d=turn.start-12;d<next.start+4;d+=.25){
    const edge=track.halfWidth(d);
    for(const inset of [1.82,1.35,.96,.65,.38,.12,0,-.27,-.56,-.91]){
      const q=track.at(d,inset-edge);
      for(const yaw of [-.47,-.26,-.12,0,.12,.26,.47]){
        const heading=q.heading+yaw;
        const gap=freeSpace(panels,q,heading);
        if(gap<.20)continue;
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
  console.log('Sakhir kerb contacts',JSON.stringify({checked,kerbs,hits,corrections:worst.length,
    farthest:worst[0],impact:worst.find(f=>f.hit),parallel:worst.find(f=>Math.abs(f.yaw)<.05)}));
  assert.ok(checked>12000&&kerbs>2000);
  assert.equal(worst.length,0,JSON.stringify(worst[0]));
  assert.equal(game.state.damage.frontWing+game.state.damage.rearWing,0);
});
