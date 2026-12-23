import test from 'node:test';
import assert from 'node:assert/strict';
import { DrivingSession } from '../../../src/driving/session.js';
import { angle } from '../../../src/circuits/circuit.js';
import { venues, venue } from '../../../src/circuits/venues.js';

// Like the rest of the suite, every imported source module is verified and
// loaded from the revision-stamped official Pages deployment by live.mjs.
for(const [id,length,count,direction] of [
  ['silverstone',5891,18,-1],['spa',7004,19,-1],['interlagos',4309,15,1],
]) test(id+' · GP layout, timing seam, sectors and usable straight zones',()=>{
  const config=venues.find(v=>v.id===id),track=venue(id);
  assert.equal(config.length,length);
  assert.equal(track.turns.length,count);
  assert.equal(track.turnCount,count);
  assert.deepEqual(track.turns.map(b=>Number(b.label)),Array.from({length:count},(_,i)=>i+1));
  assert.ok(track.turns.every((b,i,all)=>b.start<=b.apex && b.apex<b.end &&
    (!i || b.start>=all[i-1].end) && b.side*track.at(b.apex).k>.001));
  const headingChange=track.line.reduce((sum,p)=>sum+p.k*track.step,0);
  assert.ok(Math.abs(headingChange-direction*2*Math.PI)<.03);
  const before=track.at(-.01),after=track.at(.01);
  assert.ok(Math.hypot(after.x-before.x,after.y-before.y)<.03);
  assert.ok(Math.abs(angle(after.heading-before.heading))<.005);
  assert.ok(Math.abs(after.z-before.z)<.005 && Math.abs(after.edge-before.edge)<.005);
  assert.ok(!track.inBend(before.d) && !track.inBend(after.d));
  for(const [d,n] of track.sectors.map((d,i)=>[d,i+1])){
    assert.equal(track.sector(d),n);
    if(d)assert.equal(track.sector(d-.01),n-1);
  }
  for(const [a,b] of track.zones){
    assert.ok(a>=0 && b<=length && b-a>80);
    assert.ok(track.inDRS(a) && !track.inDRS(b));
    for(let d=a;d<b;d+=6) assert.ok(!track.inBend(d) && Math.abs(track.at(d).k)<.006,
      id+' straight station '+d.toFixed(1));
  }
});

test('银石 · 机库直道高速段与 Maggotts–Becketts 连续变向可用于循线练习',()=>{
  const track=venue('silverstone'),game=new DrivingSession('standard',track);
  game.setLesson('follow');
  const [,hangar]=track.zones;
  assert.ok(hangar[1]-hangar[0]>500 && game.plan.demand((hangar[0]+hangar[1])/2)>65);
  const esses=track.turns.slice(9,14);
  assert.deepEqual(esses.map(b=>b.side),[1,-1,1,-1,1]);
  // Controlled rolling entry on the same racing line; the instructor only
  // steers. The test driver leaves a conservative speed margin using pedals.
  const from=esses[0].start-75,to=esses.at(-1).end+60,q=game.line.at(from);
  game.car.reset(37);
  Object.assign(game.state,{x:q.x,y:q.y,heading:q.direction});
  game.pose=track.project(q.x,q.y,q.d);
  const visited=new Set();
  for(let i=0;i<240*35 && game.pose.d<to && !game.hits;i++){
    const s=game.state,d=game.pose.d;
    const v=Math.min(41,.86*game.plan.demand(d+25));
    const error=v-s.speed;
    game.step({throttle:error>0?Math.min(.51,.17+error*.14):.04,
      brake:error<-1?Math.min(.45,(-error-1)*.09):0});
    const bend=esses.find(b=>Math.abs(game.pose.d-b.apex)<9);
    if(bend)visited.add(bend.label);
    assert.ok(Math.abs(game.pose.offset)<track.halfWidth(game.pose.d));
  }
  assert.ok(game.pose.d>=to && game.hits===0 && game.lesson==='follow');
  assert.deepEqual([...visited],esses.map(b=>b.label));
});

test('斯帕与英特拉格斯 · 赛道形状反映各自的坡度特征',()=>{
  const spa=venue('spa'),br=venue('interlagos');
  const apex=(track,label)=>track.turns.find(b=>b.label===label).apex;
  const z=(track,label)=>track.at(apex(track,label)).z;
  const up=spa.at((apex(spa,'02')+apex(spa,'04'))/2).slope;
  assert.ok(up>.11 && z(spa,'04')-z(spa,'02')>20);
  assert.ok(z(spa,'07')-z(spa,'15')>99);
  assert.deepEqual(br.turns.slice(0,3).map(b=>b.side),[1,-1,1]);
  assert.ok(z(br,'01')-z(br,'05')>33 && z(br,'15')-z(br,'12')>14);
});
