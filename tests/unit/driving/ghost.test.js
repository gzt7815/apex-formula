import {test} from 'node:test';
import assert from 'node:assert/strict';
import {PersonalGhost,recordGhost} from '../../../src/driving/ghost.js';
import {coachLaps} from '../../../src/academy/coach-ghost.js';
import {RaceSession} from '../../../src/race/race.js';
import {venue} from '../../../src/circuits/venues.js';
import {garage} from '../../../src/cars/garage.js';
import {driverProfile,readProfile,saveProfile} from '../../../src/controls/preferences.js';

function drive(game){
  for(let i=0;i<60*220&&!game.last;i++){
    const b=game.track.next(game.pose.d);
    const axis=game.track.gap(game.pose.d,b)<game.state.speed*.65?b.side:0;
    for(let j=0;j<4;j++)game.step({throttle:1,axis});
  }
  assert.equal(game.last?.valid,true);
  return game.lastData;
}

test('个人幽灵 · 真实单圈、同里程计时、淡出、最快圈持久化与失效隔离',async()=>{
  const game=new RaceSession('beginner',venue('monaco'),garage[0],{solo:true});
  game.ranked='driver';
  const records=new Map(),store={read:key=>records.get(key),write:(key,value)=>records.set(key,structuredClone(value))};
  const ghost=new PersonalGhost(game,store);
  await ghost.ready;
  assert.ok(!ghost.best);
  const data=drive(game);
  ghost.update(game,true);await ghost.saved;
  assert.equal(ghost.best.ms,Math.round(game.last.time*1000));
  assert.equal(ghost.best.points.at(-3),Math.round(game.track.length*100));
  const saved=records.get(ghost.key);
  assert.ok(saved);
  const priorLayout=new PersonalGhost({...game,track:{...game.track,layoutId:undefined}},store);
  await priorLayout.ready;
  assert.ok(!priorLayout.best,'a layout change cannot reuse a quicker ghost from the old road');
  const reload=new PersonalGhost(game,store);
  await reload.ready;
  assert.deepEqual(reload.best,saved);
  const q=data.samples[Math.floor(data.samples.length*.34)];
  const ref=game.track.at(q.d,q.offset);
  const other={lastData:null,started:true,elapsed:q.t,lapStart:0,lap:1,distance:q.d,pose:ref,state:ref};
  reload.update(other,true);
  assert.ok(Math.abs(reload.delta)<.002);
  assert.ok(Math.hypot(reload.car.x-ref.x,reload.car.y-ref.y)<.1);
  assert.equal(reload.car.fade,0);
  other.elapsed+=.8;
  reload.update(other,true);
  assert.ok(Math.abs(reload.delta-.8)<.002&&reload.car.fade>.65);
  assert.equal(game.paddock.entries.length,1);
  other.elapsed=data.elapsed+.05;reload.update(other,true);
  assert.equal(reload.car,null);assert.ok(reload.delta>0);
  other.elapsed=q.t;reload.update(other,false);assert.equal(reload.car,null);
  other.guided={};reload.update(other,true);assert.equal(reload.delta,null);
  assert.equal(recordGhost({...data,valid:false}),null);
  assert.equal(recordGhost({...data,invalid:true}),null);
  assert.equal(recordGhost({...data,tracedAssists:true}),null);
  assert.equal(recordGhost({...data,resets:[4]}),null);
  assert.equal(recordGhost({...data,finished:false}),null);
  game.lastData={...data,elapsed:data.elapsed+1};reload.update(game,true);
  assert.equal(reload.best.ms,saved.ms);
  game.ranked=null;
  const practice=new PersonalGhost(game,store);await practice.ready;
  assert.ok(!practice.best);
  const unavailable=new PersonalGhost(game,{read(){throw Error('disabled');},write(){throw Error('quota');}});
  await unavailable.ready;
  game.lastData=data;unavailable.update(game,true);await unavailable.saved;
  assert.ok(unavailable.temporary&&unavailable.best);
  assert.ok(!ghost.key.includes('driver'));
  console.log('GHOST',game.track.id,JSON.stringify({time:saved.ms,positions:saved.points.length/4,bytes:saved.points.byteLength}));
});

test('幽灵开关和实时状态分开保存，老设置默认开启幽灵、收起状态',()=>{
  let value;
  const storage={setItem:(_,str)=>value=str,getItem:()=>value};
  const p=driverProfile();
  assert.ok(p.ghost&&!p.carStatus&&p.ghostSource==='personal');
  assert.equal(driverProfile({ghostSource:'other'}).ghostSource,'personal');
  saveProfile({...p,ghost:false,carStatus:true,ghostSource:'coach'},storage);
  const again=readProfile(storage);
  assert.ok(!again.ghost&&again.carStatus&&again.ghostSource==='coach');
});

test('教练幽灵 · 静止起步与飞驰圈分开，车手和教练的圈速互不覆盖',async()=>{
  const track=venue('monaco'),game=new RaceSession('beginner',track,garage[0],{solo:true});
  const runs=Array.from(coachLaps(track,game.vehicle));
  assert.equal(runs.length,2);
  let writes=0;
  const service={write:()=>writes++,read:()=>runs[0].lap};
  const ghost=new PersonalGhost(game,service);
  await ghost.ready;
  assert.ok(!ghost.best,'coach trace cannot enter personal storage');
  ghost.select('coach');
  for(const {number,lap} of runs){
    assert.ok(ghost.receive(number,lap));
    assert.ok(lap.controls[0]<(number===1?10:4000));
    if(number===2)assert.ok(lap.controls[0]>500);
    assert.ok(lap.brakes.length>=4);
    const n=lap.brakes[1],i=lap.points.findIndex((v,k)=>k%4===1&&v===Math.round(n*100))-1;
    const time=lap.points[i]/1000;
    const driver={started:true,elapsed:time+.722,lapStart:0,lap:number,distance:track.length*(number-1)+lap.points[i+1]/100,
      pose:game.pose,state:{...game.state,speed:34}};
    ghost.update(driver,true);
    assert.ok(Math.abs(ghost.delta-.722)<.002&&ghost.car.coach);
    assert.ok(ghost.comparison.pressure>.10&&Number.isFinite(ghost.car.steer),JSON.stringify({i,n,...ghost.comparison}));
    assert.ok(Math.abs(ghost.comparison.pressure-(lap.controls[i/4*3+2]&63)/63)<1e-6);
  }
  assert.equal(writes,0);
  drive(game);
  ghost.update(game,true);
  await ghost.saved;
  assert.equal(writes,1);
  assert.equal(ghost.best.ms,Math.round(game.last.time*1000));
  assert.equal(ghost.reference,runs[1].lap);
  ghost.select('personal');ghost.update(game,true);
  assert.equal(ghost.reference,ghost.best);
  const legacy={ms:ghost.best.ms,points:ghost.best.points};
  const old=new PersonalGhost(game,{read:()=>legacy});
  await old.ready;old.update(game,true);
  assert.equal(old.comparison,null);
  assert.ok(old.car);
  console.log('Coach laps',runs.map(({lap})=>[lap.ms,lap.brakes.length]),'PB',ghost.best.ms);
});
