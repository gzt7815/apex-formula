import assert from 'node:assert/strict';
import test from 'node:test';
import {offTrack,touchesEdge} from '../../../src/circuits/track-limits.js';
import {DrivingSession} from '../../../src/driving/session.js';
import {venue} from '../../../src/circuits/venues.js';

test('白线外缘属于赛道，最后一条轮胎离开才出界，左右相同',()=>{
  for(const side of [1,-1]){
    const wheels=Array.from({length:4},()=>({width:.3,trackEdge:6,trackOffset:side*7}));
    for(const w of wheels){
      w.trackOffset=side*6.15;
      assert.equal(offTrack({wheels}),false);
      w.trackOffset=side*6.151;
      assert.equal(offTrack({wheels}),true);
      w.onPaint=true;
      assert.equal(offTrack({wheels}),false);
      w.onPaint=false;
    }
  }
});
test('斜跨白线时，前后接地部分仍在白线上就保留圈速',()=>{
  const track={length:100,at:x=>({x,y:0,c:1,s:0,edge:6})};
  const tyre={radius:.36,width:.3,load:6500,pressure:24};
  for(const side of [-1,1]){
    for(const x of [20,20.999,21.992]){
      assert.ok(touchesEdge(track,tyre,x,x,side*6.16,Math.PI/6,side));
      assert.ok(!touchesEdge(track,tyre,x,x,side*6.16,0,side));
      assert.ok(!touchesEdge(track,tyre,x,x,side*6.24,Math.PI/6,side));
    }
  }
});
test('复位和超出赛道限制单独记录，重新起步清除提示',()=>{
  const track=venue('spa'),game=new DrivingSession('manual',track);
  game.started=true;
  game.recover();
  assert.equal(game.invalidReason,'reset');
  assert.equal(game.trackExit,null);
  game.restart();
  const d=track.turns[1].apex,p=track.at(d,track.halfWidth(d)+3);
  Object.assign(game.state,{x:p.x,y:p.y,heading:p.heading});
  game.pose=p;
  game.step({throttle:.1,steer:0});
  assert.equal(game.invalidReason,'limits');
  assert.ok(game.trackExit.outside);
  const t=game.trackExit.time;
  game.step({throttle:.1,steer:0});
  assert.equal(game.trackExit.time,t);
  game.restart();
  assert.equal(game.invalidReason,null);
  assert.equal(game.trackExit,null);
});
