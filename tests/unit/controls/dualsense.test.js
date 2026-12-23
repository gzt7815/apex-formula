import test from 'node:test';
import assert from 'node:assert/strict';
import {crc32} from 'node:zlib';
import {GamepadDriver,FormulaCar} from '../../../src/index.js';
import {effects,packet,outputReport} from '../../../src/controls/dualsense-report.js';
import {PedalFeedback} from '../../../src/controls/pedal-feedback.js';
import {driverProfile,saveProfile,readProfile} from '../../../src/controls/preferences.js';

const pad=(id='Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 0ce6)')=>({
  id,index:0,mapping:'standard',axes:[0,0],buttons:Array.from({length:17},()=>({value:0}))
});
const settle=()=>new Promise(resolve=>setImmediate(resolve));
const report=(id=2,size=47)=>({collections:[{usagePage:1,usage:5,outputReports:[
  {reportId:id,items:[{reportSize:8,reportCount:size}]}
]}]});
const neutral=effects();
function fake(t,id=2){
  const writes=[],hid=new EventTarget(),driver=new GamepadDriver(),controller=pad();
  const device={vendorId:0x054c,productId:0x0ce6,...report(id,id===2?47:77),
    async open(){this.opened=true;},async close(){this.opened=false;},
    async sendReport(num,data){assert.equal(num,id);writes.push(data);}
  };
  hid.requestDevice=async options=>{
    assert.deepEqual(options.filters,[{vendorId:0x054c,productId:0x0ce6,usagePage:1,usage:5}]);
    return [device];
  };
  Object.defineProperty(navigator,'hid',{configurable:true,value:hid});
  t.after(()=>{driver.dualsense.disconnect();delete navigator.hid;});
  driver.read(controller);
  return {driver,pad:controller,device,hid,writes,ds:driver.dualsense};
}

test('DualSense · 力度独立保存，旧存档和损坏值不会开启设备',()=>{
  const store={getItem(){return this.raw;},setItem(key,value){this.raw=value;}};
  const p=driverProfile({vibration:0,brakeForce:1,throttleForce:.35,dualsense:true});
  saveProfile(p,store);
  assert.deepEqual(readProfile(store),p);
  assert.equal(p.dualsense,undefined);
  assert.equal(driverProfile({brakeForce:-1}).brakeForce,.72);
  assert.equal(driverProfile({throttleForce:0}).throttleForce,0);
});

test('DualSense · 仅写马达和扳机，R2 轻、L2 渐硬，辅助脉冲和关闭互相独立',()=>{
  const data=effects({brakeForce:1,throttleForce:1});
  assert.deepEqual([...data.slice(0,10)],[15,0,0,0,0,0,0,0,0,0]);
  assert.ok(data.slice(32).every(v=>!v));
  const zones=(start,bytes=data)=>{
    assert.equal(bytes[start],0x21);
    const mask=Buffer.from(bytes).readUInt16LE(start+1),fields=Buffer.from(bytes).readUInt32LE(start+3);
    return Array.from({length:10},(_,i)=>mask&(1<<i)?1+((fields>>>(3*i))&7):0);
  };
  assert.deepEqual(zones(10),[0,0,0,1,1,1,1,2,2,2]);
  assert.deepEqual(zones(21),[0,2,4,5,6,6,7,7,8,8]);
  for(const gain of [.35,.72,1]){
    const both=effects({brakeForce:gain,throttleForce:gain});
    const l=zones(21,both),r=zones(10,both);
    assert.ok(l[1]>0&&r[1]===0);
    assert.ok(l.every((v,i)=>!i||v>r[i]));
    assert.ok(l[9]>=3*r[9]);
  }
  const abs=effects({brakeForce:1,abs:true,throttleForce:0,tc:true,weak:4,strong:-1});
  assert.deepEqual([abs[2],abs[3],abs[10],abs[21],abs[30]],[255,0,5,0x26,14]);
  const tc=effects({throttleForce:.35,tc:true,brakeForce:0});
  assert.deepEqual([tc[10],tc[19],tc[21]],[0x26,24,5]);
  assert.deepEqual([neutral[2],neutral[3],neutral[10],neutral[21]],[0,0,5,5]);
});

