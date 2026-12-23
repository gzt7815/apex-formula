import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DT} from '../../../src/physics/spec.js';
import {venue,rounds} from '../../../src/circuits/venues.js';
import {FormulaCar} from '../../../src/physics/vehicle.js';
import {platforms} from '../../../src/physics/formula-specs.js';
import {raceOptions} from '../../../src/race/race-options.js';
import {equipDriver,hybridStep} from '../../../src/race/race-craft.js';
import {fuelCeiling} from '../../../src/physics/powertrain.js';
import {deploymentCap,energyMap,rechargeCap,restrictedSector,overtakeLine} from '../../../src/physics/energy-2026.js';

const approx=(a,b,tol=.001)=>assert.ok(Math.abs(a-b)<tol,a+' vs '+b);

test('2026 · 20 份赛站参数和 4 个明示的模拟场地，检测 / 激活 / 分区的距离在同一圈内',()=>{
  const fallback=[];
  for(const {id} of rounds){
    const map=energyMap(venue(id));
    if(!map.documented)fallback.push(id);
    assert.ok(map.detection>0&&map.activation>map.detection&&map.activation<map.length,id);
    assert.equal(map.zones.length%2,0);
    assert.ok(map.zones.every((d,i)=>d>0&&d<map.length&&(!i||d>map.zones[i-1])),id);
    assert.equal(map.pass-map.race,.5e6);
    assert.ok(Math.min(map.race,map.qualifying,map.practice)>=4e6&&Math.max(map.pass,map.practice)<=9e6);
  }
  assert.deepEqual(fallback.sort(),['bahrain','istanbul','jeddah','portimao']);
  const m=energyMap(venue('monza'));
  assert.deepEqual([rechargeCap(m,false,false,true),rechargeCap(m,false,false),
    rechargeCap(m,true,false),rechargeCap(m,true,true)],[7.5e6,5e6,7e6,7.5e6]);
  const es=energyMap(venue('madrid'));
  approx(es.activation/es.length,5230/5416);
  assert.ok(restrictedSector(es,2000));
  assert.ok(!restrictedSector(es,5200));
});

test('2026 · 仅在检测线取样，激活线切换，跨圈保留。限功率区与直道开翼独立',()=>{
  const m=energyMap(venue('monza')),c={};
  const {detection:d,activation:a,length:n}=m;
  overtakeLine(c,m,d-1,d,.999);
  assert.equal(c.nextOvertake,true);assert.ok(!c.overtakeActive);
  overtakeLine(c,m,a-1,a,2);
  assert.equal(c.overtakeActive,true);
  overtakeLine(c,m,n-1,n+1,1);
  overtakeLine(c,m,n+d-1,n+d+1,1);
  assert.equal(c.overtakeActive,true);
  overtakeLine(c,m,n+a-1,n+a+1,.01);
  assert.equal(c.overtakeActive,false);
  overtakeLine(c,m,2*n+d-1,2*n+a+1,.1,false);
  assert.equal(c.overtakeActive,false);
  const cap=(v,pass=false,x=0)=>deploymentCap(m,v,true,pass,x);
  assert.deepEqual([290,320,340,343,345].map(v=>cap(v)),[350000,200000,100000,40000,0]);
  assert.deepEqual([337,340,350,355].map(v=>cap(v,true)),[350000,300000,100000,0]);
  assert.equal(cap(230,true,m.zones[0]),250000);
  assert.equal(cap(230,true,m.zones[1]),350000);
  assert.equal(deploymentCap(m,230,false,false,2250),350000);
  const monaco=energyMap(venue('monaco'));
  assert.equal(deploymentCap(monaco,300,true,false),0);
  const player=new FormulaCar({model:'apex',assists:'manual',speed:32});
  player.step({drs:true,throttle:1},{energyMap:monaco,session:'race',drsZone:true});
  assert.ok(!player.state.drs&&!player.state.drsAvailable);
  const bot={spec:platforms.apex,speed:74,distance:25,d:2250,steer:0,fuel:14};
  equipDriver(bot,0,'pro');Object.assign(bot,{powerMap:monaco,drsStart:10,drsEnd:110,ersPlan:1});
  hybridStep(bot,DT,true);
  assert.ok(!bot.drs&&bot.dcPower<=150000.01);
  bot.powerMap=m;bot.ersPlan=.87;
  hybridStep(bot,DT,true);assert.ok(bot.drs);
  approx(bot.dcPower,250000*.87);
  approx(bot.ersPower,bot.dcPower*.95);
});

