import test from 'node:test';
import assert from 'node:assert/strict';
import {raceContact} from '../../../src/race/race-contact.js';

const car=(x=0,y=0,heading=0,z=1)=>({x,y,heading,z});
const a=car();

test('车头与窄尾翼擦身而过、追尾、轮对轮和上下层赛道',()=>{
  assert.equal(raceContact(a,car(5.14,1.83)),null);
  const nose=raceContact(a,car(5.14,1.14));
  assert.equal(nose.forward,true);
  assert.equal(nose.side,false);
  assert.ok(Math.abs(nose.back-.26)<1e-8);
  assert.equal(raceContact(car(5.14,1.14),a).forward,false);
  assert.equal(raceContact(a,car(0,2.015)),null);
  const touch=raceContact(a,car(0,1.95));
  assert.equal(touch.side,true);assert.equal(touch.sign,-1);
  assert.ok(touch.across>.04&&touch.across<.051);
  assert.equal(raceContact(a,car(0,1.95+touch.across+.001)),null);
  assert.equal(raceContact(a,car(0,0,0,9)),null);
});

test('两车同时斜行有净空，朝对手转入则可发生翼片接触',()=>{
  for(const angle of [-2.88,-.73,0,.22,1.2,2.61]){
    const c=Math.cos(angle),s=Math.sin(angle);
    const p=car(17,23,angle);
    const place=(x,y,yaw=0)=>car(17+c*x-s*y,23+s*x+c*y,angle+yaw);
    assert.equal(raceContact(p,place(.3,2.09),angle-.27),null);
    assert.ok(raceContact(p,place(.3,2.09,-.16),angle-.27));
    const contact=raceContact(p,place(5.06,.25),angle);
    assert.ok(!contact.side&&Math.abs(contact.back-.34)<1e-7);
    assert.equal(raceContact(p,place(5.06+contact.back+.01,.25),angle),null);
  }
  assert.equal(raceContact(a,car(0,4.16,-Math.PI/2)),null);
  assert.ok(raceContact(a,car(0,3.34,-Math.PI/2)));
});
