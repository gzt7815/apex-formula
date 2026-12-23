import {writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import assert from 'node:assert/strict';

// The browser test already taps the game's final output upstream of a
// zero-gain monitor. Keep six seconds of that exact output for listening.
// No microphone, desktop capture, game clock changes or substitute synth.
export async function audioClip(page,filename='apex-engine.wav',actions){
  const recording=page.evaluate(async()=>{
    const {ac,tap,silent,Node}=window.monitor;
    const source=`registerProcessor('witness',class extends AudioWorkletProcessor{
      constructor(){super();this.samples=new Float32Array(6*sampleRate);this.i=0;}
      process(inputs){
        const channel=inputs[0]?.[0];
        if(!channel)return true;
        this.samples.set(channel.subarray(0,this.samples.length-this.i),this.i);
        this.i+=channel.length;
        if(this.i<this.samples.length)return true;
        this.port.postMessage(this.samples,[this.samples.buffer]);
        return false;
      }
    });`;
    const url=URL.createObjectURL(new Blob([source],{type:'text/javascript'}));
    try{await ac.audioWorklet.addModule(url);}finally{URL.revokeObjectURL(url);}
    const recorder=new Node(ac,'witness');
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
  });
  if(actions){
    await page.waitForFunction(()=>window.recordingMix);
    await actions();
  }
  const {rate,data}=await recording;
  const body=Buffer.from(data,'base64');
  const h=Buffer.alloc(44);
  h.write('RIFF');h.writeUInt32LE(body.length+36,4);h.write('WAVEfmt ',8);
  h.writeUInt32LE(16,16);h.writeUInt16LE(1,20);h.writeUInt16LE(1,22);
  h.writeUInt32LE(rate,24);h.writeUInt32LE(rate*2,28);
  h.writeUInt16LE(2,32);h.writeUInt16LE(16,34);
  h.write('data',36);h.writeUInt32LE(body.length,40);
  await writeFile(join(process.env.RUNNER_TEMP,filename),Buffer.concat([h,body]));
  const levels=[];
  let peak=0;
  for(let block=0;block<12;block++){
    let power=0;
    for(let i=block*rate;i<(block+1)*rate;i+=2){
      const y=body.readInt16LE(i)/32768;
      peak=Math.max(peak,Math.abs(y));power+=y*y;
    }
    levels.push(+Math.sqrt(power*2/rate).toFixed(4));
  }
  console.log('Live audio',JSON.stringify({filename,rate,peak,levels}));
  if(actions){
    assert.ok(peak>.12&&peak<.9,'audible menu without clipping');
    assert.ok(levels.filter(x=>x>.005).length>=3,'multiple audible button presses');
  }else assert.ok(peak<.62&&Math.max(...levels)>.02);
  assert.equal(body.length,12*rate);
}
