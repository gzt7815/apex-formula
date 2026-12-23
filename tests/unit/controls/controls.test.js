import test from 'node:test';
import assert from 'node:assert/strict';
import { FormulaCar, DT, PhysicsClock, CAR } from '../../../src/index.js';
import { DrivingSession } from '../../../src/driving/session.js';
import { limitDrive } from '../../../src/physics/assists.js';
import { aidLevels } from '../../../src/physics/spec.js';

test('同帧快速连拨三次，逐个落挡，不重复执行，也不跳过超转保护',()=>{
  const car=new FormulaCar({speed:32,assists:'manual'});
  const s=car.state,clock=new PhysicsClock(car);
  s.gear=6;
  const events=[];
  for(let i=0;i<3;i++)clock.advance(.2*DT,{downshift:true});
  for(let i=0;i<100;i++){
    const last=s.gear;
    clock.advance(DT,{});
    if(last!==s.gear)events.push([s.gear,s.time]);
  }
  console.log('Paddle burst',JSON.stringify(events));
  assert.deepEqual(events.map(e=>e[0]),[5,4,3]);
  assert.ok(events[2][1]<.115 && !s.downQueue.length);
  car.reset(70);car.state.gear=5;
  for(let i=0;i<130;i++)car.step({brake:.1,downshift:i===0});
  assert.equal(car.state.gear,5);
  assert.equal(car.state.downQueue.length,0);
  // Request second just above its cut-off so a brake application can
  // bring the request back into the allowed rpm band during the queue.
  car.reset(CAR.gearKph[1]*CAR.cutRPM/CAR.shiftRPM/3.6+1.2);car.state.gear=3;
  car.step({brake:.65,downshift:true});
  assert.equal(car.state.gear,3);
  assert.equal(car.state.downQueue.length,1);
  for(let i=0;i<90;i++)car.step({brake:.65});
  assert.equal(car.state.gear,2);
});

test('转向幅度可独立调节，五档牵引力和防甩尾不会联动',()=>{
  const g=new DrivingSession('standard');
  const angles=[];
  for(const scale of [1,1.1,1.2]){
    g.setSteering(scale);
    g.restart();
    for(let i=0;i<75;i++)g.step({steer:.55});
    angles.push(g.state.steerAngle);
  }
  assert.ok(Math.abs(angles[1]/angles[0]-1.1)<.001 && angles[2]>angles[1]);
  const torques=[];
  for(const strength of Object.keys(aidLevels)){
    g.setAid('traction',strength);
    for(const w of g.state.wheels)Object.assign(w,{slip:.25,angle:.045,capacity:3000});
    torques.push(limitDrive(g.state,4000,g.car.assists.traction));
    assert.equal(g.car.assists.stability,'medium');
  }
  assert.ok(torques.every((v,i)=>!i || v<torques[i-1]));
  console.log('Paddle steering and TC',angles,torques);
});

test('同一速度与横摆角速度下，顺向横坡增加法向载荷，反向横坡减少载荷',()=>{
  function run(bank){
    const car=new FormulaCar({speed:44,assists:'manual'});
    car.state.yawRate=.5;
    return car.step({},{bank}).wheels.reduce((sum,w)=>sum+w.load,0);
  }
  assert.ok(run(.07)>run(0) && run(0)>run(-.07));
  const game=new DrivingSession(),t=game.track.turns[1];
  const d=(t.start+t.end)/2;
  assert.ok(game.track.at(d).cross<-.015);
  assert.ok(game.track.at(d,3).z<game.track.at(d,-3).z);
});
