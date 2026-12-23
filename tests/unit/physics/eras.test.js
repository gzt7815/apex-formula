import {test} from 'node:test';
import assert from 'node:assert/strict';
import {FormulaCar} from '../../../src/physics/vehicle.js';
import {platforms} from '../../../src/physics/formula-specs.js';
import {generations} from '../../../src/cars/generations.js';
import {initialGear,roadRPM} from '../../../src/physics/powertrain.js';
import {garage,lessonCar} from '../../../src/cars/garage.js';
import {carLayout} from '../../../src/cars/car-layout.js';
import {raceContact} from '../../../src/race/race-contact.js';
import {TurboSix} from '../../../src/v6-audio.js';
import {hybridStep,equipDriver,harvest} from '../../../src/race/race-craft.js';
import {DT} from '../../../src/physics/spec.js';

test('每款车的动力系统、齿比、轴距和前后轮距独立生效',()=>{
  assert.deepEqual(Object.keys(platforms).sort(),Object.keys(generations).sort());
  const signatures=new Set();
  for(const [model,spec] of Object.entries(platforms)){
    const car=new FormulaCar({model,assists:'beginner',fuel:24,charge:.70});
    const s=car.state;
    const [fl,fr,rl,rr]=s.wheels;
    assert.ok(Math.abs(fl.x-rl.x-spec.wheelbase)<1e-6);
    assert.equal(fl.y-fr.y,spec.frontTrack);
    assert.equal(rl.y-rr.y,spec.rearTrack);
    assert.equal(fl.width,spec.frontWidth);
    assert.equal(rr.width,spec.rearWidth);
    assert.equal(s.mass,spec.dryMass+24);
    assert.equal(initialGear(112,spec),spec.gearKph.length);
    for(const [i,v] of spec.gearKph.entries())
      assert.ok(Math.abs(roadRPM(i+1,v/3.6,spec)-spec.shiftRPM)<.001);
    let vmax=0,rpm=0,gas=0,motor=0,top=1,exhaust=0,boost=0;
    for(let k=0;k<26/DT;k++){
      car.step({throttle:1,overtake:true},{session:'qualifying',drsZone:true});
      vmax=Math.max(s.speed,vmax);rpm=Math.max(s.rpm,rpm);top=Math.max(s.gear,top);
      gas=Math.max(s.enginePower,gas);motor=Math.max(s.ersPower,motor);
      exhaust=Math.max(exhaust,s.exhaustRecovery);
      boost=Math.max(boost,s.boostPressure);
    }
    const report={model,kmh:Math.round(vmax*3.6),rpm:Math.round(rpm),top,kW:Math.round(gas*.001),
      kElectric:Math.round(motor*.001),maxTurbo:+boost.toFixed(3),fuel:+s.fuel.toFixed(3),t:s.engineTemp};
    console.log('GEARING',JSON.stringify(report));
    const note=JSON.stringify(report);
    assert.ok(vmax>72&&vmax<111&&gas>300000&&s.fuel<24,note);
    assert.equal(top,spec.gearKph.length,note);
    assert.ok(motor<=spec.motor+.1&&s.ersOut<=spec.release+.01,note);
    assert.equal(motor>0,!!spec.hybrid,note);
    assert.equal(exhaust>0,!!spec.exhaust,note);
    assert.equal(boost>0,spec.induction==='twin',note);
    assert.equal(s.drs,!!spec.wing,note);
    assert.equal(s.frontOpening>0,spec.wing==='active',note);
    let recovery=0;
    for(let i=0;i<3/DT;i++){
      car.step({brake:1},{session:'qualifying',drsZone:true});
      recovery=Math.max(recovery,-s.ersPower);
    }
    assert.equal(s.frontOpening,0,note);assert.equal(s.drsOpening,0,note);
    assert.equal(recovery>0,!!spec.hybrid,note);
    assert.ok(s.ersIn<=spec.recovery+.01&&Number.isFinite(s.charge),note);
    signatures.add(JSON.stringify([vmax,gas,motor,top]));
    car.reset();
    car.setAssists('manual');
    for(let i=0;i<spec.gearKph.length;i++)car.step({upshift:true});
    assert.ok(car.state.gear<=spec.gearKph.length);
  }
  assert.equal(signatures.size,8);
});

