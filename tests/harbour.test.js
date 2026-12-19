import test from 'node:test';
import assert from 'node:assert/strict';
import {venue} from '../src/venues.js';
import {RaceSession} from '../src/race.js';
import {garage} from '../src/garage.js';
import {angle} from '../src/circuit.js';
import {DT} from '../src/spec.js';
import {contact,protection} from '../src/barriers.js';

test('Monaco tunnel to Tabac at full throttle with the driving instructor',()=>{
  const t=venue('monaco'),game=new RaceSession('beginner',t,garage[0],{solo:true});
  game.setLesson('follow');
  const [a,b,c]=t.turns.slice(9,12);
  assert.equal(t.turns.length,19);
  assert.deepEqual(t.sectors,[0,t.turns[4].apex-60,t.turns[12].apex-67]);
  assert.ok(t.tunnel[1]<a.start-185&&a.end===b.start&&b.end<c.start);
  assert.deepEqual([a.side,b.side],[1,-1]);
  for(const corner of [a,b]){
    assert.equal(corner.name,'Nouvelle Chicane');
    assert.ok(corner.radius>10&&corner.radius<20);
    assert.ok(t.kerbSpec(corner.apex,corner.side));
    assert.equal(t.kerbSpec(corner.apex,-corner.side),null);
  }
  for(const side of [-1,1])for(let d=a.start-80;d<=b.end+50;d++){
    const edge=contact(t,t.at(d),side);
    assert.ok(Math.abs(edge.angle)<.85,'folded barrier at '+d+' on side '+side);
    assert.ok(edge.width>t.halfWidth(d)+3.38);
    const wall=protection(t,d,side);
    assert.ok((wall.width+(wall.type==='rail'?.18:1.32))*t.at(d).k*side<.95,'folded fence at '+d);
  }
  assert.equal(t.brakeBoard(b,50),null);
  for(const n of [200,150,100,50])assert.ok(t.brakeBoard(a,n),'missing approach board '+n);
  const base=t.at(a.start-40).heading,deg=x=>+(angle(x-base)*180/Math.PI).toFixed(2);
  let left=-Infinity,right=Infinity,entry=0,exit=0;
  const road=[];
  for(let d=Math.round(a.start)-40;d<=b.end+65;d+=4){
    const p=t.at(d),q=game.line.at(d);
    if(d<=b.apex)left=Math.max(left,deg(p.heading));
    else right=Math.min(right,deg(p.heading));
    if(d>a.start&&d<b.end)road.push([d,deg(p.heading),deg(q.direction),Math.round(q.target*3.6)]);
  }
  console.log('HARBOUR road',JSON.stringify(road));
  assert.ok(left>54&&left<76&&left-right>80&&right< -25);
  assert.ok(Math.abs(deg(t.at(b.end+35).heading))<10);
  const points=[];
  let low=Infinity,peak=0,brakeAt;
  for(let i=0;i<110/DT&&game.distance<c.start;i++){
    game.step({axis:0,throttle:1});
    const d=game.distance,s=game.state;
    if(d<t.tunnel[1]-90)continue;
    const speed=s.speed*3.6;
    peak=Math.max(peak,speed);
    if(!brakeAt&&s.brake>.12)brakeAt=Math.round(d);
    if(d<a.start-40||d>b.end+65)continue;
    low=Math.min(low,speed);
    entry=Math.max(entry,deg(s.heading));exit=Math.min(exit,deg(s.heading));
    if(!points.length||d>=points.at(-1)[0]+5)points.push([Math.round(d),Math.round(speed),deg(s.heading),+game.pose.offset.toFixed(1),s.gear]);
  }
  console.log('HARBOUR drive',JSON.stringify({left,right,entry,exit,low,peak,brakeAt,points}));
  assert.ok(peak>240&&low>55&&low<110);
  assert.ok(brakeAt>t.tunnel[1]&&brakeAt<a.apex-90);
  assert.ok(entry>26&&exit< -8,'instructor must steer through both apexes');
  assert.deepEqual(game.lapData.resets,[]);
  assert.equal(game.hits,0);
  assert.ok(game.distance>=c.start);
});

test('Piscine entry, exit and the short kink before La Rascasse retain separate turns',()=>{
  const t=venue('monaco'),game=new RaceSession('beginner',t,garage[0],{solo:true});
  game.setLesson('follow');
  const turns=t.turns.slice(12);
  assert.deepEqual(turns.map(t=>t.side),[1,-1,-1,1,1,-1,-1]);
  const minima=turns.map(()=>Infinity);
  for(let i=0;i<110/DT&&game.distance<turns.at(-1).end;i++){
    game.step({axis:0,throttle:1});
    if(game.distance<turns[0].start)continue;
    const j=turns.findIndex(t=>game.distance>=t.start&&game.distance<t.end);
    if(j>=0)minima[j]=Math.min(minima[j],game.state.speed*3.6);
  }
  console.log('QUAY speed',JSON.stringify(minima.map(Math.round)));
  assert.ok(minima.every(Number.isFinite)&&game.distance>=turns.at(-1).end);
  assert.ok(Math.min(minima[2],minima[3])<Math.min(minima[0],minima[1])-20);
  assert.equal(game.hits,0);
});
