import test from 'node:test';
import assert from 'node:assert/strict';
import {venue} from '../src/venues.js';
import {RaceSession} from '../src/race.js';
import {garage} from '../src/garage.js';
import {angle} from '../src/circuit.js';
import {DT} from '../src/spec.js';

test('Monaco tunnel to Tabac at full throttle with the driving instructor',()=>{
  const t=venue('monaco'),game=new RaceSession('beginner',t,garage[0],{solo:true});
  game.setLesson('follow');
  const [a,b,c]=t.turns.slice(9,12);
  console.log('HARBOUR bends',JSON.stringify([t.tunnel,a,b,c]));
  const base=t.at(a.start-40).heading,deg=x=>+(angle(x-base)*180/Math.PI).toFixed(2);
  const road=[];
  for(let d=Math.round(a.start)-40;d<=b.end+65;d+=4){
    const p=t.at(d),q=game.line.at(d);
    road.push([d,deg(p.heading),+p.k.toFixed(3),+p.z.toFixed(1),+t.halfWidth(d).toFixed(1),deg(q.direction),+q.offset.toFixed(1),Math.round(q.target*3.6)]);
  }
  console.log('HARBOUR road',JSON.stringify(road));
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
    if(!points.length||d>=points.at(-1)[0]+5)points.push([Math.round(d),Math.round(speed),deg(s.heading),+game.pose.offset.toFixed(1),s.gear]);
  }
  console.log('HARBOUR drive',JSON.stringify({low,peak,brakeAt,points}));
  assert.equal(game.hits,0);
  assert.ok(game.distance>=c.start);
});
