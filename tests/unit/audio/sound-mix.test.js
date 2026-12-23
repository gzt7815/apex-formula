import test from 'node:test';
import assert from 'node:assert/strict';
import {TurboSix} from '../../../src/v6-audio.js';
import {FormulaCar} from '../../../src/physics/vehicle.js';
import {renderScore,scoreRate} from '../../../src/menu-score.js';
import {renderButton,buttonRate} from '../../../src/button-cues.js';
import {driverProfile,readProfile,saveProfile} from '../../../src/controls/preferences.js';

function stats(samples){
  let peak=0,power=0,dc=0;
  for(const x of samples){peak=Math.max(peak,Math.abs(x));power+=x*x;dc+=x;}
  return {peak,rms:Math.sqrt(power/samples.length),dc:dc/samples.length};
}
function bands(samples,rate){
  // Goertzel power in 10 Hz bins, over one 100 ms steady-state window.
  const size=rate/10,limits=[30,180,400,850,1300,2300,4200,7000,11000];
  const powers=limits.slice(1).map((end,i)=>{
    let sum=0;
    for(let hz=limits[i];hz<end;hz+=10){
      const coeff=2*Math.cos(Math.PI*2*hz/rate);
      let a=0,b=0;
      for(let j=0;j<size;j++){
        const value=samples[j]+coeff*a-b;
        b=a;a=value;
      }
      sum+=a*a+b*b-a*b*coeff;
    }
    return sum;
  });
  const total=powers.reduce((a,b)=>a+b,0);
  return powers.map(p=>Number((100*p/total).toFixed(2)));
}

const gas={rpm:11200,gear:6,throttle:1,enginePower:544000,speed:69,grit:0,brake:0};

test('实时排气 · 满载、牵引力控制和收油有不同的能量，升降挡保留瞬态',()=>{
  for(const rate of [32000,44100,48000,96000]){
    const voice=new TurboSix(rate);
    function play(state,seconds){
      voice.drive(state);
      const samples=new Float32Array(Math.round(seconds*rate));
      voice.render(samples);
      const {peak,rms}=stats(samples);
      assert.ok(peak<.61&&rms>0);
      return samples;
    }
    play(gas,.7);
    const full=play(gas,.3),opened=stats(full);
    const cut=stats(play({...gas,gear:7,rpm:10000},.025));
    const back=stats(play({...gas,gear:7,rpm:10000},.24).subarray(Math.round(.14*rate)));
    const coast={...gas,enginePower:0,throttle:0,gear:7,brake:.67};
    const lift=stats(play(coast,.09));
    play(coast,.5);
    const closed=stats(play(coast,.2));
    const blip=stats(play({...coast,gear:6},.05));
    const tc=stats(play({...gas,tc:true,enginePower:85000},.45).subarray(Math.round(.25*rate)));
    console.log('Engine RMS',rate,JSON.stringify({open:opened.rms,cut:cut.rms,restored:back.rms,
      lift:lift.rms,coast:closed.rms,blip:blip.rms,tc:tc.rms,peak:opened.peak}));
    assert.ok(Math.abs(opened.dc)<.003);
    assert.ok(opened.rms>1.6*closed.rms && opened.rms>tc.rms*1.2);
    assert.ok(cut.rms<back.rms*.82 && back.rms>opened.rms*.72);
    assert.ok(lift.rms>closed.rms && blip.rms>1.2*closed.rms);
    if(rate===48000){
      const energy=bands(full,rate);
      console.log('Exhaust energy % [30,180,400,850,1300,2300,4200,7000,11000] Hz',JSON.stringify(energy));
      assert.ok(energy[1]>2 && energy[2]>10 && energy[3]+energy[4]+energy[5]>5);
    }
  }
});

test('实时排气 · 出弯和直道都保留低频、燃烧主音和高频脉冲',()=>{
  const rate=48000,voice=new TurboSix(rate),window=new Float32Array(rate/10);
  for(const rpm of [6000,9000,12000]){
    voice.drive({...gas,rpm,speed:rpm/180,enginePower:Math.min(550000,46*rpm)});
    for(let i=0;i<6;i++)voice.render(window);
    const power=bands(window,rate),rms=stats(window).rms;
    console.log('Exhaust by rpm',rpm,JSON.stringify({rms,power}));
    assert.ok(rms>.055&&rms<.18);
    assert.ok(power[1]+power[2]>25 && power[3]+power[4]>4 && power[5]+power[6]+power[7]>3);
  }
});

