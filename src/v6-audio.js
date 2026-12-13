// A four-stroke, alternating-bank V6. One cycle is two crank revolutions.
// The worklet and the deterministic bench test use the same sample generator.
export class TurboSix {
  constructor(rate){
    this.rate=rate;
    this.reset();
    this.wave=new Float32Array(4096);
    for(let i=0;i<4096;i++)this.wave[i]=Math.sin(2*Math.PI*i/4096);
  }
  reset(){
    this.random=314159;this.rpm=3500;this.gear=0;this.aim=3500;this.gas=this.load=0;
    this.phase=this.turboPhase=this.spool=this.wind=this.slip=0;
    this.pop=this.cut=this.blip=this.lift=this.flow=this.rough=this.rasp=0;
    this.low=this.mid=this.grain=0;
  }
  drive({rpm,throttle,gear,speed,grit,brake}){
    if(this.gear && gear!==this.gear){
      if(gear>this.gear)this.cut=1;
      else this.blip=1;
      this.pop=1;
    }
    if(this.gas-throttle>.23)this.lift=Math.max(this.lift,(this.gas-throttle)*this.spool);
    this.aim=Math.min(13500,Math.max(2600,rpm));
    this.gear=gear;this.gas=throttle;
    this.wind=Math.min(1,speed/94);
    this.slip=grit;
    this.overrun=(1-throttle)*Math.min(1,speed/30)*(.48+.52*brake);
  }
  render(out){
    const sr=this.rate,dt=1/sr,w=this.wave;
    const cutoff=1-Math.exp(-2*Math.PI*(1050+850*this.load)/sr);
    const rumble=1-Math.exp(-2*Math.PI*310/sr);
    const intake=1-Math.exp(-2*Math.PI*1450/sr);
    const treble=1-Math.exp(-2*Math.PI*6800/sr);
    const decay=Math.exp(-dt*32),relief=Math.exp(-dt*8);
    const boost=1-Math.exp(-dt*(this.gas>this.spool?5:2.8));
    const smooth=1-Math.exp(-dt*58);
    for(let i=0;i<out.length;i++){
      this.random=(Math.imul(this.random,1664525)+1013904223)>>>0;
      const n=this.random/2147483648-1;
      this.load+=smooth*(this.gas-this.load);
      this.rpm+=smooth*(this.aim+480*this.blip-this.rpm);
      const speed=this.rpm/12200;
      this.spool+=boost*(speed*this.load-this.spool);
      this.rough+=dt*260*(n-this.rough);
      this.phase=(this.phase+this.rpm*dt/120*(1+.021*this.rough))%1;
      const p=this.phase*4096;
      // Strong third order exhaust beat, lower bank and crank harmonics.
      // Slightly unequal runner lengths avoid a perfectly periodic buzz.
      const bank=w[(p*3)&4095],firing=w[(p*6+65*bank)&4095];
      const lower=.39*w[(p*2)&4095]+.5*bank+.19*w[(p*4)&4095];
      const open=.31+.66*this.load+.4*this.blip;
      const pulse=lower+.74*firing+.29*w[(p*12+288)&4095]+.11*w[(p*18+904)&4095];
      this.grain+=rumble*(n-this.grain);
      this.rasp+=intake*(n-this.rasp);
      this.flow+=treble*(n-this.flow);
      const burn=pulse*(1+this.grain*.58)+(this.rasp-this.grain)*(.53+.31*firing);
      this.low+=rumble*(burn-this.low);
      this.mid+=cutoff*(burn-this.mid);
      const exhaust=(.53*this.low+.53*this.mid)*(open*(1-.94*this.cut)+.16*(this.overrun||0));
      const pop=this.pop*(.63*this.grain+.29*w[(p*2)&4095]);
      this.turboPhase=(this.turboPhase+(780+1750*this.spool)*dt)%1;
      const whistle=w[(this.turboPhase*4096)&4095]*.024*this.spool;
      const hiss=(this.flow-this.rasp)*(.033*this.spool+.14*this.lift);
      const road=this.wind*(.078*this.grain+.067*this.rasp)+this.slip*(.32*this.rasp+.25*this.grain);
      const signal=exhaust+pop+whistle+hiss+road;
      out[i]=.31*signal/(1+.55*Math.abs(signal));
      this.cut*=decay;this.pop*=decay;this.blip*=1-dt*16;this.lift*=relief;
    }
  }
}

if(typeof registerProcessor==='function'){
  class Motor extends AudioWorkletProcessor {
    constructor(){
      super();
      this.voice=new TurboSix(sampleRate);
      this.ready=false;
      this.port.onmessage=({data})=>{
        if(!data){this.voice.reset();this.ready=false;return;}
        this.voice.drive(data);this.ready=true;
      };
    }
    process(inputs,outputs){
      if(this.ready)this.voice.render(outputs[0][0]);
      return true;
    }
  }
  registerProcessor('apex-turbo-six',Motor);
}
