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

// Four strokes per combustion cycle. Cylinder-to-cylinder
// differences in the runners affect arrival at the collector, not crank speed.
const runner=[.000016,.000113,.000046,.000081,.000025,.000097,.000058,.000084,.000018,.000069];
const charge=[1.12,.91,.94,.82,1,.98,1.05,.93,1.07,.96];
const clamp=x=>Math.min(1,Math.max(0,x));

export class TurboSix {
  constructor(rate){
    this.rate=rate;this.cylinders=6;this.twin=false;
    this.runnerScale=1;this.shiftRPM=12200;this.shiftTime=.025;
    const lp=hz=>1-Math.exp(-2*Math.PI*hz/rate);
    const decay=seconds=>Math.exp(-1/(seconds*rate));
    this.k={
      attack:decay(.000054),hot:decay(.00038),tail:decay(.0011),bank:decay(.00068),jet:decay(.00052),
      throttle:1-decay(.008),clutch:1-decay(.024),rev:1-decay(.012),spool:1-decay(.17),
      shift:decay(.012),pop:decay(.019),blip:decay(.047),lift:decay(.116),
      drift:lp(38),bass:lp(310),mid:lp(1620),treble:lp(4800),dc:lp(43),out:lp(5900),
      noise:Math.sqrt(rate/48000)
    };
    this.reflection=Math.round(rate*.00146);
    this.outlet=Math.round(rate*.00386);
    this.tube=new Float32Array(this.outlet+1);
    this.reset();
  }
  reset(){
    this.random=314159;this.rpm=this.aim=this.pitch=3500;this.gear=0;
    this.elapsed=this.sweep=this.increment=0;
    this.gas=this.power=this.load=this.spool=this.wind=this.slip=0;
    this.pop=this.cut=this.blip=this.lift=this.overrun=this.stutter=0;
    this.hold=0;this.clock=0;this.cylinder=0;this.delay=0;
    this.attack=this.hot=this.tail=this.bank=this.puff=this.mount=0;
    this.drift=this.grain=this.rasp=this.flow=this.dc=this.filtered=0;
    this.tube.fill(0);this.head=0;
    this.airbox=pipe(this.rate,252,1.24);
    this.block=pipe(this.rate,184,1.14);
    this.valves=pipe(this.rate,855,1.95);
    this.collector=pipe(this.rate,518,1.14);
    this.header=pipe(this.rate,1070,1.45);
    this.turbine=pipe(this.rate,3020,1.15);
    this.firingEdge=pipe(this.rate,3140,1.28);
  }
  drive({rpm,throttle,gear,speed=0,grit=0,brake=0,enginePower,tc=false,
    cylinders=6,induction='turbo',shiftRPM=12200,shiftTime=.025}){
    const twin=induction==='twin';
    if(this.cylinders!==cylinders||this.twin!==twin){
      this.cylinders=cylinders;this.twin=twin;this.cylinder=0;
      this.runnerScale=cylinders===10?.414:cylinders===8?.569:twin?1.16:1;
      this.header=pipe(this.rate,cylinders===10?1550:cylinders===8?1310:twin?865:1070,1.45);
      this.collector=pipe(this.rate,cylinders===10?798:cylinders===8?666:twin?409:518,1.14);
      this.firingEdge=pipe(this.rate,cylinders===10?3840:cylinders===8?3590:3140,1.28);
    }
    this.shiftRPM=shiftRPM;this.shiftTime=shiftTime;
    if(this.gear && gear!==this.gear){
      if(gear>this.gear){
        // The twin-turbo manual already reports reduced crank power.
        // A second ignition cut here would silence the engine for most
        // of the mechanical shift. Let the load envelope carry the dip.
        this.cut=twin?0:1;this.hold=twin?0:Math.round(this.rate*this.shiftTime);
        this.blip=0;this.pop=twin?0:.25+.65*this.load;
      }else{
        this.blip=twin?.56:1;this.hold=this.cut=0;this.pop=twin?0:.28;
      }
    }
    this.aim=Math.min(shiftRPM*1.11,Math.max(2600,rpm));
    // Audio continues while a slow renderer holds the main thread. On
    // sparse updates sweep toward the new measured RPM over the expected
    // gap. No extrapolation, no delayed throttle cut, no glide across gears.
    const sparse=this.elapsed>this.rate*.03&&gear===this.gear;
    this.sweep=sparse?Math.round(Math.min(.25*this.rate,this.elapsed*.84)):0;
    this.increment=this.sweep?(this.aim-this.pitch)/this.sweep:0;
    if(!this.sweep)this.pitch=this.aim;
    this.elapsed=0;
    if(this.gas>throttle)this.lift=clamp(this.lift+(this.gas-throttle)*this.spool);
    this.gear=gear;this.gas=throttle;
    // Power at the crank already includes traction control, cut, damage and
    // fuel supply. Don't give motor deployment any exhaust energy.
    const full=Math.min(550000,46*this.aim);
    this.power=enginePower==null?throttle:Math.sqrt(throttle*clamp(enginePower/full));
    this.wind=clamp(speed/94);this.slip=grit;
    this.stutter=tc?clamp(throttle-this.power):0;
    this.overrun=(1-throttle)*clamp(speed/30)*(.48+.52*brake);
  }

