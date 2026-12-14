import test from 'node:test';
import assert from 'node:assert/strict';
import { venues,venue } from '../src/venues.js';
import { activeLane,pitPose } from '../src/pit-lane.js';
import { surroundings,plant,within } from '../src/surroundings.js';
import { toWGS84 } from '../src/relief.js';
import { places } from '../src/place-data.js';

test('六站实际地图与高程共用坐标，建筑和水面不占用主赛道、维修通道和车位',()=>{
  const counts=[];
  for(const {id,source} of venues){
    const track=venue(id);
    track.pitLane=true;
    const plan=surroundings(track);
    if(!source){assert.equal(plan,null);continue;}
    assert.equal(plan,surroundings(track));
    const raw=new Map(places[source].map(r=>[r[0],r]));
    assert.equal(raw.size,places[source].length);
    assert.ok(plan.built.length>5,id+' has usable buildings');
    if(id==='shanghai')assert.ok(plan.water.length>2);
    if(id==='interlagos')assert.ok(plan.water.some(s=>s.id===138417940));
    if(id==='spa'||id==='monza')assert.ok(plan.woods.length>=8);
    for(const shape of [...plan.woods,...plan.water,...plan.built,...plan.lines]){
      const p=shape.pts[0],g=toWGS84(track,p.x,p.y),r=raw.get(shape.id);
      assert.equal(Math.round(g.lon*1e6),r[3]);assert.equal(Math.round(g.lat*1e6),r[4]);
      assert.ok(shape.pts.every(q=>Number.isFinite(q.x+q.y)));
    }
    const clear=p=>assert.ok(!plan.paved(p.x,p.y),id+' blocked at '+p.d);
    for(let d=0;d<track.length;d+=2)for(const sign of [-1,0,1])
      clear(track.at(d,sign*track.halfWidth(d)));
    const lane=activeLane(track);
    for(let x=lane.entry;x<lane.exit;x+=1.5){
      const p=pitPose(track,x);
      clear(p);clear(pitPose(track,x,-50));clear(pitPose(track,x,126));
      assert.ok(plan.blocked(p.x,p.y),id+' pit point '+x);
    }
    let seed=4315,count=0;
    plant(plan,()=>((seed=seed*16807%2147483647)/2147483647),(x,y)=>{
      count++;
      assert.ok(!plan.blocked(x,y,10)&&!plan.paved(x,y));
    });
    assert.ok(count>0&&count<16500,id+' vegetation count '+count);
    counts.push([id,plan.built.length,plan.water.length,plan.woods.length,plan.lines.length,count]);
  }
  console.log('Placed buildings, water, forests, linear features and sampled trees',JSON.stringify(counts));
});

test('凹形林地的空缺区保持开放',()=>{
  const ring={west:0,east:4,south:0,north:4,pts:[[0,0],[4,0],[4,4],[2,1],[0,4]].map(([x,y])=>({x,y}))};
  assert.equal(within(2,.5,ring),true);assert.equal(within(2,3,ring),false);
  assert.equal(within(-1,-1,ring),false);
});
