// Short damped pipe resonances excited by combustion and gas flow. Unlike
// crank harmonics their frequencies stay nearly fixed as engine speed rises.
function pipe(rate,hz,q) {
  const a=2*Math.PI*hz/rate,k=Math.sin(a)/(2*q),g=k/(1+k);
  const c=2*Math.cos(a)/(1+k),r=(1-k)/(1+k);
  let y=0,z=0,u=0,v=0;
  return x=>{
    const next=g*(x-v)+c*y-r*z;
    v=u;u=x;z=y;y=next;
    return next;
  };
}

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
    this.low=this.mid=this.grain=this.overrun=0;
    this.collector=pipe(this.rate,183,2.6);
    this.box=pipe(this.rate,492,1.4);
    this.header=pipe(this.rate,1110,2.1);
    this.turbine=pipe(this.rate,2740,1.6);
    this.burst=0;this.ignition=1;this.cylinder=-1;
    this.tails=new Float32Array(2048);this.head=0;
    this.primary=Math.round(this.rate*.0028);
    this.returnPath=Math.round(this.rate*.0057);
  }
  drive({rpm,throttle,gear,speed,grit,brake}){
    if(this.gear && gear!==this.gear){
      if(gear>this.gear)this.cut=1;
      else this.blip=1;
      this.pop=1;
    }
    if(this.gas>throttle)this.lift=Math.min(1,this.lift+(this.gas-throttle)*this.spool);
    this.aim=Math.min(13500,Math.max(2600,rpm));
    this.gear=gear;this.gas=throttle;
    this.wind=Math.min(1,speed/94);
    this.slip=grit;
    this.overrun=(1-throttle)*Math.min(1,speed/30)*(.48+.52*brake);
  }
  render(out){
    const sr=this.rate,dt=1/sr,w=this.wave;
    const cutoff=1-Math.exp(-2*Math.PI*(1250+1400*this.load)/sr);
    const rumble=1-Math.exp(-2*Math.PI*310/sr);
    const intake=1-Math.exp(-2*Math.PI*1450/sr);
    const treble=1-Math.exp(-2*Math.PI*6800/sr);
    const decay=Math.exp(-dt*32),relief=Math.exp(-dt*8);
    const boost=1-Math.exp(-dt*(this.gas>this.spool?5:2.8));
    const smooth=1-Math.exp(-dt*72);
    const plume=Math.exp(-dt*2350);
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
      const lower=.23*w[(p*2)&4095]+.31*bank+.16*w[(p*4)&4095]+.15*w[(p*5+220)&4095];
      const open=.28+.65*this.load+.53*this.blip;
      const pulse=lower+.61*firing+.33*w[(p*12+288)&4095]+.18*w[(p*18+904)&4095];
      const cylinder=Math.floor(this.phase*6);
      if(cylinder!==this.cylinder){
        this.cylinder=cylinder;
        this.ignition=1+n*(.22+.3*this.overrun);
        this.burst=(1-.14*(cylinder%2))*this.ignition;
      }
      this.burst*=plume;
      this.grain+=rumble*(n-this.grain);
      this.rasp+=intake*(n-this.rasp);
      this.flow+=treble*(n-this.flow);
      const pressure=this.burst*(.84+1.35*this.rasp+.85*n);
      const tail=pressure+.33*this.tails[(this.head-this.primary)&2047]-.24*this.tails[(this.head-this.returnPath)&2047];
      this.tails[this.head]=tail;this.head=(this.head+1)&2047;
      const turbulence=(this.rasp-this.grain)*(.64+.29*firing);
      const burn=pulse*(this.ignition+this.grain*1.48)+turbulence;
      this.low+=rumble*(burn-this.low);
      this.mid+=cutoff*(burn-this.mid);
      const body=this.collector(tail+n*.91);
      const induction=this.box(n*(1+.6*bank)+.35*tail);
      const bark=this.header(tail+.37*n);
      const edge=this.turbine(pressure+.15*n);
      const gas=.29*this.low+.57*this.mid+.91*body+.82*induction+.58*bark+.29*edge;
      const exhaust=gas*(open*(1-.94*this.cut)+.16*this.overrun);
      const pop=this.pop*(1.7*this.grain+.86*this.rasp+.53*w[(p*2)&4095]);
      this.turboPhase=(this.turboPhase+(780+1750*this.spool)*dt)%1;
      const whistle=w[(this.turboPhase*4096)&4095]*.024*this.spool;
      const hiss=(this.flow-this.rasp)*(.097*this.spool+.32*this.lift);
      const road=this.wind*(.82*this.grain+.23*this.rasp)+this.slip*(.54*this.rasp+.57*this.grain);
      const signal=exhaust+pop+whistle+hiss+road;
      out[i]=.4*signal/(1+.91*Math.abs(signal));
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