test('同一条直道上，主动空气动力、经典 DRS 和固定空气动力遵从不同规则',()=>{
  const fleet=['apex','rb19','f2004'].map(model=>new FormulaCar({model,assists:'manual',speed:40}));
  for(const c of fleet)c.step({drs:true,throttle:1},{session:'race',drsZone:true,drsEligible:false});
  assert.deepEqual(fleet.map(c=>c.state.drs),[true,false,false]);
  for(const c of fleet){
    c.step({drs:false},{session:'qualifying',drsZone:false});
    c.step({drs:true,throttle:1},{session:'qualifying',drsZone:true});
  }
  assert.deepEqual(fleet.map(c=>c.state.drs),[true,true,false]);
  for(const c of fleet)c.step({brake:.1},{session:'qualifying',drsZone:true});
  assert.ok(fleet.every(c=>!c.state.drs));
});

test('车库、座舱、轮组和维修枪共用尺寸，教程只在不兼容时换车',()=>{
  assert.deepEqual(garage.map(c=>c.id),Object.keys(generations));
  assert.equal(garage[0].name,'GZone 27');
  assert.equal(garage[0].id,'apex','Retain record and tune keys across the rebrand');
  assert.equal(garage[0].trim,0x056bff);
  for(const c of garage){
    const l=carLayout(c),s=new FormulaCar({model:c.model}).state;
    for(const [i,a] of l.axles.entries()){
      const w=s.wheels[i*2];
      assert.ok(Math.abs(a.x+l.shift-w.x)<1e-7,c.id);
      assert.equal(a.radius,w.radius);
      assert.equal(a.centre,w.y,c.id);
      assert.ok(a.half>a.tread&&a.bead<a.half&&a.face<a.half,c.id);
      if(l.active)assert.equal(a.bead,i?.20065:.1575,c.id);
    }
    const width=2*Math.max(...l.axles.map(a=>a.half+a.centre));
    const pose={x:0,y:0,z:0,heading:0,spec:s.spec};
    assert.equal(raceContact(pose,{...pose,y:width+.002}),null,c.id);
    assert.ok(raceContact(pose,{...pose,y:width-.002}),c.id);
    assert.equal(lessonCar(c,{id:'straight-mode'}).model,'apex');
    const classic=lessonCar(c,{id:'classic-drs'});
    assert.equal(platforms[classic.model].wing,'drs');
    assert.ok(platforms[lessonCar(c,{id:'energy-deploy'}).model].motor);
    assert.equal(lessonCar(c,{id:'stowe'}),c);
  }
});

test('同场对手遵守本代的开翼、电机功率和回收上限',()=>{
  for(const spec of Object.values(platforms)){
    const c={spec,speed:52,steer:0,distance:20,fuel:13};
    equipDriver(c,0,'pro');Object.assign(c,{drsStart:10,drsEnd:110,ersPlan:1});
    hybridStep(c,DT,true);
    assert.equal(c.drs,spec.wing==='active');
    c.drsTicket=true;
    for(let i=0;i<15/DT;i++)hybridStep(c,DT,true);
    assert.equal(c.drs,!!spec.wing);
    assert.ok(c.ersOut<=spec.release+.001&&c.energy>=0);
    assert.equal(c.ersOut>0,!!spec.motor);
    for(let i=0;i<22/DT;i++)harvest(c,53,DT);
    assert.ok(c.energy<=spec.capacity+.01&&c.ersIn<=spec.recovery+.01);
    assert.equal(c.ersIn>0,!!spec.motor);
  }
});

test('六、八、十缸在目标转速产生正确的四冲程点火节拍',()=>{
  for(const c of garage){
    const {cylinders,induction,shiftRPM}=platforms[c.id];
    const voice=new TurboSix(48000),output=new Float32Array(48000);
    voice.drive({cylinders,induction,shiftRPM,rpm:shiftRPM,gear:4,throttle:1});
    voice.render(output);
    let fires=0;
    const fire=voice.fire.bind(voice);
    voice.fire=(...args)=>{fires++;fire(...args);};
    voice.render(output);
    assert.ok(output.every(Number.isFinite));
    const rms=Math.sqrt(output.reduce((n,v)=>n+v*v,0)/output.length);
    assert.ok(rms>.012&&rms<.32,c.id+' '+rms);
    assert.ok(Math.abs(fires-shiftRPM*cylinders/120)<3,c.id+' '+fires);
    console.log('EXHAUST',c.id,cylinders,shiftRPM,fires,rms.toFixed(4));
  }
});
