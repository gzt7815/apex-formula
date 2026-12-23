import test from 'node:test';
import assert from 'node:assert/strict';
import {venues,venue} from '../../../src/circuits/venues.js';
import {protection} from '../../../src/circuits/barriers.js';
import {terraceGroups,occupied} from '../../../src/circuits/trackside.js';
import {pitPose,yasPass} from '../../../src/circuits/pit-lane.js';
import {DrivingSession} from '../../../src/driving/session.js';
import {saoPauloFrames,sites,siteFrame,yasBanks,outerStadium,stadiumSeating,hotelWings} from '../../../src/circuits/venue-sites.js';
import {toWGS84} from '../../../src/circuits/relief.js';

test('地标 · 经纬度对齐，建筑基底和体育场看台不侵入赛道',()=>{
  for(const [id,[,lon,lat,,radius]] of Object.entries(sites)){
    const track=venue(id),a=siteFrame(track),geo=toWGS84(track,a.x,a.y);
    assert.ok(Math.hypot(geo.lon-lon,geo.lat-lat)<1e-8,id+' georeference');
    const clear=([x,y])=>{
      const X=a.x+(x*a.c-y*a.s)*a.scale,Y=a.y+(x*a.s+y*a.c)*a.scale;
      const q=track.project(X,Y);
      assert.ok(Math.hypot(X-q.x,Y-q.y)>track.halfWidth(q.d)+1.2,id+' footprint by '+q.d);
    };
    const ring=points=>{
      let p=points.at(-1);
      for(const q of points){
        const n=Math.ceil(Math.hypot(p[0]-q[0],p[1]-q[1]));
        for(let i=0;i<n;i++)clear(p.map((x,j)=>x+(q[j]-x)*i/n));
        p=q;
      }
    };
    if(radius)ring(Array.from({length:48},(_,i)=>[radius*Math.cos(i*Math.PI/24),radius*Math.sin(i*Math.PI/24)]));
    else if(id==='abudhabi'){
      for(const side of hotelWings)ring(side);
      const link=track.at(a.d);
      assert.ok(Math.hypot(link.x-a.x,link.y-a.y)<6,'track runs beneath the hotel link');
    }else if(id==='mexico'){
      for(const bank of stadiumSeating)ring([...bank.map(row=>row[0]),...bank.map(row=>row[1]).reverse()]);
    }else ring(outerStadium);
  }
});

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

test('英特拉格斯 · 包厢须避开维修区出口，绿顶场馆须同时避开上下两段赛道',()=>{
  const track=venue('interlagos');
  track.pitLane=true;
  const {suite,dome}=saoPauloFrames(track);
  for(let s=510;s<=700;s+=.5){
    const p=pitPose(track,s),dx=p.x-suite.x,dy=p.y-suite.y;
    assert.ok(Math.abs(dx*suite.c+dy*suite.s)>24.5||Math.abs(dy*suite.c-dx*suite.s)>10.5);
  }
  const q=track.project(dome.x,dome.y);
  assert.ok(Math.abs(q.offset)>protection(track,q.d,Math.sign(q.offset)).width+17);
  assert.ok(Number.isFinite(dome.z));
});

test('亚斯码头 · 北、西及码头看台的每个基座断面位于赛道之外',()=>{
  const t=venue('abudhabi');
  for(const [id,lon,lat,rows] of yasBanks){
    const f=siteFrame(t,[id,lon,lat]);
    for(let i=1;i<rows.length;i++)for(const k of [0,1]){
      const a=rows[i-1][k],b=rows[i][k];
      for(let j=0;j<=90;j++){
        const [x,y]=a.map((s,d)=>(s+(b[d]-s)*j/90)*f.scale);
        const q=t.project(f.x+x*f.c-y*f.s,f.y+x*f.s+y*f.c);
        assert.ok(Math.abs(q.offset)>t.halfWidth(q.d)+2,id+' at '+q.d+' offset '+q.offset);
      }
    }
  }
});
