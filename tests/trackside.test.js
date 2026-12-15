import test from 'node:test';
import assert from 'node:assert/strict';
import {venues,venue} from '../src/venues.js';
import {protection} from '../src/barriers.js';
import {terraceGroups,occupied} from '../src/trackside.js';
import {pitPose,yasPass} from '../src/pit-lane.js';
import {DrivingSession} from '../src/session.js';

test('亚斯码头一号弯 · 看台地基与下穿通道保持净距',()=>{
  const track=venue('abudhabi');
  track.pitLane=true;
  const groups=terraceGroups(track);
  for(const {rows,side} of groups)for(const {d,setback} of rows){
    const q=track.at(d);
    for(let x=yasPass.start;x<yasPass.end;x++){
      const p=pitPose(track,x),dx=p.x-q.x,dy=p.y-q.y;
      const u=Math.abs(dx*q.c+dy*q.s);
      const v=side*(dy*q.c-dx*q.s);
      assert.ok(u>11.02||v<setback-3.02||v>setback+13.02,'foundation '+d+' lane '+x);
    }
  }
});
test('分站看台 · 各站的前沿与支柱不越过相邻防护墙',()=>{
  for(const {id} of venues.filter(t=>t.source)){
    const track=venue(id),sections=terraceGroups(track);
    assert.ok(sections.filter(g=>g.rows.length).length>=3,id);
    for(const {side,rows,kind} of sections){
      if(['endurance','raidillon'].includes(kind))assert.ok(rows.length,kind);
      for(const {d,setback} of rows){
        const q=track.at(d);
        assert.equal(occupied(id,d,side),true);
        for(const offset of [-1.35,9])for(const x of [-7,0,7]){
          const y=side*(setback+offset);
          const p=track.project(q.x+x*q.c-y*q.s,q.y+x*q.s+y*q.c);
          assert.ok(Math.abs(p.offset)>protection(track,p.d,Math.sign(p.offset)).width,id+' '+d);
        }
      }
    }
    console.log('STANDS',id,sections.map(s=>s.rows.length).join('/'));
  }
});

test('斯帕 Raidillon · 左侧路肩外为铺装区，四轮越线仍作废',()=>{
  const track=venue('spa'),t=track.turns.find(x=>x.label==='03');
  const d=t.apex,edge=track.halfWidth(d),width=track.kerbSpec(d,1).width;
  assert.equal(track.material(d,edge+.5*width),'kerb');
  assert.equal(track.runoff(d,1).raidillon,true);
  for(let y=edge+width+.01;y<protection(track,d,1).width;y+=.1)
    assert.equal(track.material(d,y),'asphalt');
  const game=new DrivingSession('manual',track);
  const p=track.at(d,edge+5);
  Object.assign(game.state,{x:p.x,y:p.y,heading:p.heading});
  game.pose=p;game.started=true;
  game.step({throttle:.05,steer:0});
  assert.ok(game.invalid && !game.hits);
});
