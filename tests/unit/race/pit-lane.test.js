import test from 'node:test';
import assert from 'node:assert/strict';
import {venues,venue} from '../../../src/circuits/venues.js';
import {activeLane,gridSlot,pitBox,pitPose,pitStrip,openPit,MAX_GRID,yasPass,pitWallHeight} from '../../../src/circuits/pit-lane.js';
import {protection} from '../../../src/circuits/barriers.js';
import {PitStop} from '../../../src/race/pit-service.js';

const lengths={shanghai:305066,monza:306720,spielberg:307026.3,spa:308054,silverstone:306198,interlagos:305879};
for(const {id,name} of venues)test(name+' · 发车线、维修通道与独立车位',()=>{
  const track=venue(id),cfg=activeLane(track);
  track.pitLane=true;
  if(lengths[id])assert.equal(track.length*cfg.laps-cfg.start,lengths[id]);
  for(let i=0;i<MAX_GRID;i++){
    const grid=gridSlot(track,i);
    assert.equal(grid.mark,cfg.start-i*8);
    assert.ok(Math.abs(grid.offset)+1.2<track.halfWidth(grid.distance));
    const x=pitBox(i),at=pitPose(track,x,x),lane=pitStrip(track,x);
    assert.ok(lane.fast&&Math.abs(at.offset)+1.1<lane.apron);
    assert.ok(Math.abs(at.offset)-lane.centre>4.5);
    for(const dx of [-2,-1,0,1,2]){
      const approach=pitPose(track,x+dx,x),through=pitPose(track,x+dx);
      assert.ok(Math.abs(Math.abs(approach.offset-through.offset)-4.63)<1e-6,id+' straight into box '+i);
      assert.ok(Math.abs(approach.heading-through.heading)<1e-6,id+' parallel to box '+i);
    }
    assert.ok(x>cfg.limit+24&&x<cfg.release-24);
    assert.equal(track.material(x,at.offset),'asphalt');
  }
  let len=0,previous=null,minimum=Infinity;
  for(let x=cfg.entry;x<=cfg.exit;x++){
    const p=pitPose(track,x,pitBox(5),2);
    const road=pitStrip(track,x);
    if(road&&!road.under){
      const end=road.fast?road.apron:Math.max(12,road.apron);
      for(let u=track.halfWidth(x);u<end;u+=.55)
        assert.equal(track.material(x,road.side*u),'asphalt',id+' verge at '+x+', '+u);
    }
    if(previous) {
      const ds=Math.hypot(p.x-previous.x,p.y-previous.y,p.z-previous.z);
      assert.ok(ds<3.5&&ds>.045,id+' pit at '+x+' ds='+ds);
      const forward=(p.x-previous.x)*p.c+(p.y-previous.y)*p.s;
      assert.ok(forward>.09,id+' pit reverses at '+x+' forward='+forward);
      minimum=Math.min(minimum,ds);
      len+=ds;
    }
    if(x>=cfg.wallStart&&x<=cfg.wallEnd){
      const strip=pitStrip(track,x);
      if(strip.under){
        assert.ok(track.at(x).z-p.z>4.8,id+' overhead at '+x);
        for(const side of [-1,1])assert.equal(openPit(track,x,side),null);
      }else{
        const wall=protection(track,x,strip.side);
        assert.ok(Math.abs(p.offset)>wall.width+1.36,id+' inner at '+x);
        assert.ok(Math.abs(p.offset)<strip.apron-1.16,id+' outer at '+x);
      }
    }
    previous=p;
  }
  assert.ok(len>250);
  assert.ok(Math.abs(previous.offset)+1<track.halfWidth(cfg.exit));
  console.log('PIT path',id,Math.round(len),'m including approaches, min spacing',minimum.toFixed(2));
});

test('亚斯码头从右侧下坡，穿过一号弯下方后从左侧汇入',()=>{
  const track=venue('abudhabi');
  track.pitLane=true;
  const {start,end}=yasPass;
  assert.ok(openPit(track,start,-1)&&openPit(track,end,1));
  assert.equal(openPit(track,start,1),null);
  assert.equal(openPit(track,end,-1),null);
  assert.ok(pitPose(track,start).offset< -14&&pitPose(track,end).offset>14);
  const cross=pitPose(track,283);
  assert.ok(Math.abs(cross.offset)<.01&&track.at(cross.d).z-cross.z>6);
  const pilot=new PitStop(track,{grid:0,compound:'medium',distance:track.length,speed:20,offset:-16.6},track.length,'hard');
  for(let x=start;x<=end;x+=.25){
    const q=pitPose(track,x),r=pitPose(track,x+.25);
    pilot.x=x;
    const eye=pilot.behind(5.45);
    const reach=Math.hypot(q.x-eye.x,q.y-eye.y,q.z-eye.z);
    assert.ok(reach<=5.46&&reach>4.85,'camera at '+x+' reach '+reach);
    const ds=Math.hypot(q.x-r.x,q.y-r.y);
    assert.ok(ds>.04&&Math.abs(q.z-r.z)<ds*.27,'ramp at '+x);
    assert.ok(Number.isFinite(q.lengthScale)&&q.lengthScale>.16);
    if(Math.abs(q.offset)<track.halfWidth(x)+4){
      assert.ok(q.depth>6,'roof at '+x);
      const strip=pitStrip(track,x);
      for(const edge of [-3.02,3.02]){
        const surface=track.at(x,strip.offset+edge).z;
        const cap=surface+pitWallHeight(strip)-strip.depth;
        assert.ok(cap<surface-1&&cap>q.z+3.6,'wall clearance at '+x);
      }
    }
  }
});
