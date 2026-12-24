import test from 'node:test';
import assert from 'node:assert/strict';
import { venue, venues } from '../../../src/circuits/venues.js';
import { activeLane, pitBox, MAX_GRID } from '../../../src/circuits/pit-lane.js';
import { protection } from '../../../src/circuits/barriers.js';
import { landscapeFloor, shoulderLimit, roadCeiling } from '../../../src/circuits/terrain.js';
import { relief,fromWGS84,toWGS84,skylineSlope,sceneryHeight,skyBearing } from '../../../src/circuits/relief.js';

test('24 站 WGS84 地形与路线共用坐标，天际线闭合，近处地形在路面下方',()=>{
  const summary=[];
  for(const {id,source} of venues){
    const t=venue(id),dem=relief(t);
    if(!source){assert.equal(dem,null);continue;}
    assert.ok(Number.isFinite(dem.datum));
    const east=skyBearing(t,.25-Math.atan2(t.geo.s,t.geo.c)/(2*Math.PI));
    assert.ok(Math.abs(east-.25)<1e-9,id+' sky compass');
    const floor=landscapeFloor(t);
    let min=Infinity,max=-Infinity;
    for(let d=0;d<t.length;d+=12){
      const p=t.at(d),a=toWGS84(t,p.x,p.y),b=fromWGS84(t,a.lon,a.lat);
      assert.ok(Math.hypot(b.x-p.x,b.y-p.y)<1e-6);
      assert.ok(dem.covers(p.x,p.y),id+' outside raster at '+d);
      const z=dem.at(p.x,p.y);min=Math.min(min,z);max=Math.max(max,z);
      assert.ok(z>floor&&Math.abs(z-p.z)<125);
      const near=sceneryHeight(dem,{x:p.x,y:p.y,z:p.z,near:10,weight:1,top:p.z-1.15});
      assert.ok(near<p.z-1);
    }
    for(let layer=0;layer<4;layer++){
      assert.ok(Math.abs(skylineSlope(t,0,layer)-skylineSlope(t,1,layer))<1e-6);
      for(let i=0;i<512;i++)assert.ok(Math.abs(skylineSlope(t,i/512,layer))<.65);
    }
    summary.push([id,Math.round(dem.datum),Math.round(min),Math.round(max)]);
  }
  console.log('WGS84 elevation reference and route sample range',JSON.stringify(summary));
});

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
  console.log('Official capped terrain shoulder stations:',shortened);
});

test('24 站低侧路肩不被地形抬高，马德里回头弯全程保留内侧路肩材质',()=>{
  let length=0,oldCovered=0,maxBank=0;
  for(const {id} of venues){
    const track=venue(id);
    for(let d=0;d<track.length;d+=2){
      const q=track.at(d),top=roadCeiling(q);
      for(const side of [-1,1]){
        const edge=q.edge+2;
        assert.ok(track.at(d,side*edge).z>=top+1.149,id+' lower edge '+d);
      }
    }
    if(id!=='madrid')continue;
    for(const turn of [5,6,11,12,16,20].map(i=>track.turns[i-1])){
      for(let d=turn.start+1;d<turn.end;d++){
        const kerb=track.kerbSpec(d,turn.side),q=track.at(d);
        assert.ok(kerb,'Madrid '+turn.label+' at '+d);
        for(const part of [.04,.33,.67,.96]){
          const y=turn.side*(q.edge+part*kerb.width);
          assert.equal(track.material(d,y),'kerb');
          assert.ok(track.kerbHeight(d,y)>0);
          assert.ok(track.at(d,y).z-roadCeiling(q)>1.14);
        }
        if(turn===track.turns[11]){
          length++;
          maxBank=Math.max(maxBank,q.cross);
          oldCovered+=Number(q.z-1.15>track.at(d,-q.edge-.6).z);
        }
      }
    }
  }
  console.log('MADRID low edge',JSON.stringify({length,oldCovered,maxBank}));
  assert.ok(length>200&&oldCovered>120&&maxBank>.239);
});

test('局部坐标赛道无需外部测绘，远景连续并在维修区直道内完成分流和合流',()=>{
  const route={id:'local',source:'local',points:[[0,0],[420,0]]};
  const site=relief(route);
  assert.equal(site,null);
  for(let x=-1200;x<=1200;x+=14){
    const cell={x,y:x/3,weight:0,z:0,top:Infinity,near:Infinity};
    const ground=sceneryHeight(site,cell);
    assert.ok(ground>-6&&ground<0);
    assert.ok(Math.abs(ground-sceneryHeight(site,{...cell,x:x+1}))<.03);
    assert.ok(sceneryHeight(site,{...cell,weight:1,z:-18,top:-19.15,near:4})<=-19.15);
  }
  const lane=activeLane(route);
  assert.ok(lane.entry>=-400&&lane.exit<=400);
  assert.ok(lane.limit<pitBox(0)&&lane.release>pitBox(MAX_GRID-1));
});