test('DualSense · USB 按描述符补零，蓝牙按序列和 HIDP 前缀验算 CRC',()=>{
  const common=effects({brakeForce:1,throttleForce:.35,weak:.42,strong:.73});
  for(const size of [47,63]){
    const bytes=packet(common,outputReport(report(2,size)),0);
    assert.equal(bytes.length,size);
    assert.deepEqual(bytes.slice(0,47),common);
    assert.ok(bytes.slice(47).every(v=>!v));
  }
  for(const seq of [0,1,15,16,17]){
    const bytes=packet(common,outputReport(report(49,77)),seq);
    assert.equal(bytes.length,77);
    assert.deepEqual([...bytes.slice(0,2)],[(seq%16)*16,0x10]);
    assert.deepEqual(bytes.slice(2,49),common);
    assert.equal(Buffer.from(bytes).readUInt32LE(73),crc32(Buffer.from([0xa2,49,...bytes.slice(0,73)])));
  }
  for(const args of [[2,14],[49,47],[48,77]])assert.equal(outputReport(report(...args)),undefined);
});

test('DualSense · 只有明确选择的单只手柄可连接，取消、拒绝和过期选择均不写入',async t=>{
  const {ds,driver,hid,pad:p,writes,device}=fake(t);
  const choose=hid.requestDevice;
  for(const id of ['Xbox Wireless Controller','DualShock 4 (Vendor: 054c Product: 09cc)']){
    driver.read(pad(id));assert.equal(await ds.connect(),false);
  }
  driver.poll(0,{getGamepads:()=>[p,{...p,index:1}]});
  assert.equal(ds.status,'multiple');
  assert.equal(await ds.connect(),false);
  driver.read(p);
  hid.requestDevice=async()=>[];
  assert.equal(await ds.connect(),false);
  assert.equal(ds.status,'cancelled');
  hid.requestDevice=async()=>{throw new DOMException('denied','NotAllowedError');};
  assert.equal(await ds.connect(),false);
  assert.equal(ds.status,'denied');
  hid.requestDevice=choose;
  const stale=ds.connect();
  driver.read(null);
  assert.equal(await stale,false);
  assert.equal(device.opened,undefined);
  assert.deepEqual(writes,[]);
});

test('DualSense · 浏览器禁止 WebHID 时输入、基础震动仍可用',async t=>{
  const driver=new GamepadDriver(),p=pad();
  Object.defineProperty(navigator,'hid',{configurable:true,get(){throw new DOMException('blocked','SecurityError');}});
  t.after(()=>{delete navigator.hid;});
  p.vibrationActuator={playEffect:()=>Promise.resolve('complete')};
  assert.ok(driver.read(p).connected);
  assert.equal(driver.dualsense.status,'unsupported');
  assert.equal(await driver.dualsense.connect(),false);
  assert.equal(driver.rumble.status,'ready');
});

test('DualSense · 慢写入丢弃过期效果，暂停与换手柄释放阻力，迟到回调不串到新设备',async t=>{
  const {ds,driver,writes,device,pad:p}=fake(t);
  assert.ok(await ds.connect());
  assert.deepEqual(writes,[neutral]);
  let done;
  device.sendReport=(id,data)=>{
    writes.push(data);
    if(writes.length===2)return new Promise(resolve=>{done=resolve;});
  };
  ds.drive({brakeForce:.72});
  ds.drive({throttleForce:1,tc:true});
  driver.stopFeedback();
  done();await settle();
  assert.deepEqual(writes,[neutral,effects({brakeForce:.72}),neutral]);
  ds.drive({throttleForce:.35});
  driver.read({...p,index:1});
  await settle();
  assert.equal(ds.ready,false);
  assert.equal(device.opened,false);
  assert.equal(writes.length,5);
  assert.deepEqual(writes.at(-1),neutral);
});

test('DualSense · 写入失败先释放再回退，普通 Gamepad 马达与输入仍有效',async t=>{
  const {ds,driver,device,pad:p,writes}=fake(t);
  assert.ok(await ds.connect());
  const send=device.sendReport.bind(device);
  device.sendReport=async (id,data)=>{
    if(data[21]!==5)throw new Error('link lost');
    await send(id,data);
  };
  ds.drive({brakeForce:.72});
  await settle();
  assert.equal(ds.ready,false);
  assert.equal(ds.status,'failed');
  assert.deepEqual(writes,[neutral,neutral]);
  assert.equal(device.opened,false);
  const events=[];
  p.vibrationActuator={playEffect:e=>events.push(e)};
  p.buttons[7].value=1;
  assert.equal(driver.read(p).throttle,1);
  driver.feedback({speed:23,wheels:[{grounded:true,material:'kerb'}]});
  assert.deepEqual(events,['dual-rumble']);
});

test('DualSense · 蓝牙连接先静默，丢失连接后不能重放测试信号',async t=>{
  const {ds,device,writes,hid}=fake(t,49);
  assert.ok(await ds.connect());
  assert.equal(ds.transport,'蓝牙');
  ds.test('throttleForce',.72);
  await settle();
  const drop=new Event('disconnect');
  drop.device=device;hid.dispatchEvent(drop);
  await settle();
  assert.equal(ds.ready,false);
  assert.deepEqual(writes.map(d=>[d[0],d[12],d[23]]),[[0,5,5],[16,0x21,5],[32,5,5]]);
});

