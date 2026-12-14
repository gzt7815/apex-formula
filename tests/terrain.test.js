import test from 'node:test';
import assert from 'node:assert/strict';
import { venue, venues } from '../src/venues.js';
import { protection } from '../src/barriers.js';
import { landscapeFloor, shoulderLimit } from '../src/terrain.js';

test('地表底板低于全程的路面及其斜肩，斯帕和英特拉格斯的谷底也留有余量',()=>{
  const rows=[];
  for(const config of venues.filter(q=>q.source)){
    const track=venue(config.id), floor=landscapeFloor(track);
    let lowest=Infinity,oldCovered=0,minGap=Infinity;
    for(let i=0;i<track.sections.length;i++){
      const d=i*track.step, q=track.at(d);
      lowest=Math.min(lowest,q.z);
      if(q.z<-9)oldCovered++;
      for(const side of [-1,1]){
        for(const y of [0,side*q.edge,side*45])minGap=Math.min(minGap,track.at(d,y).z-floor);
      }
    }
    assert.ok(minGap>=5.99,config.id+' min gap '+minGap);
    if(config.id==='spa'||config.id==='interlagos')assert.ok(oldCovered>100 && floor< -40,config.id);
    if(config.id==='spa'){
      const rouge=track.turns.find(t=>t.label==='02');
      assert.ok(track.at(rouge.apex).z< -18,'the original floor is above the Eau Rouge compression');
      assert.ok(track.at(rouge.apex).z-floor>20,'full Eau Rouge elevation retained');
    }
    rows.push({circuit:config.id,floor,lowest:Math.round(lowest*100)/100,priorCoveredMetres:Math.round(oldCovered*track.step),
      leastVerticalClearance:Math.round(minGap*100)/100});
  }
  console.log('Official road/floor geometry:',JSON.stringify(rows));
});

test('路肩斜坡不会越过邻近赛段的横向净空，也不会倒折过护栏',()=>{
  let shortened=0;
  for(const config of venues.filter(q=>q.source)){
    const track=venue(config.id);
    for(const side of [-1,1]){
      const clearance=side>0?track.clearance.left:track.clearance.right;
      for(let i=0;i<clearance.length;i++){
        const d=i*track.step,inner=protection(track,d,side).width;
        const outer=shoulderLimit(track,d,side,inner);
        assert.ok(inner<=outer+1e-7 && outer<=clearance[i]+1e-7,`${config.id} station ${i} side ${side}`);
        if(outer<44.5)shortened++;
      }
    }
  }
  assert.ok(shortened>100);
  assert.equal(shoulderLimit(venue('yunling'),120,1,17),45);
  console.log('Official capped terrain shoulder stations:',shortened);
});
