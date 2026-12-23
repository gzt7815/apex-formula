import {angle} from '../circuits/circuit.js';
import {specFor} from '../physics/formula-specs.js';
import {activeLane,gridSlot} from '../circuits/pit-lane.js';
import {compounds,PitStop,tyreWear} from './pit-service.js';

const nextCompound=tyre=>!compounds.includes(tyre)?tyre:tyre==='medium'?'hard':'medium';

// Pit entry, tyres and service are identical in practice, qualifying and races.
// A solo driver needs no traffic simulation or opponent timing buffers.
export function gridEntry(track,slot,vehicle,fuel,driver,index){
  const player=!driver;
  const [name,color,compound,number]=player?
    ['你',vehicle.accent,vehicle.compound??'medium',vehicle.number??'27']:driver;
  const {distance,offset}=gridSlot(track,slot),id=player?'player':'bot'+index;
  return {id,spec:specFor(vehicle),grid:slot,name,color,number,compound,player,distance,offset,initial:offset,start:distance,
    completed:0,best:null,last:null,lapStart:0,order:slot+1,finished:null,stops:0,
    pit:null,lastStop:null,requested:0,next:nextCompound(compound),
    speed:0,lateral:0,braking:false,wear:0,fuel,tread:0,rotation:0};
}

export class Paddock {
  constructor(track,line,opts,vehicle){
    this.track=track;
    this.line=line;
    this.length=track.length;
    this.layout=activeLane(track);
    this.opts=opts;
    this.player=gridEntry(track,opts.slot,vehicle,opts.fuel);
    this.entries=[this.player];
    this.cars=[];
    this.order=this.entries;
    this.elapsed=0;
    this.phase='running';
    this.alert=null;
  }
  tell(text,seconds=2.4){this.alert={text,until:this.elapsed+seconds};}
  nextStop(c) {
    const {entry}=this.layout;
    const crossing=(Math.floor((c.distance-entry)/this.length)+1)*this.length;
    return crossing<this.opts.laps*this.length?crossing:0;
  }
  request() {
    const p=this.player;
    if(p.pit||this.phase==='finished')return false;
    if(p.requested){p.requested=0;this.tell('已取消进站');return false;}
    p.requested=this.nextStop(p);
    if(!p.requested)this.tell('已过最后一次进站机会');
    return !!p.requested;
  }
  stopWindow(){
    const p=this.player,L=this.length;
    const first=Math.round(this.nextStop(p)/L);
    const lap=Math.round(p.requested/L);
    const last=Math.min(this.opts.laps-1,first+99);
    return {first,lap,last,earlier:lap>first&&first>0,later:lap>0&&lap<last};
  }
  shiftStop(delta){
    const p=this.player,{lap,earlier,later}=this.stopWindow();
    if(!p.requested||p.pit||this.phase==='finished'||!(delta<0?earlier:later))return;
    p.requested=(lap+Math.sign(delta))*this.length;
  }
  tyre(direction=1) {
    const p=this.player;
    if(!compounds.includes(p.compound))return;
    if(!p.pit&&this.phase!=='finished')
      p.next=compounds[(compounds.indexOf(p.next)+direction+compounds.length)%compounds.length];
  }
  // An entry is reserved for one specific passage. Reversing across it,
  // starting behind the timing line or a late call cannot credit a lap.
  enter(c,manual=false) {
    const delta=c.distance-c.requested-this.layout.entry;
    if(!c.requested||delta<0||c.pit)return false;
    if(!manual&&(delta>1.5||Math.abs(c.offset)>this.track.halfWidth(c.distance)+.35)||
        Math.abs(angle(c.heading-c.roadHeading))>.85){
      c.requested=0;
      if(c.player)this.tell('已错过入口，请下一圈重新预约');
      return false;
    }
    c.pit=new PitStop(this.track,c,c.requested,c.next,manual);
    c.requested=0;
    c.side=0;c.lateral=0;
    if(!c.player){
      c.focus=c.pressure=c.yieldTo=null;
      c.attack=0;c.drsTicket=false;c.intent='pit';
    }
    return true;
  }
  pitCeiling(){return Infinity;}
  service(c,dt) {
    const stop=c.pit;
    stop.advance(dt,this.pitCeiling(c));
    c.speed=stop.speed;c.offset=stop.pose.offset;c.distance=stop.distance;
    if(stop.changed) {
      c.stops++;
      c.compound=stop.compound;
      c.wear=0;c.tread=0;
      c.next=nextCompound(c.compound);
    }
    if(stop.done){
      c.lastStop=stop.elapsed;
      c.previous=c.distance;
      c.pit=null;c.lateral=0;
      if(c.player)this.tell('已出站 · 留意来车',1.7);
    }
  }

  syncPlayer(game){
    const p=this.player,s=game.state,road=game.pose;
    p.speed=s.speed;p.distance=game.distance;p.offset=road.offset;
    p.heading=s.heading;p.roadHeading=road.heading;p.steer=s.steerAngle;
    p.braking=s.brake>.04;
    p.x=s.x;p.y=s.y;p.z=road.z;p.d=road.d;p.k=road.k;
    p.wear=tyreWear(s);p.fuel=s.fuel;p.compound=s.compound;
  }
}
