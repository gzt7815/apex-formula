import test from 'node:test';
import assert from 'node:assert/strict';
import { venues,venue } from '../../../src/circuits/venues.js';
import { activeLane,pitPose } from '../../../src/circuits/pit-lane.js';
import { surroundings,plant,within,seatingBay } from '../../../src/circuits/surroundings.js';
import { toWGS84 } from '../../../src/circuits/relief.js';
import { places } from '../../../src/circuits/data/place-data.js';
import { waterfronts } from '../../../src/circuits/data/waterfront-data.js';

test('24 站实际地图与高程共用坐标，建筑和水面不占用主赛道、维修通道和车位',()=>{
  const counts=[],fronts=[];
  for(const {id,source} of venues){
    const track=venue(id);
    track.pitLane=true;
    const plan=surroundings(track);
    if(!source){assert.equal(plan,null);continue;}
    assert.equal(plan,surroundings(track));
    const raw=new Map(places[source].map(r=>[r[0],r]));
    assert.equal(raw.size,places[source].length);
    if(waterfronts[source]){
      const {basins}=waterfronts[source];
      for(const [i,[outer]] of basins.entries())raw.set(-i-1,[-i-1,'w',0,...outer]);
      const basinsDrawn=plan.water.filter(f=>f.waterfront);
      const area=basinsDrawn.reduce((s,f)=>s+f.area,0);
      console.log('Shoreline',id,Math.round(area),basinsDrawn.map(p=>p.id),plan.decks.length,plan.boats.length);
      assert.equal(basinsDrawn.length,basins.length,id+' projected basin clipped');
      assert.ok(area>300000,id+' substantial shoreline');
      if(id==='monaco'||id==='abudhabi'){
        assert.ok(plan.decks.length&&plan.boats.length>=8,id+' waterfront');
        for(const boat of plan.boats){
          for(const t of [-.5,0,.5]){
            const x=boat.x+t*boat.span*boat.c,y=boat.y+t*boat.span*boat.s;
            assert.ok(plan.waterside(x,y)&&!plan.blocked(x,y),id+' moorings');
          }
        }
      }
    }
    assert.ok(plan.built.length>5,id+' has usable buildings');
    if(id==='shanghai')assert.ok(plan.water.length>2);
    if(id==='interlagos')assert.ok(plan.water.some(s=>s.id===138417940));
    if(id==='spa'||id==='monza')assert.ok(plan.woods.length>=8);
    for(const shape of [...plan.woods,...plan.water,...plan.built,...plan.lines]){
      const p=shape.pts[0],g=toWGS84(track,p.x,p.y),r=raw.get(shape.id);
      assert.equal(Math.round(g.lon*1e6),r[3]);assert.equal(Math.round(g.lat*1e6),r[4]);
      assert.ok(shape.pts.every(q=>Number.isFinite(q.x+q.y)));
    }
    let usable=0;
    for(const shape of plan.built.filter(b=>b.kind==='g')){
      let a=shape.pts.at(-1);
      for(const b of shape.pts){
        const bay=seatingBay(track,shape,a,b);
        a=b;
        if(!bay)continue;
        usable++;
        for(const x of [bay.lo+.01,(bay.lo+bay.hi)*.5,bay.hi-.01]){
          for(const y of [.18,bay.depth*.5,bay.depth]){
            const p=bay.position(x,y);
            assert.ok(within(p.x,p.y,shape),id+' seating outside '+shape.id);
          }
        }
      }
    }
    fronts.push([id,usable]);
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
    if(!track.desert)assert.ok(count>0,id+' mapped vegetation');
    assert.ok(count>=0&&count<16500,id+' vegetation count '+count);
    counts.push([id,plan.built.length,plan.water.length,plan.woods.length,plan.lines.length,count]);
  }
  console.log('Placed buildings, water, forests, linear features and sampled trees',JSON.stringify(counts));
  console.log('Mapped grandstand faces',JSON.stringify(fronts));
  assert.ok(fronts.reduce((n,[,k])=>n+k,0)>0);
});

test('看台朝向附近赛道，遇到内凹的后墙就截短座席',()=>{
  const pts=[[0,0],[24,0],[24,11],[18,11],[18,5],[15,5],[15,11],[0,11]].map(([x,y])=>({x,y}));
  const shape={pts,west:0,east:24,south:0,north:11,ccw:true};
  const track={project:x=>({x,y:-50})};
  const front=seatingBay(track,shape,pts[0],pts[1]);
  assert.ok(front.depth<5&&front.depth>4.7);
  assert.equal(seatingBay(track,shape,pts[2],pts[3]),null);
  shape.pts=pts.slice().reverse();shape.ccw=false;
  assert.equal(seatingBay(track,shape,pts[1],pts[0]).depth,front.depth);
});

test('凹形林地的空缺区保持开放',()=>{
  const ring={west:0,east:4,south:0,north:4,pts:[[0,0],[4,0],[4,4],[2,1],[0,4]].map(([x,y])=>({x,y}))};
  assert.equal(within(2,.5,ring),true);assert.equal(within(2,3,ring),false);
  assert.equal(within(-1,-1,ring),false);
});
