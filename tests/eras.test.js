import {test} from 'node:test';
import assert from 'node:assert/strict';
import {FormulaCar} from '../src/vehicle.js';
import {platforms} from '../src/formula-specs.js';
import {generations} from '../src/generations.js';
import {initialGear,roadRPM} from '../src/powertrain.js';
import {DT} from '../src/spec.js';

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