  // Inject the new pulse at its fractional sample time. The fast compression
  // wave is followed by a longer rarefaction with nearly zero net pressure.
  fire(age,n){
    const i=this.cylinder;
    const skip=this.stutter>0 && n<-.99+this.stutter;
    const misfire=this.overrun>.2 && n<-.12;
    const open=this.load*(1-this.cut)*(skip?.18:1);
    const residual=.26+.075*this.overrun-(misfire?.17:0);
    const energy=(residual+open*.89+.54*this.blip)*(1-.80*this.cut);
    const burn=energy*charge[i]*(1+n*(.073+.14*this.overrun));
    this.attack+=burn*Math.exp(-age/.000054);
    this.hot+=burn*Math.exp(-age/.00038);
    this.tail+=burn*Math.exp(-age/.0011);
    // Opposite banks breathe in turn. Their difference excites a lower note
    // even when both exhaust trains merge into one turbo outlet.
    this.bank+=(i%2?-1:1)*burn*Math.exp(-age/.00068);
    // A small first-order response through the engine mounts adds body
    // below the collector note. Excite it from the actual combustion events.
    this.mount+=(i%(this.cylinders/2)===0?1:-2/(this.cylinders-2))*burn*Math.exp(-age/.0011);
    this.puff=burn;
    if(this.lift>.12 && n>.85)this.pop=Math.max(this.pop,this.lift*.48);
    this.cylinder=(i+1)%this.cylinders;
    this.delay=(runner[this.cylinder]+.000007*n)*this.runnerScale;
  }
  render(out){
    const dt=1/this.rate,k=this.k,tube=this.tube;
    const firing=this.cylinders/120,na=this.cylinders>6;
    const response=this.twin?k.clutch:k.throttle,rev=this.twin?k.clutch:k.rev;
    const speed=1/this.shiftRPM,ambient=na?.56:this.twin?.95:1;
    this.elapsed+=out.length;
    for(let i=0;i<out.length;i++){
      this.random=(Math.imul(this.random,1664525)+1013904223)>>>0;
      const n=this.random/2147483648-1,air=n*k.noise;
      this.load+=response*(this.power-this.load);
      if(this.sweep>0)this.pitch=--this.sweep?this.pitch+this.increment:this.aim;
      this.rpm+=rev*(this.pitch+380*this.blip-this.rpm);
      this.spool+=k.spool*(this.rpm*speed*this.load-this.spool);
      this.drift+=k.drift*(air-this.drift);
      const hz=this.rpm*firing*(1+.018*this.drift);
      this.clock+=hz*dt;
      if(this.clock>=this.delay*hz){
        this.fire(this.clock/hz-this.delay,n);
        this.clock-=1;
      }
      this.grain+=k.bass*(air-this.grain);
      this.rasp+=k.mid*(air-this.rasp);
      this.flow+=k.treble*(air-this.flow);
      const turbulent=this.rasp-this.grain,edge=this.flow-this.rasp;
      const pulse=1.45*this.hot-this.attack-.45*this.tail;
      const blast=pulse+this.puff*ambient*(.2*turbulent+.144*edge);
      const j=this.head;
      const reflected=tube[(j+tube.length-this.reflection)%tube.length];
      const tail=blast+.22*reflected-.16*tube[(j+1)%tube.length];
      tube[j]=tail;this.head=(j+1)%tube.length;
      // Pressure and burst noise excite the same pipes. There is no
      // continuously pitched turbo voice behind the firing order.
      const growl=this.airbox(this.bank+.32*this.hot*turbulent);
      const valves=this.valves(this.bank);
      const body=this.collector(tail);
      const bark=this.header(tail+.14*this.puff*turbulent);
      const rasp=this.turbine(blast+.052*this.puff*edge);
      // The longer gaps between pulses at launch leave more room for the
      // individual banks. Open up the high bands as the exhaust flow rises.
      const low=clamp((.885-this.rpm*speed)*2.30);
      // Bring back the leading edge of each firing event without
      // amplifying the air-flow noise in the exhaust or wind channels.
      const edgeTone=this.firingEdge(pulse);
      const exhaust=(.73+.28*low)*edgeTone+.73*tail+(.37+.47*low)*body+.56*bark+.36*rasp+
        (.37+.16*low)*growl+.17*valves+.27*this.block(this.mount);
      const dump=na?0:this.lift*(.081*edge+.11*turbulent)+this.spool*(this.twin?.019:.01)*edge;
      const shift=this.pop*(1.12*this.grain+.70*turbulent+.22*edge);
      const road=this.wind*(.16*this.grain+.023*this.rasp)+this.slip*(.21*this.rasp+.39*this.grain);
      const signal=exhaust*(na?.92:1)+(na?.14*edgeTone:0)+dump+shift+road;
      const shaped=signal/(1+.78*Math.abs(signal));
      this.dc+=k.dc*(shaped-this.dc);
      this.filtered+=k.out*(shaped-this.dc-this.filtered);
      out[i]=Math.max(-.6,Math.min(.6,.53*this.filtered));
      this.attack*=k.attack;this.hot*=k.hot;this.tail*=k.tail;
      this.bank*=k.bank;this.puff*=k.jet;this.mount*=k.tail;
      if(this.hold>0)this.hold--;else this.cut=this.cut>1e-6?this.cut*k.shift:0;
      this.pop=this.pop>1e-6?this.pop*k.pop:0;
      this.blip=this.blip>1e-6?this.blip*k.blip:0;
      this.lift=this.lift>1e-6?this.lift*k.lift:0;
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
