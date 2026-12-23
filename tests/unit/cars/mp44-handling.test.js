import test from 'node:test';
import assert from 'node:assert/strict';
import {FormulaCar} from '../../../src/physics/vehicle.js';
import {DT,setupFor} from '../../../src/physics/spec.js';
import {garage} from '../../../src/cars/garage.js';
import {baseline,loadTune,planFor,prepareCar} from '../../../src/cars/setup.js';
import {keySteer,padSteer,resetSteering} from '../../../src/driving/steering.js';
import {RaceSession} from '../../../src/race/race.js';
import {venue} from '../../../src/circuits/venues.js';
import {DriverFeedback} from '../../../src/driving/feedback.js';

const stock=garage.find(c=>c.id==='mp44');
const degrees=180/Math.PI;
const round=value=>Math.round(value*1000)/1000;

function driver(speed,setup,{fuel=24,compound='medium',range=1.1}={}){
  const car=new FormulaCar({model:'mp44',speed,setup,assists:'standard',fuel,compound});
  const state=car.state;
  state.rackScale=range;
  const controls={car,state,spec:car.spec,mode:'standard',response:'smooth'};
  resetSteering(controls);
  return (device,raw,throttle,brake=0)=>{
    const steer=device==='key'?keySteer(controls,raw):device==='pad'?padSteer(controls,raw):raw;
    return car.step({throttle,brake,steer,smooth:true,hardware:device==='pad'});
  };
}

// Same chassis, dry medium, 24 kg, initial speed and driver commands.
// Both runs use the current input response to isolate setup changes.
// Only the wheel and pedals move. Measure the path of the centre of mass
// rather than assuming that a rotating chassis is following a tighter line.
function turn(speed,setup,device,angle,side=1){
  const drive=driver(speed,setup);
  let scrub=0,front=0,rear=0,tail=0,work=0,carry=0;
  let s;
  const hold=.095+.000064*speed*speed;
  for(let i=0;i<Math.round(1.65/DT);i++){
    s=drive(device,side*angle,hold);
    const [fl,fr,rl,rr]=s.wheels;
    const outside=side>0?fr:fl;
    front=Math.max(front,Math.abs(fl.angle),Math.abs(fr.angle));
    rear=Math.max(rear,Math.abs(rl.angle),Math.abs(rr.angle));
    tail=Math.max(tail,Math.abs(s.sideslip));
    if(Math.abs(Math.tan(outside.angle))>.110)scrub+=DT;
    if(i*DT>.5){
      work+=(fl.slipPower+fr.slipPower)*DT;
      carry+=side*(s.ay*Math.cos(s.sideslip)-s.ax*Math.sin(s.sideslip))*DT;
    }
  }
  return {inward:round(side*s.y),turn:round(side*(s.heading+s.sideslip)*degrees),
    kmh:round(s.speed*3.6),front:round(front*degrees),rear:round(rear*degrees),
    tail:round(tail*degrees),scrub:round(scrub),lossKJ:round(work/1000),lateral:round(carry/1.15)};
}

test('MP4/4 differential, wing and axle balance are real, editable garage settings',()=>{
  const plan=baseline(stock);
  const qualified=prepareCar(stock,planFor(stock,'qualifying'));
  assert.deepEqual(qualified.setup,setupFor(stock.setup));
  assert.equal(qualified.compound,'soft');
  assert.equal(qualified.fuel,8);
  const saved=loadTune(stock,{id:'bahrain'},{getItem:()=>JSON.stringify({frontWing:98,rollFront:49,diffPower:111})});
  assert.equal(saved.frontWing,98);assert.equal(saved.rollFront,49);assert.equal(saved.diffPower,111);
  assert.equal(saved.diffCoast,plan.diffCoast);
  assert.deepEqual(garage.filter(c=>c!==stock).map(c=>c.setup),Array(7).fill({}));
  const generic=new FormulaCar({model:'mp44',speed:60,setup:{}}).step();
  const tuned=new FormulaCar({model:'mp44',speed:60,setup:stock.setup}).step();
  assert.equal(tuned.spec,generic.spec);
  assert.ok(tuned.aeroFront>generic.aeroFront&&tuned.aeroFront<.44);
  assert.ok(tuned.dragX<generic.dragX*1.04);
});

test('MP4/4 measured low-speed full lock and medium / fast turns in both directions',()=>{
  const failures=[];
  for(const [speed,angle] of [[22,.85],[32,.73],[45,.57],[58,.47]]){
    for(const [device,command] of [['rack',angle],['key',1],['pad',1]]){
      const neutral=turn(speed,{},device,command);
      const tuned=turn(speed,stock.setup,device,command);
      const right=turn(speed,stock.setup,device,command,-1);
      console.log('MP44 CORNER',speed,device,JSON.stringify({neutral,tuned}));
      if(!(tuned.inward>0&&right.inward>0&&Math.abs(right.turn-tuned.turn)<.15&&
         tuned.tail<9&&right.tail<9))failures.push({speed,device,tuned,right});
    }
  }
  assert.deepEqual(failures,[]);
});

