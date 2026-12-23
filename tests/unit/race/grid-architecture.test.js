import test from 'node:test';
import assert from 'node:assert/strict';
import {venue,venues} from '../../../src/circuits/venues.js';
import {activeLane,MAX_GRID,pitBox,pitStrip} from '../../../src/circuits/pit-lane.js';
import {protection} from '../../../src/circuits/barriers.js';
import {mainBanks,straightFor,straights,timingPosts} from '../../../src/circuits/start-straight.js';

test('24 座维修楼、看台和计时台都在当站的防护设施外，计时台背面留出快车道',()=>{
  assert.deepEqual(Object.keys(straights).sort(),venues.map(x=>x.id).sort());
  assert.equal(new Set(Object.values(straights).map(h=>h.roof)).size,24);
  for(const {id} of venues){
    const track=venue(id),hall=straightFor(track),{side}=activeLane(track);
    assert.equal((hall.to-hall.from)%8,0,id);
    assert.ok((Math.max(140,hall.to)-Math.min(-60,hall.from))/8<=60,id+' numbers');
    track.pitLane=true;
    const posts=timingPosts(track);
    assert.equal(posts.length,MAX_GRID,id+' staff');
    for(const {x,y,index} of posts){
      assert.equal(x,pitBox(index)-2);
      for(const dx of [-2.4,0,2.4]){
        assert.ok(y-.82>protection(track,x+dx,side).width,id+' pit wall '+x);
        assert.ok(y+.77+1.65<pitStrip(track,x+dx).centre,id+' fast lane '+x);
      }
    }
    for(const bank of mainBanks(track)){
      assert.ok(bank.back>bank.front&&bank.rows>=7&&bank.top>3&&bank.count>0);
      assert.ok(Math.abs(bank.count*bank.length-(bank.b-bank.a))<1e-6);
      for(let x=bank.a;x<=bank.b;x+=2)
        assert.ok(bank.front>=protection(track,x,-side).width+3,id+' stand '+x);
    }
  }
});