test('实时排气 · 定转速时检验非谐波底噪，保留点火与倍频',()=>{
  const voice=new TurboSix(48000),samples=new Float32Array(4800);
  voice.drive({...gas,rpm:12000});
  for(let i=0;i<10;i++)voice.render(samples);
  // Six firings per 10 ms. A Hann window isolates the space between
  // harmonic peaks and avoids counting spectral leakage as wind noise.
  let floor=0,total=0;
  for(let hz=200;hz<=10000;hz+=10){
    let a=0,b=0;
    const coeff=2*Math.cos(Math.PI*2*hz/48000);
    for(let j=0;j<samples.length;j++){
      const x=samples[j]*(.5-.5*Math.cos(2*Math.PI*j/samples.length))+coeff*a-b;
      b=a;a=x;
    }
    const power=a*a+b*b-a*b*coeff;
    if(hz%100>=30&&hz%100<=70)floor+=power;
    total+=power;
  }
  console.log('Inter-harmonic energy at 12000 rpm (%)',100*floor/total);
  assert.ok(floor/total<.01);
});

test('实时排气 · 慢帧补间连续升转，正常采样与升挡不额外拖延',()=>{
  for(const rate of [32000,44100,48000]){
    const voice=new TurboSix(rate),step=ms=>voice.render(new Float32Array(Math.round(ms*.001*rate)));
    const drive=(rpm,gear=3)=>voice.drive({...gas,rpm,gear});
    drive(7200);step(240);
    drive(10500);
    const trace=[];
    for(let i=0;i<6;i++){step(40);trace.push(voice.rpm);}
    assert.ok(trace.every((v,i)=>v>=(trace[i-1]??7200)&&v<=(trace[i-1]??7200)+750));
    assert.ok(Math.abs(trace.at(-1)-10500)<20);
    drive(8700,4);step(45);
    assert.ok(voice.rpm<8800);
    drive(8700,4);step(12);drive(9000,4);step(36);
    assert.ok(Math.abs(voice.rpm-9000)<20);
    console.log('Slow-frame sweep',rate,trace.map(Math.round));
  }
});

test('实时排气 · 无论音频线程分块长度，输出保持连续且重置可重现',()=>{
  const voice=new TurboSix(48000),whole=new Float32Array(48000),parts=new Float32Array(whole.length);
  voice.drive(gas);voice.render(whole);
  voice.reset();voice.drive(gas);
  for(let i=0;i<parts.length;i+=128)voice.render(parts.subarray(i,i+128));
  assert.ok(whole.every((x,i)=>x===parts[i]));
});

test('主页配乐 · 两声道有宽度，尾音跨越循环点，单声道合并保留节奏',()=>{
  const [l,r]=renderScore(),seconds=l.length/scoreRate;
  const rms=stats(l),right=stats(r);
  assert.equal(l.length,r.length);
  assert.ok(seconds>60&&seconds<80);
  for(const channel of [l,r]){
    const {rms,peak,dc}=stats(channel);
    assert.ok(rms>.045 && rms<.24 && peak<.9 && Math.abs(dc)<.002);
    assert.ok(Math.abs(channel[0]-channel.at(-1))<.04);
  }
  const mid=stats(l.map((x,i)=>(x+r[i])*.5)),side=stats(l.map((x,i)=>(x-r[i])*.5));
  const bars=Array.from({length:32},(_,i)=>stats(l.subarray(i*l.length/32,(i+1)*l.length/32)).rms);
  console.log('Menu loop',JSON.stringify({seconds,left:rms,right,mid:mid.rms,side:side.rms,
    seam:Math.abs(l[0]-l.at(-1)),minBar:Math.min(...bars),maxBar:Math.max(...bars)}));
  assert.ok(Math.min(...bars)>.025 && Math.max(...bars)>Math.min(...bars)*1.2);
  assert.ok(side.rms>.006 && mid.rms>side.rms*1.5);
});

test('按键音效 · 起音即时、尾端归零，选择与返回方向相反，出发保留低频',()=>{
  const rms={};
  for(const name of ['move','tap','select','back','start']){
    const pcm=renderButton(name),s=stats(pcm);
    rms[name]=s.rms;
    console.log('Button',name,JSON.stringify({...s,ms:1000*pcm.length/buttonRate}));
    assert.ok(pcm.length<=buttonRate*.25&&s.peak<.85&&s.rms>.012&&Math.abs(s.dc)<.006);
    assert.ok(pcm[0]===0&&pcm.at(-1)===0);
    assert.ok(stats(pcm.subarray(0,buttonRate*.004)).rms>.035);
    assert.deepEqual(pcm,renderButton(name));
    if(name==='start'){
      const energy=bands(pcm,buttonRate);
      assert.ok(energy[0]>12&&energy[1]+energy[2]>10);
    }
    if(name==='select'||name==='back'){
      // Estimate the strongest tonal component around the moving note.
      function note(position){
        const centre=Math.floor(position*pcm.length),width=Math.floor(buttonRate*.014);
        let best=0,hz=0;
        for(let f=250;f<=740;f+=5){
          let a=0,b=0;
          for(let i=-width;i<width;i++){
            const sample=pcm[centre+i]*(1+Math.cos(Math.PI*i/width)),p=2*Math.PI*f*i/buttonRate;
            a+=sample*Math.cos(p);b+=sample*Math.sin(p);
          }
          if(a*a+b*b>best){best=a*a+b*b;hz=f;}
        }
        return hz;
      }
      const shift=note(.7)-note(.36);
      assert.ok(name==='select'?shift>40:shift< -40,name+' sweep '+shift+' Hz');
    }
  }
  assert.ok(rms.move<rms.tap*.65&&rms.start>rms.tap);
});

