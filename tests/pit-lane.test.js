import test from 'node:test';
import assert from 'node:assert/strict';
import {venues,venue} from '../src/venues.js';
import {activeLane,gridSlot,pitBox,pitPose,pitStrip,MAX_GRID} from '../src/pit-lane.js';
import {protection} from '../src/barriers.js';

const lengths={shanghai:305066,monza:306720,spielberg:307018,spa:308052,silverstone:306198,interlagos:305879};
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
    assert.ok(x>cfg.limit+24&&x<cfg.release-24);
    assert.equal(track.material(x,at.offset),'asphalt');
  }
  let len=0,previous=null,minimum=Infinity;
  for(let x=cfg.entry;x<=cfg.exit;x++){
    const p=pitPose(track,x,pitBox(5),2);
    if(previous) {
      const ds=Math.hypot(p.x-previous.x,p.y-previous.y,p.z-previous.z);
      assert.ok(ds<3.5&&ds>.045,id+' pit at '+x+' ds='+ds);
      const forward=(p.x-previous.x)*p.c+(p.y-previous.y)*p.s;
      assert.ok(forward>.09,id+' pit reverses at '+x+' forward='+forward);
      minimum=Math.min(minimum,ds);
      len+=ds;
    }
    if(x>=cfg.wallStart&&x<=cfg.wallEnd){
      const wall=protection(track,x,cfg.side);
      assert.ok(Math.abs(p.offset)>wall.width+1.36,id+' inner at '+x);
      assert.ok(Math.abs(p.offset)<pitStrip(track,x).apron-1.16,id+' outer at '+x);
    }
    previous=p;
  }
  assert.ok(len>250);
  assert.ok(Math.abs(previous.offset)+1<track.halfWidth(cfg.exit));
  console.log('PIT path',id,Math.round(len),'m including approaches, min spacing',minimum.toFixed(2));
});