// Hold, unload, reverse and release at full input. No line guidance.
function transition(vehicle,range,device,entry,action){
  const drive=driver(entry,vehicle.setup,{...vehicle,range});
  const swap=action==='switch';
  let peak=0,scrub=0,first=0,second=0,atPeak,s;
  for(let i=0;i<Math.round(2.4/DT);i++){
    const t=i*DT;
    const raw=t>=1.65?0:swap&&t>=.8?-1:1;
    const coasting=action==='lift'||(action==='trail'&&t<.6);
    const gas=action==='power'?1:action==='midlift'?(t<.55?.55:0):coasting?0:.12+.00006*entry*entry;
    const brake=action==='trail'?.25*Math.max(0,1-t/.6):0;
    s=drive(device,raw,gas,brake);
    const path=s.heading+s.sideslip;
    if(t<.8)first=path;
    if(t<1.65)second=path;
    if(s.speed>7&&Math.abs(s.sideslip)*degrees>peak){
      peak=Math.abs(s.sideslip)*degrees;
      const rear=s.v+s.yawRate*s.wheels[2].x;
      atPeak={kmh:round(s.speed*3.6),body:round(s.sideslip*degrees),
        rear:round(Math.atan2(rear,s.u)*degrees),yaw:round(s.yawRate)};
    }
    const outer=s.wheels[raw<0?0:1];
    if(raw&&Math.abs(Math.tan(outer.angle))>.110)scrub+=DT;
  }
  return {peak:round(peak),atPeak,end:round(Math.abs(s.sideslip)*degrees),scrub:round(scrub),
    path:round((swap?first-second:second)*degrees),exit:round(s.u*3.6)};
}

test('MP4/4 standard controls under power, lift, trail braking and a direction change',()=>{
  const failures=[];
  for(const action of ['lift','power','trail','switch','midlift']){
    const cases=[];
    for(const preset of ['stock','qualifying']){
      const vehicle=prepareCar(stock,planFor(stock,preset));
      for(const range of [1,1.1,1.2])for(const device of ['key','pad']){
        for(const entry of [14,18,22,28,36,45,58,70]){
          const r=transition(vehicle,range,device,entry,action);
          const record={preset,range,device,entry,...r};
          cases.push(record);
          const hairpin=entry===14&&(action==='lift'||action==='trail');
          if(!(r.peak<9&&r.end<3&&r.path>(hairpin?80:0)&&r.exit>0))failures.push({action,...record});
        }
      }
    }
    const worst=key=>cases.reduce((a,b)=>a[key]>b[key]?a:b);
    const tight=cases.filter(r=>r.entry===14);
    const example=cases.find(r=>r.entry===22&&r.preset==='stock'&&r.range===1.2&&r.device==='pad');
    console.log('MP44 LOAD',action,JSON.stringify({count:cases.length,peak:worst('peak'),end:worst('end'),
      scrub:worst('scrub'),minSlow:Math.min(...tight.map(r=>r.path)),example,lost:cases.filter(r=>r.peak>=9).length}));
  }
  assert.equal(failures.length,0,JSON.stringify(failures.slice(0,4)));
});

test('A tight rolling turn is distinct from outward rear sliding in either direction',()=>{
  for(const side of [1,-1]){
    const s=new FormulaCar({model:'mp44',speed:6,setup:stock.setup}).state;
    const feedback=new DriverFeedback();
    const tick=()=>{
      for(let i=0;i<32;i++){
        s.time+=DT;
        feedback.step(s,{heading:s.heading},{},false);
      }
    };
    s.sideslip=side*.17;
    s.u=s.speed*Math.cos(s.sideslip);
    s.v=s.speed*Math.sin(s.sideslip);
    s.yawRate=-s.v/s.wheels[2].x;
    tick();
    assert.equal(feedback.current,'');
    s.v*=-1;
    s.sideslip*=-1;
    tick();
    assert.match(feedback.current,/车尾侧滑/);
  }
});

