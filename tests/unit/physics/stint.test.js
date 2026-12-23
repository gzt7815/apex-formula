import test from 'node:test';
import assert from 'node:assert/strict';
import { DT, FormulaCar, TrackSurface, RaceField } from '../../../src/index.js';

test('两辆车跨起点跑到第二圈，按检测点先后决定开翼，调换计算次序不改变结果',()=>{
  function follow(reverse,gap) {
    const lead=new FormulaCar({speed:50});
    const chase=new FormulaCar({speed:50,assists:{drs:true}});
    const field=new RaceField(reverse?[chase,lead]:[lead,chase],{
      surface:new TrackSurface({length:500}),
      starts:reverse?[495-gap,495]:[495,495-gap],
      zones:[{detection:10,start:15,end:95}],
    });
    const roads=[{},{}], inputs=[{throttle:.85},{throttle:.85}];
    let atDetection;
    for(let i=0;i<=Math.ceil((gap+32)/50/DT);i++) {
      const d=495+50*i*DT;
      roads[reverse?1:0].distance=d;
      roads[reverse?0:1].distance=d-gap;
      field.step(inputs,roads);
      const road=field.entries[reverse?0:1].road;
      if(road.detection) atDetection=road.gapSeconds;
    }
    assert.equal(chase.state.lap,2);
    assert.equal(lead.state.drs,false);
    assert.ok(chase.state.tow>0 && Math.abs(atDetection-gap/50)<1e-6);
    return chase.state.drs;
  }
  assert.equal(follow(true,29),true);
  assert.equal(follow(false,29),true);
  assert.equal(follow(false,60),false);
});

function measure(seconds,options,input,road) {
  const c=new FormulaCar(options);
  for (let i=0;i<Math.round(seconds/DT);i++) c.step(input,road);
  return c.state;
}

test('相同操作下直道跟车更快，同速度进高速弯时前轴变轻、弯道半径变大',()=>{
  const options={speed:65,assists:'manual'};
  const tow={leader:{gap:10,offset:0}};
  const throttle={throttle:.9};
  const coast=measure(.65,options,throttle,{});
  const draft=measure(.65,options,throttle,tow);
  assert.ok(draft.speed>coast.speed && !draft.drs);
  const turn={steer:.44,throttle:.14};
  const clean=measure(.33,options,turn,{});
  const dirty=measure(.33,options,turn,tow);
  const front=s=>s.wheels[0].load+s.wheels[1].load;
  const radius=s=>s.speed/s.yawRate;
  console.log('234 km/h 跟车与净空对照',{soloKph:coast.speed*3.6,followingKph:draft.speed*3.6,
    soloRadius:radius(clean),followingRadius:radius(dirty),frontN:front(clean),inWakeN:front(dirty)});
  assert.ok(front(dirty)<front(clean));
  assert.ok(radius(clean)>0 && radius(dirty)>radius(clean));
});

test('连续锁死与 ABS 对照，轮胎冷却后仍保留磨损和局部平斑',()=>{
  const stop=abs=>measure(8,{speed:61,assists:{abs}},{brake:1},{});
  const skid=stop(false), rolling=stop(true);
  const scar=s=>Math.max(...s.wheels.map(w=>w.flatSpot));
  const wear=s=>s.wheels.reduce((x,w)=>x+w.wear,0);
  assert.equal(skid.speed,0);
  assert.equal(rolling.speed,0);
  assert.ok(scar(skid)>scar(rolling) && wear(skid)>wear(rolling));
});

test('连续十分钟加减速和转向，轮胎、刹车、燃油、回收和磨损跨圈延续',()=>{
  const car=new FormulaCar({speed:30,fuel:48,charge:.57});
  const s=car.state;
  const surface=new TrackSurface({length:4800,trackTemp:41});
  const road={surface,lap:1,roughness:.04,abrasion:1.15};
  const controls={};
  const snapshots=[];
  // A warmed front tyre can cool on the straight even while the driven
  // rears heat up. Check each axle in the phase that actually loads it.
  let minTread=Infinity,brakeStart=0,frontRise=0,rearOnLaunch=0;
  let previousFuel=s.fuel, previousWear=0, maxTemp=0, maxBrake=0, previousLap=1;
  for (let i=0;i<600/DT;i++) {
    const phase=(i%3600)*DT;
    const target=phase<9?76:phase<11?76-(phase-9)*22:32;
    controls.throttle=Math.min(1,Math.max(0,(target-s.speed)*.23+.09));
    controls.brake=Math.min(.85,Math.max(0,(s.speed-target)*.092));
    controls.steer=phase>=11?.27*Math.sin((phase-11)*1.57):0;
    road.lap=1+Math.floor(s.distance/surface.length);
    surface.advance();
    car.step(controls,road);
    assert.ok(s.fuel<=previousFuel && s.charge>=0 && s.charge<=1 && s.speed<110);
    assert.ok(s.wheels[1].wear>=previousWear);
    previousWear=s.wheels[1].wear;
    previousFuel=s.fuel;
    for(const wheel of s.wheels){
      minTread=Math.min(minTread,wheel.tireTemp);
      maxTemp=Math.max(maxTemp,wheel.tireTemp);
    }
    if(i===2/DT)rearOnLaunch=Math.min(s.wheels[2].tireTemp,s.wheels[3].tireTemp);
    if(i===9/DT)brakeStart=s.wheels[1].tireTemp;
    if(i===11/DT)frontRise=s.wheels[1].tireTemp-brakeStart;
    maxBrake=Math.max(maxBrake,s.wheels[1].brakeTemp);
    if (s.lap!==previousLap) {
      snapshots.push([s.lap,Math.round(s.fuel*10)/10,Math.round(previousWear*1000)/10]);
      previousLap=s.lap;
    }
  }
  console.log('十分钟循环台架，非赛道圈速',{distance:s.distance,maxTemp,maxBrake,engine:s.engineTemp,
    fuel:s.fuel,wear:previousWear,lapFuelWear:snapshots});
  console.log('Tyre trace',{minTread,maxTemp,rearOnLaunch,brakeStart,frontRise});
  assert.ok(minTread>30 && maxTemp<180 && maxTemp-minTread>5);
  assert.ok(rearOnLaunch>95 && brakeStart<95 && frontRise>0,'rear drive heat, front cooling then braking heat');
  assert.ok(snapshots.length>=4 && s.fuel>0 && s.fuel<48 && previousWear>.05 && previousWear<1);
  assert.ok(Number.isFinite(s.engineTemp) && Number.isFinite(s.heading) && maxBrake>480 && maxTemp>95);
});
