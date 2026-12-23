import test from 'node:test';
import assert from 'node:assert/strict';
import {TurboSix} from '../../../src/v6-audio.js';

test('四冲程 V6 每两转六次点火，主阶次随转速变化且换挡不会过载',()=>{
  for(const rate of [44100,48000]){
    const voice=new TurboSix(rate),sample=new Float32Array(rate);
    const measure=hz=>{
      let x=0,y=0;
      for(let i=0;i<sample.length;i++){
        const a=2*Math.PI*i*hz/rate;
        x+=sample[i]*Math.cos(a);y+=sample[i]*Math.sin(a);
      }
      return Math.hypot(x,y)*2/rate;
    };
    for(const rpm of [6000,9000,12000]){
      const state={rpm,throttle:.95,gear:4,speed:50,grit:0,brake:0};
      voice.drive(state);
      voice.render(sample);
      voice.render(sample);
      const beat=measure(rpm/20),fifth=measure(rpm/12);
      console.log('V6 order',rate,rpm,beat,fifth);
      assert.ok(beat>.015 && beat>2*fifth);
      voice.drive({...state,gear:5});
      assert.equal(voice.cut,1);
      voice.render(sample);
      voice.drive({...state,gear:4,throttle:0,brake:.6});
      assert.ok(voice.blip===1 && voice.lift>0);
      voice.render(sample);
      assert.ok(sample.every(x=>Number.isFinite(x)&&Math.abs(x)<.65));
    }
  }
});