test('MP4/4 eases an overloaded rear axle without suppressing countersteer',()=>{
  const car=new FormulaCar({model:'mp44',speed:18,setup:stock.setup,assists:'standard',fuel:24});
  const controls={car,state:car.state,spec:car.spec,mode:'standard',response:'smooth'};
  const hold=(side,angle)=>{
    resetSteering(controls);
    controls.state.wheels[2].angle=controls.state.wheels[3].angle=angle;
    for(let k=0;k<140;k++)padSteer(controls,side);
    return Math.abs(controls.rack);
  };
  const normal=hold(1,0);
  assert.equal(hold(1,.04),normal);
  assert.equal(hold(1,-.11),normal);
  assert.ok(hold(1,.09)<normal);
  assert.ok(hold(1,.11)<hold(1,.09));
  assert.equal(hold(-1,-.11),hold(1,.11));
  assert.equal(hold(.15,.11),hold(.15,0));
});

test('MP4/4 keeps full low-speed travel, centre sensitivity, driver opt-outs and countersteer',()=>{
  const held=(speed,stick,{model='mp44',response='smooth',mode='standard'}={})=>{
    const car=new FormulaCar({model,speed,assists:mode,fuel:24});
    const controls={car,state:car.state,spec:car.spec,mode,response};
    resetSteering(controls);
    for(let k=0;k<150;k++)padSteer(controls,stick);
    return controls.rack;
  };
  assert.equal(held(0,1),1);
  assert.equal(held(9,-1),-1);
  for(const v of [22,32,45,58]){
    const values=[0,.15,.35,.55,.7,.9,1].map(x=>held(v,x));
    assert.ok(values.every((val,i)=>i===0?val===0:val>values[i-1]));
    assert.ok(values.at(-1)<1);
    assert.equal(held(v,.15),held(v,.15,{model:'apex'}));
    assert.equal(held(v,-1,{response:'direct'}),-1);
    assert.equal(held(v,1,{mode:'manual'}),1);
    for(const other of garage.filter(c=>c!==stock))assert.equal(held(v,1,{model:other.id}),1);
  }
  const car=new FormulaCar({model:'mp44',speed:32,setup:stock.setup,assists:'standard',fuel:24});
  const controls={car,state:car.state,spec:car.spec,mode:'standard',response:'smooth'};
  resetSteering(controls);
  for(let i=0;i<160;i++)car.step({steer:padSteer(controls,1),throttle:.15});
  assert.ok(car.state.yawRate>.22);
  const lock=controls.rack;
  for(let i=0;i<84;i++)padSteer(controls,-1);
  assert.ok(controls.rack<-lock);
  for(let i=0;i<84;i++)padSteer(controls,0);
  assert.equal(controls.rack,0);
});

// Reproduce the qualifying controls with a fresh track and identical tyres.
// Use the dashboard update frequency to decide when to press a direction.
function bahrain(vehicle){
  const track=venue('bahrain');
  const game=new RaceSession('beginner',track,vehicle,{solo:true});
  game.ranked=true;
  game.startFlying();
  let axis=0,near=Infinity,scrub=0,slide=0,peak=0;
  const bends=track.turns.map(()=>({min:Infinity,margin:Infinity,front:0}));
  for(let tick=0;tick<235/DT&&game.lap===1;tick++){
    const s=game.state,p=game.pose,d=p.d;
    if(!game.runIn&&tick%16===0){
      const b=track.turns.find(t=>t.end>d)??track.turns[0];
      const gap=d>=b.start&&d<b.end?0:(b.start-d+track.length)%track.length;
      axis=gap<s.speed*.65?b.side:0;
    }
    if(!game.runIn){
      const ix=track.turns.findIndex(b=>d>=b.start&&d<=b.end);
      const front=Math.max(...s.wheels.slice(0,2).map(w=>Math.abs(w.angle)))*degrees;
      const margin=p.edge-Math.abs(p.offset);
      near=Math.min(near,margin);
      if(ix>=0){
        const bend=bends[ix];
        bend.min=Math.min(bend.min,s.speed*3.6);
        bend.front=Math.max(bend.front,front);
        bend.margin=Math.min(bend.margin,margin);
        if(front>Math.atan(.110)*degrees)scrub+=DT;
        if(Math.abs(s.sideslip)>.1)slide+=DT;
      }
      peak=Math.max(peak,s.speed*3.6);
    }
    game.step({throttle:1,axis});
  }
  return {valid:!!game.last?.valid,hits:game.hits,seconds:round(game.last?.time),peak:round(peak),
    near:round(near),scrub:round(scrub),slide:round(slide),
    turns:bends.map(b=>[round(b.min),round(b.front),round(b.margin)])};
}

test('MP4/4 Bahrain qualifying from the final turn with steering keys',()=>{
  for(const preset of ['stock','qualifying']){
    const lap=car=>bahrain(prepareCar(car,planFor(car,preset)));
    const neutral=lap({...stock,setup:{}}),tuned=lap(stock);
    console.log('MP44 BAHRAIN',preset,JSON.stringify({neutral,tuned}));
    assert.ok(tuned.valid&&tuned.hits===0);
  }
});
