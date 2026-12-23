import test from 'node:test';
import assert from 'node:assert/strict';
import { FormulaCar, DT } from '../../../src/index.js';
import { DrivingSession } from '../../../src/driving/session.js';

function replay(stability,kmh,brake,steer,abs=true){
  const car=new FormulaCar({speed:kmh/3.6,assists:'manual'});
  car.setAssists({abs,stability});
  let beta=0,slip=0,active=0,heading=0;
  for(let i=0;i<360;i++) {
    const s=car.step({brake:i<206?brake:0,steer:i>=48 && i<252?steer:0});
    if(s.speed<7) break;
    beta=Math.max(beta,Math.abs(s.sideslip)*180/Math.PI);
    slip=Math.max(slip,Math.abs(s.wheels[2].angle),Math.abs(s.wheels[3].angle));
    if(s.aids.stabilizing)active+=DT;
    heading=s.heading;
  }
  return {beta,slip,active,heading,speed:car.state.speed};
}

test('同样刹车并打方向，按速度、转向量和踏板行程对照有无防甩尾',()=>{
  const peaks=[],losses=[];
  for(const level of ['off','trace','light','medium','full']){
    let peak=0,total=0,spins=0,active=0,count=0;
    for(const kmh of [100,150,200,250])
      for(const pedal of [.32,.55,.8,1])
        for(const steering of [.25,.45,.7,1]) {
          const r=replay(level,kmh,pedal,steering);
          peak=Math.max(peak,r.beta);total+=r.beta;count++;
          if(r.beta>30) spins++;
          if(r.active) active++;
          assert.ok(Number.isFinite(r.beta) && r.speed<kmh/3.6);
        }
    console.log('Stability sweep',JSON.stringify({level,count,peak,mean:total/count,spins,active}));
    peaks.push(total/count);
    losses.push(spins);
    if(level==='off') assert.equal(active,0);
    if(level==='medium' || level==='full') assert.ok(active>0 && peak<12 && spins===0);
  }
  assert.ok(peaks.every((value,i)=>!i || value<peaks[i-1]));
  assert.ok(losses.every((value,i)=>!i || value<=losses[i-1]));
  const off=replay('off',180,.5,.6);
  const full=replay('full',180,.5,.6);
  console.log('Overlap replay',JSON.stringify({off,full}));
  assert.ok(full.beta<off.beta && full.heading>.05 && full.speed<43);
  assert.deepEqual(replay('off',160,.7,0),replay('full',160,.7,0));
  assert.equal(new FormulaCar({assists:{abs:false,traction:'off'}}).assists.stability,'off');
});

test('辅助可独立切换，控制器、键盘通用，拟真预设关闭防甩尾',()=>{
  const s=new DrivingSession('training');
  assert.equal(s.car.assists.stability,'full');
  s.setAid('stability','off');
  s.restart();
  assert.equal(s.car.assists.stability,'off');
  s.setMode('standard');
  assert.equal(s.car.assists.stability,'medium');
  s.setMode('manual');
  assert.equal(s.car.assists.stability,'off');
});
