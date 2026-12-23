// A low, filtered spray layer running through the same mute, pause and
// recorder bus as the engine. No additional files or audio contexts.
export function waterNoise(ctx,output){
  const source=ctx.createBufferSource(),filter=ctx.createBiquadFilter(),level=ctx.createGain();
  const buffer=ctx.createBuffer(1,Math.floor(ctx.sampleRate*2.4),ctx.sampleRate);
  const data=buffer.getChannelData(0);
  let seed=41;
  for(let i=0;i<data.length;i++)data[i]=(seed=seed*16807%2147483647)/1073741824-1;
  source.buffer=buffer;source.loop=true;
  filter.type='bandpass';filter.frequency.value=1800;filter.Q.value=.61;
  level.gain.value=0;
  source.connect(filter).connect(level).connect(output);
  source.start();
  let next=0;
  return {
    mix(s){
      if(ctx.currentTime<next)return;
      next=ctx.currentTime+.09;
      const speed=Math.min(1,s.speed/70);
      const film=s.wheels.reduce((sum,w)=>sum+w.water,0)*.25;
      level.gain.setTargetAtTime(.075*(s.rain??0)+.14*film*speed,ctx.currentTime,.08);
      filter.frequency.setTargetAtTime(1250+speed*1800,ctx.currentTime,.11);
    },
    dispose(){source.stop();source.disconnect();filter.disconnect();level.disconnect();}
  };
}