test('DualSense · 相同输出不重复发送，驾驶更新中断后主动停振并释放两侧扳机',async t=>{
  const {ds,writes}=fake(t);
  assert.ok(await ds.connect());
  const held={brakeForce:1,throttleForce:.35,strong:.5};
  for(let i=0;i<5;i++){ds.drive(held);await settle();}
  assert.equal(writes.length,2);
  await new Promise(resolve=>setTimeout(resolve,550));
  assert.deepEqual(writes,[neutral,effects(held),neutral]);
});

test('DualSense · 同挡同油门，回正方向时静默，带转向出弯打滑时后轴震动',()=>{
  const profile=driverProfile();
  for(const steer of [0,.45]){
    const car=new FormulaCar({speed:20,assists:'manual'}),feel=new PedalFeedback();
    let spin=false,peak=0,frames=0;
    for(let i=0;i<120;i++){
      const s=car.step({throttle:.5,steer});
      assert.equal(s.gear,1);
      spin ||= s.wheels.some(w=>w.spinning);
      feel.capture(s,car.brakeBias);
      const f=feel.sample(i*1000/240,profile,{lt:0,rt:.5});
      if(f){
        frames++;
        peak=Math.max(peak,f.strong);
        assert.ok(!f.tc);
      }
    }
    assert.equal(frames,30);
    assert.equal(spin,!!steer);
    if(steer)assert.ok(peak>.6);
    else assert.equal(peak,0);
  }
});

test('DualSense · 实际轮胎抓地和辅助状态驱动反馈，不改写相同输入下的车辆状态',()=>{
  function run(mode,command,grip=1){
    const options={assists:mode,speed:command.brake?70:22};
    const car=new FormulaCar(options),reference=new FormulaCar(options);
    const feel=new PedalFeedback(),frames=[],profile=driverProfile();
    for(let i=0;i<280;i++){
      const s=car.step(command,{grip});
      reference.step(command,{grip});
      feel.capture(s,car.brakeBias);
      if(i%5===4)frames.push(feel.sample(i*1000/240,profile,{lt:command.brake??0,rt:command.throttle??0}));
    }
    assert.deepEqual(car.state,reference.state);
    return frames;
  }
  const brake=run('manual',{brake:.8}),slick=run('manual',{brake:.8},.6);
  assert.ok(brake[0].brakeLimit>slick[0].brakeLimit+.2);
  assert.ok(brake[0].brakeLimit>brake.at(-1).brakeLimit+.2);
  assert.ok(brake.some(f=>f.weak>.6)&&!brake.some(f=>f.abs));
  assert.ok(run('standard',{brake:.8}).some(f=>f.abs));
  const power=run('manual',{throttle:1});
  assert.ok(power.some(f=>f.strong>.6)&&!power.some(f=>f.tc));
  assert.ok(run('standard',{throttle:1}).some(f=>f.tc));
});

test('DualSense · 逐步保留短接地、轮胎侧滑、换挡与触底，回到直道及时归零',()=>{
  const car=new FormulaCar({speed:35}),s=car.state,w=s.wheels[0],profile=driverProfile();
  const feel=new PedalFeedback(),capture=()=>feel.capture(s,car.brakeBias);
  let now=0;
  const take=()=>feel.sample(now+=20,profile,{lt:0,rt:0});
  for(const material of ['grass','kerb','gravel']){
    w.material=material;w.roadHeight=.045;w.roadVelocity=.84;capture();
    w.material='asphalt';capture();
    const f=take();
    assert.ok(material==='grass'?f.weak>f.strong:f.strong>f.weak);
    capture();const quiet=take();assert.equal(quiet.strong+quiet.weak,0);
  }
  w.grounded=false;w.material='kerb';w.locked=w.absActive=true;capture();
  const air=take();assert.equal(air.weak+air.strong,0);assert.equal(air.abs,false);
  w.grounded=true;w.material='asphalt';w.locked=w.absActive=false;
  w.demand=1.4;capture();assert.ok(take().weak>0);
  w.demand=0;s.wheels[2].demand=1.4;capture();assert.ok(take().strong>0);
  s.wheels[2].demand=0;s.gear++;capture();assert.ok(take().strong>0);
  s.floorContact=true;capture();assert.ok(take().strong>0);
  capture();assert.equal(take().strong,0);
  assert.equal(feel.sample(now+2,profile,{}),undefined);
});
