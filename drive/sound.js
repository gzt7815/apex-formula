// Procedural motor and tyre noise. A single mix bus fades on pause/blur.
export function soundEngine() {
  let ctx,out,osc=[],air,filter;
  function unlock() {
    if(!window.AudioContext) return;
    if(ctx){if(ctx.state==='suspended') ctx.resume().catch(()=>{});return;}
    ctx=new AudioContext();
    const gain=(level,into)=>{
      const g=ctx.createGain();
      g.gain.value=level;
      g.connect(into);return g;
    };
    out=gain(0,ctx.destination);
    const engine=ctx.createBiquadFilter();
    engine.type='lowpass';engine.frequency.value=1800;engine.connect(out);
    for(const [ratio,level,type] of [[.5,.13,'triangle'],[1,.18,'sawtooth'],[2,.09,'triangle'],[3,.21,'sawtooth'],[3.012,.09,'sine'],[6,.05,'triangle']]){
      const o=ctx.createOscillator();o.type=type;
      o.connect(gain(level,engine));o.start();osc.push({o,ratio});
    }
    const noise=ctx.createBufferSource();
    noise.buffer=ctx.createBuffer(1,ctx.sampleRate*2,ctx.sampleRate);
    const data=noise.buffer.getChannelData(0);
    for(let i=0;i<data.length;i++) data[i]=Math.random()*2-1;
    noise.loop=true;
    filter=ctx.createBiquadFilter();filter.type='bandpass';filter.Q.value=1.4;
    air=gain(0,out);noise.connect(filter);filter.connect(air);noise.start();
  }
  function mix(s,play) {
    if(!ctx) return;
    const ramp=(param,v)=>param.setTargetAtTime(v,ctx.currentTime,.034);
    ramp(out.gain,play && s.fuel>0 ? .105+.156*s.throttle : 0);
    if(!play) return;
    for(const {o,ratio} of osc) ramp(o.frequency,ratio*s.rpm/60);
    const loose=Math.min(1,(s.surfaceDrag||0)*3)*Math.min(1,s.speed/10);
    ramp(air.gain,.003*s.speed+.84*s.haptics.weak+1.6*s.haptics.strong+.55*loose);
    ramp(filter.frequency,320+1180*s.haptics.weak+2050*loose);
  }
  return {unlock,mix};
}