test('音频偏好 · 旧存档静音时不新增声音，音乐、赛车与按键音效可独立保存',()=>{
  assert.equal(driverProfile({sound:false}).music,'off');
  assert.equal(driverProfile({music:'unknown'}).music,'soft');
  assert.equal(driverProfile({sound:false}).buttons,'off');
  assert.equal(driverProfile({music:'off'}).buttons,'off');
  assert.equal(driverProfile({buttons:'unexpected'}).buttons,'normal');
  let raw;
  const storage={setItem:(k,data)=>raw=data,getItem:()=>raw};
  const levels=['off','soft','normal'];
  for(const sound of [false,true])for(const music of levels)for(const buttons of levels){
    assert.equal(saveProfile({sound,music,buttons},storage),true);
    const restored=readProfile(storage);
    assert.equal(restored.sound,sound);
    assert.equal(restored.music,music);
    assert.equal(restored.buttons,buttons);
  }
});

test('MP4/4 · 机械换挡中持续有排气底声，负荷下降不触发第二次断火或敲击',()=>{
  for(const rate of [32000,44100,48000,96000]){
    const voice=new TurboSix(rate);
    const full={...gas,cylinders:6,induction:'twin',gear:3,shiftRPM:11750,rpm:11620,speed:50,enginePower:462000};
    const window=new Float32Array(Math.round(rate*.02));
    function read(state){
      voice.drive(state);
      voice.render(window);
      return stats(window).rms;
    }
    for(let i=0;i<26;i++)read(full);
    const before=read(full),shifted={...full,gear:4,rpm:9550};
    const gap=Array.from({length:9},()=>read({...shifted,enginePower:71000}));
    assert.equal(voice.hold,0);
    assert.equal(voice.cut,0);
    assert.equal(voice.pop,0);
    for(let i=0;i<8;i++)read(shifted);
    const after=read(shifted),floor=Math.min(...gap);
    console.log('MP4/4 shift RMS',rate,{before,floor,after});
    assert.ok(floor>before*.3&&floor<before*.9);
    assert.ok(after>before*.65);
    assert.ok(read({...full,throttle:0,enginePower:0,brake:.6})>0);
    assert.equal(voice.hold,0);
  }
});

test('MP4/4 · 真实传动负载和转速下连续升挡、降挡，低刷新率也不截断音频',()=>{
  const car=new FormulaCar({model:'mp44',assists:'beginner',speed:14});
  const s=car.state,rate=48000,C=car.spec;
  // Drive the synth using sparse snapshots (30 Hz) from the 240 Hz
  // power unit, including actual engine torque cuts and lift-off.
  const voice=new TurboSix(rate),window=new Float32Array(rate/60);
  let last=s.gear,ups=0,downs=0,remaining=0,minimum=Infinity;
  for(let frame=0;frame<500;frame++){
    const input=frame<330?{throttle:1,overtake:true}:{brake:.78};
    for(let tick=0;tick<8;tick++)car.step(input);
    if(s.gear!==last){
      if(s.gear>last)ups++;else downs++;
      last=s.gear;
      remaining=14;
    }
    voice.drive({rpm:s.rpm,throttle:s.throttle,brake:s.brake,gear:s.gear,speed:s.speed,tc:s.aids.tcActive,
      enginePower:s.enginePower,induction:C.induction,cylinders:C.cylinders,shiftRPM:C.shiftRPM,shiftTime:0});
    for(let i=0;i<2;i++){
      voice.render(window);
      if(remaining>0){
        minimum=Math.min(minimum,stats(window).rms);
        assert.equal(voice.hold,0);
        assert.equal(voice.pop,0);
        remaining--;
      }
    }
  }
  console.log('MP44 DYNAMIC',JSON.stringify({ups,downs,minimum}));
  assert.ok(ups>=3&&downs>=2&&minimum>.004&&Number.isFinite(minimum));
});
