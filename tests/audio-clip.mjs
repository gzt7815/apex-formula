import {writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import assert from 'node:assert/strict';

// The browser test already taps the game's final output upstream of a
// zero-gain monitor. Keep six seconds of that exact output for listening.
// No microphone, desktop capture, game clock changes or substitute synth.
export async function audioClip(page,filename='apex-engine.wav',actions){
  const channels=actions?2:1;
  const recording=page.evaluate(async channels=>{
    const {ac,tap,silent,Node}=window.monitor;
    const source=`registerProcessor('witness',class extends AudioWorkletProcessor{
      constructor(){super();this.samples=new Float32Array(6*sampleRate*${channels});this.i=0;}
      process(inputs){
        const [left,right=left]=inputs[0];
        if(!left)return true;
        for(let i=0;i<left.length&&this.i<this.samples.length;i++){
          this.samples[this.i++]=left[i];
          if(${channels}===2)this.samples[this.i++]=right[i];
        }
        if(this.i<this.samples.length)return true;
        this.port.postMessage(this.samples,[this.samples.buffer]);
        return false;
      }
    });`;
    const url=URL.createObjectURL(new Blob([source],{type:'text/javascript'}));
    try{await ac.audioWorklet.addModule(url);}finally{URL.revokeObjectURL(url);}
    const recorder=new Node(ac,'witness',{channelCount:channels,channelCountMode:'explicit'});
    const samples=new Promise((resolve,reject)=>{
      const timer=setTimeout(()=>reject(Error('No audio callback')),20000);
      recorder.port.onmessage=({data})=>{clearTimeout(timer);resolve(data);};
    });
    tap.connect(recorder);recorder.connect(silent);
    window.recordingMix=true;
    const result=await samples;
    window.recordingMix=false;
    tap.disconnect(recorder);recorder.disconnect();
    const pcm=Int16Array.from(result,s=>Math.round(Math.max(-1,Math.min(1,s))*32767));
    const bytes=new Uint8Array(pcm.buffer);
    let raw='';
    for(let i=0;i<bytes.length;i+=8192)raw+=String.fromCharCode(...bytes.subarray(i,i+8192));
    return {rate:ac.sampleRate,data:btoa(raw)};
  },channels);
  if(actions){
    await page.waitForFunction(()=>window.recordingMix);
    await actions();
  }
  const {rate,data}=await recording;
  const body=Buffer.from(data,'base64');
  const h=Buffer.alloc(44);
  h.write('RIFF');h.writeUInt32LE(body.length+36,4);h.write('WAVEfmt ',8);
  h.writeUInt32LE(16,16);h.writeUInt16LE(1,20);h.writeUInt16LE(channels,22);
  h.writeUInt32LE(rate,24);h.writeUInt32LE(rate*2*channels,28);
  h.writeUInt16LE(2*channels,32);h.writeUInt16LE(16,34);
  h.write('data',36);h.writeUInt32LE(body.length,40);
  await writeFile(join(process.env.RUNNER_TEMP,filename),Buffer.concat([h,body]));
  const levels=[];
  let peak=0;
  for(let block=0;block<12;block++){
    let power=0;
    for(let i=block*rate*channels;i<(block+1)*rate*channels;i+=2){
      const y=body.readInt16LE(i)/32768;
      peak=Math.max(peak,Math.abs(y));power+=y*y;
    }
    levels.push(+Math.sqrt(power*2/rate/channels).toFixed(4));
  }
  console.log('Live audio',JSON.stringify({filename,rate,peak,levels}));
  if(actions){
    assert.ok(peak>.12&&peak<.9,'audible menu without clipping');
    assert.ok(levels.filter(x=>x>.005).length>=3,'multiple audible button presses');
    // The switch contacts are central. Only the launch should travel
    // across the stereo field. Verify the actual output in 40 ms windows.
    const span=Math.round(rate*.04);
    let approach=0,recede=0;
    for(let i=0;i+span<=6*rate;i+=span){
      let left=0,right=0;
      for(let j=i;j<i+span;j++){
        left+=(body.readInt16LE(j*4)/32768)**2;
        right+=(body.readInt16LE(j*4+2)/32768)**2;
      }
      if(left>span*.012**2&&left>right*1.6)approach++;
      if(approach>=2&&right>span*.012**2&&right>left*1.6)recede++;
    }
    console.log('Stereo pass',JSON.stringify({approach,recede,span}));
    assert.ok(approach>=2&&recede>=2,'audible left approach and right departure');
    assert.ok(levels.at(-1)<.005,'the full pass fades out before the recording ends');
  }else assert.ok(peak<.62&&Math.max(...levels)>.02);
  assert.equal(body.length,12*rate*channels);
}