test('静止发车只用实际车速解锁，2026 电气限值与旧版轴功率口径分开',()=>{
  for(const [model,threshold] of [['apex',50],['rb19',100],['sf25',100],['mp427',60]]){
    const car=new FormulaCar({model,assists:'beginner'}),s=car.state;
    let first,peak=0;
    const road={session:'qualifying',energyMap:energyMap(venue('monza'))};
    for(let i=0;i<8/DT;i++){
      const kph=s.speed*3.6;
      car.step({throttle:1,overtake:true},road);
      if(s.ersPower>1)first??=kph;
      if(kph<threshold)assert.equal(s.ersPower,0);
      if(model==='apex'){
        assert.ok(s.dcPower<=350000.01&&s.ersPower<=332500.01);
        assert.equal(s.rechargeLimit,5e6);
        approx(s.dcPower*.95,s.ersPower);
      }
      peak=Math.max(peak,s.ersPower);
    }
    console.log('LAUNCH',model,first,peak);
    assert.ok(first>=threshold&&first<threshold+12,model+' '+first);
    assert.ok(peak>platforms[model].motor*.85);
  }
  for(const [rpm,limit] of [[8000,2325],[10500,3000],[12000,3000]]){
    approx(fuelCeiling(platforms.apex,rpm)*43*3600,limit);
    approx(fuelCeiling(platforms.sf25,rpm)*3600,Math.min(.009*rpm+5.5,100));
  }
});

test('1988 RA168E · 两种标定与实耗，2004 053 · 实际传至曲轴的峰值',()=>{
  for(const [model,high,target] of [['mp44',true,504],['mp44',false,456],['f2004',false,636]]){
    const car=new FormulaCar({model,assists:'beginner',fuel:24}),s=car.state;
    let power=0,bar=0,rpm=0,consumption=0;
    for(let i=0;i<30/DT;i++){
      car.step({throttle:1,overtake:high});
      if(s.enginePower>power){
        power=s.enginePower;rpm=s.rpm;
        consumption=s.fuelFlow*3.6e9/power;
      }
      bar=Math.max(bar,s.manifoldBar);
      assert.ok(!s.ersPower&&!s.charge);
    }
    console.log('DYNAMICS',model,high,{power,rpm,bar,consumption,temp:s.engineTemp});
    assert.ok(power<=target*1000+.1&&power>target*995);
    assert.ok(s.engineTemp<120&&!s.damage.engine);
    if(model==='mp44'){
      approx(bar,2.5,.02);
      approx(consumption,high?314:272,.1);
      assert.equal(s.richMix,high);
      car.step({overtake:!high});assert.equal(s.richMix,!high);
    }else approx(rpm,18300,125);
  }
});

test('备油量按距离和车辆分配，车库与赛道共用同一份长距离配置',()=>{
  const track=venue('monza');
  for(const C of Object.values(platforms)){
    const full=raceOptions(track,{distance:'100%'},{model:C.model});
    const short=raceOptions(track,{distance:'3'},{model:C.model});
    assert.ok(short.fuel<full.fuel&&full.fuel<=C.fuelCapacity);
    const car=new FormulaCar({model:C.model,fuel:full.fuel});
    approx(car.state.mass,C.dryMass+full.fuel);
    assert.throws(()=>new FormulaCar({model:C.model,fuel:C.fuelCapacity+1}));
    if(C.induction==='na')assert.ok(full.fuel>150);
  }
});
