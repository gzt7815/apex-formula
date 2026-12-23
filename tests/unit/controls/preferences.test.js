import test from 'node:test';
import assert from 'node:assert/strict';
import {driverProfile, readProfile, saveProfile, drivingAids, setDriver} from '../../../src/controls/preferences.js';
import {DrivingSession} from '../../../src/driving/session.js';
import {academyDemoControls} from '../../../src/academy/academy-demo.js';
import {challenges,AcademyRun,challengeFor} from '../../../src/academy/academy.js';
import {venue} from '../../../src/circuits/venues.js';

test('排位天气 · 车手独立保存，旧存档和不支持的雨量选项回退到随机',()=>{
  const store=()=>({getItem(){return this.value;},setItem(_,v){this.value=v;}});
  const a=store(),b=store();
  for(const weatherMode of [undefined,null,'heavy','light','constructor',false,{}])
    assert.equal(driverProfile({weatherMode}).weatherMode,'random');
  assert.ok(saveProfile(driverProfile({weatherMode:'dry',mode:'advanced'}),a));
  assert.equal(readProfile(b).weatherMode,'random');
  assert.ok(saveProfile(driverProfile({weatherMode:'wet'}),b));
  assert.equal(readProfile(a).weatherMode,'dry');
  assert.equal(readProfile(a).mode,'advanced');
  assert.equal(readProfile(b).weatherMode,'wet');
  assert.ok(saveProfile({...readProfile(a),weatherMode:'random'},a));
  assert.equal(readProfile(a).weatherMode,'random');
  assert.equal(readProfile(b).weatherMode,'wet');
});

test('驾驶偏好 · 局部损坏的存档独立回退，不能覆盖整套设置',()=>{
  const profile=driverProfile({mode:'advanced',steering:1.2,overrides:{traction:'trace',braking:'fake',abs:true,unknown:2},
    chase:'wide',response:'direct',deadzone:.12,quality:'fine',guide:'corners',vibration:-1,pad:'on'});
  assert.deepEqual(profile.overrides,{abs:true,traction:'trace'});
  assert.equal(profile.vibration,.72);
  assert.equal(profile.motion,'standard');
  for(const motion of ['strong','standard','off'])assert.equal(driverProfile({motion}).motion,motion);
  assert.equal(driverProfile({motion:'broken'}).motion,'standard');
  assert.equal(profile.pad,'auto');
  assert.equal(profile.projection,true);
  assert.equal(profile.instruments,'focus');
  assert.equal(driverProfile({instruments:'full'}).instruments,'full');
  assert.equal(driverProfile({instruments:'typo'}).instruments,'focus');
  for(const pad of ['review','off'])assert.equal(driverProfile({pad}).pad,pad);
  assert.equal(driverProfile({response:1}).response,'smooth');
  assert.equal(profile.response,'direct');
  assert.equal(profile.chase,'wide');
  assert.equal(driverProfile({chase:'unknown'}).chase,'close');
  const store={setItem(key,value){this[key]=value;},getItem(key){return this[key];}};
  assert.ok(saveProfile(profile,store));
  assert.deepEqual(readProfile(store),profile);
  assert.equal(saveProfile(profile,{}),false);
  assert.deepEqual(readProfile({}),driverProfile());
});

test('驾驶偏好 · 新存档采用自适应，保留现有的固定画质与震动开关',()=>{
  const store={getItem(){return this.value;},setItem(_,v){this.value=v;}};
  assert.equal(readProfile(store).quality,'auto');
  for(const quality of ['native','fine','fast','auto']){
    store.value=JSON.stringify({quality,vibration:0});
    const profile=readProfile(store);
    assert.equal(profile.quality,quality);
    assert.equal(profile.vibration,0);
    saveProfile(profile,store);
    assert.deepEqual(readProfile(store),profile);
  }
});

test('驾驶偏好 · 只升级旧默认摇杆组合，手动选回原手感后可保存',()=>{
  const store={getItem(){return this.value;},setItem(_,v){this.value=v;}};
  for(const [deadzone,steeringCurve] of [[.05,1.4],[.12,1.4],[.05,1.25],[.16,1.85]]){
    store.value=JSON.stringify({deadzone,steeringCurve,steering:1.2,mode:'manual',projection:false});
    const fresh=readProfile(store),upgrade=deadzone===.05&&steeringCurve===1.4;
    assert.equal(fresh.deadzone,upgrade?.08:deadzone);
    assert.equal(fresh.steeringCurve,upgrade?1.65:steeringCurve);
    assert.equal(fresh.steering,1.2);assert.equal(fresh.mode,'manual');assert.equal(fresh.projection,false);
    const chosen={...fresh,deadzone,steeringCurve};
    assert.ok(saveProfile(chosen,store));
    assert.deepEqual(readProfile(store),chosen);
  }
});

test('驾驶偏好 · 自由练习、所有课程、教练交接、重试共用个人设置',()=>{
  const p=driverProfile({mode:'standard',projection:false,response:'direct',steering:1.2,overrides:{braking:'medium',traction:'trace',abs:false,
    stability:'light',gearbox:'auto',drs:true,ers:false},guide:'corners'});
  const original=structuredClone(p);
  const check=s=>{
    assert.deepEqual(s.car.assists,drivingAids(p));
    assert.equal(s.projection,false);
    assert.equal(s.guide,'corners');assert.equal(s.rackScale,1.2);assert.equal(s.response,'direct');
    assert.equal(s.mode,'standard');assert.equal(s.gearbox,'auto');
  };
  for(const course of [null,...challenges]){
    const s=new DrivingSession('beginner',venue(course?.venue??'monza'),undefined,course);
    setDriver(s,p);check(s);
    if(course){
      s.step(academyDemoControls(s));
      setDriver(s,p);s.restart();check(s);
    }
    s.restart();check(s);
  }
  assert.deepEqual(p,original);
});

test('驾驶偏好 · 开启自动换挡也不能代做升降挡判定',()=>{
  const up=new AcademyRun(challengeFor('upshift'),{start:0,length:640,timeLimit:35});
  const down=new AcademyRun(challengeFor('brake'),{start:0,length:250,timeLimit:28,turn:{start:150,end:200}});
  for(let i=0;i<4;i++){
    const base={priorGear:4,manual:false,pose:{d:0},elapsed:1,dt:.3,distance:30,hits:0,invalid:false,priorRPM:12000};
    up.step({...base,state:{gear:5,speed:55,rpm:11500},input:{throttle:.5}});
    down.step({...base,state:{gear:3,speed:45,brake:.6},input:{brake:.6}});
  }
  assert.equal(up.trace.up,0);assert.equal(down.trace.down,0);
});
