import {angle} from '../circuits/circuit.js';
import {unit} from '../physics/spec.js';

// An independent display track. One position for each 2 m telemetry sample.
// Time and station are both monotone, so playback and same-place comparison
// can each seek in either direction without a frame counter or a second car.
export function recordGhost(data){
  if(!data?.finished||!data.valid||data.invalid||data.tracedAssists||data.resets.length)return null;
  return encode(data);
}

// The canonical demonstration is ineligible for the timing service and
// personal records. Its own producer checks all four contact patches.
export function coachGhost(data){
  if(!data?.finished||!data.tracedAssists||!data.sources?.coach||data.resets.length)return null;
  const lap=encode(data);
  return lap&&{...lap,coach:true};
}

function encode({length,samples,elapsed}){
  const count=samples.length;
  if(count<2||samples[0].d>1||length-samples.at(-1).d>2.01)return null;
  const points=new Int32Array(4*(count+1));
  // 6 additional bytes per location. Keep old 4-word traces readable.
  const controls=new Uint16Array(3*(count+1));
  const brakes=[];
  let i=0,braking=false;
  for(const {t,d,offset,yaw,v,a,b,g,gear} of samples){
    const ms=Math.round(t*1000),cm=Math.round(d*100);
    if(i&&(cm<=points[i-3]||ms<=points[i-4]))continue;
    if(d>=length||t>=elapsed)break;
    points[i]=i?ms:0;
    points[i+1]=i?cm:0;
    points[i+2]=Math.round(offset*100);
    points[i+3]=Math.round(angle(yaw)*1000);
    const k=i/4*3;
    controls[k]=Math.round(v*10);
    controls[k+1]=Math.round(a*100)+32768;
    controls[k+2]=Math.round(unit(b)*63)|(Math.round(unit(g)*63)<<6)|(gear<<12);
    if(!braking&&b>=.13)brakes.push(cm/100);
    braking=b>=(braking?.06:.13);
    i+=4;
  }
  if(!i)return null;
  const end=samples.at(-1);
  points.set([Math.round(elapsed*1000),Math.round(length*100),Math.round(end.offset*100),Math.round(angle(end.yaw)*1000)],i);
  const k=i/4*3;
  controls.copyWithin(k,k-3,k);
  const lap={points:points.slice(0,i+4),ms:points[i],controls:controls.slice(0,k+3),brakes};
  return usable(lap,length)?lap:null;
}

function usable(lap,length){
  const p=lap?.points;
  if(!(p instanceof Int32Array)||p.length<8||p.length%4||p.length>4*(length+2)||
    p[0]!==0||p[1]!==0||p.at(-4)!==lap.ms||p.at(-3)!==Math.round(length*100))return false;
  if(lap.controls!=null&&(!(lap.controls instanceof Uint16Array)||lap.controls.length!==p.length*3/4))return false;
  if(lap.brakes!=null&&(!Array.isArray(lap.brakes)||!lap.brakes.every(Number.isFinite)))return false;
  for(let i=0;i<p.length;i+=4){
    if(Math.abs(p[i+2])>3000||Math.abs(p[i+3])>3142)return false;
    if(i&&(p[i]<=p[i-4]||p[i+1]<=p[i-3]||p[i+1]-p[i-3]>320))return false;
  }
  return true;
}

function pedal(controls,k,u){
  return ((1-u)*(controls[k+2]&63)+u*(controls[k+5]&63))/63;
}
function seek(p,key,target){
  let lo=0,hi=p.length/4-1;
  while(hi>lo+1){
    const mid=(lo+hi)>>1;
    if(p[mid*4+key]<=target)lo=mid;
    else hi=mid;
  }
  return lo*4;
}

export class PersonalGhost {
  constructor(game,store){
    const {id,model}=game.vehicle;
    // Before model selection, GZone 27 was the SF-25. The 2026 entry
    // must never replay the old body or mistake an old PB for its own.
    const code=model==='apex'?'apex-26':model==='sf25'?'apex':id;
    this.source='personal';
    this.coaches=[];
    this.track=game.track;
    this.key=[this.track.layoutId??'line1',game.ranked?'qualifying':'practice',this.track.id,code,game.mode].join('/');
    if(game.wet)this.key+='/'+game.weather;
    this.store=store;
    this.ready=Promise.resolve().then(()=>store?.read(this.key)).then(lap=>{
      if(!lap?.coach&&usable(lap,this.track.length)&&(!this.best||lap.ms<this.best.ms))this.best=lap;
    }).catch(()=>{this.temporary=true;});
  }
  select(source){
    this.source=source==='coach'?'coach':'personal';
  }
  receive(number,lap){
    if((number===1||number===2)&&lap?.coach&&usable(lap,this.track.length)){
      this.coaches[number]=lap;
      return true;
    }
    return false;
  }
  update(game,enabled){
    this.enabled=enabled;
    const lap=game.lastData;
    if(lap!==this.seen){
      this.seen=lap;
      if(enabled&&lap&&(!this.best||lap.elapsed*1000<this.best.ms)){
        const next=recordGhost(lap);
        if(next&&(!this.best||next.ms<this.best.ms)){
          this.best=next;
          this.saved=Promise.resolve().then(()=>this.store?.write(this.key,next))
            .catch(()=>{this.temporary=true;});
        }
      }
    }
    this.car=null;
    this.delta=this.comparison=null;
    this.reference=this.source==='coach'?this.coaches[game.rolling||game.lap>1?2:1]:this.best;
    if(!enabled||!this.reference||!game.started||game.runIn||game.assisted||game.guided||game.invalid)return;
    const {points:p,ms,controls,brakes}=this.reference;
    const t=(game.elapsed-game.lapStart)*1000;
    const d=100*(game.distance-(game.lap-1)*this.track.length);
    if(d<0||t<0)return;
    const j=seek(p,1,d),r=unit((d-p[j+1])/(p[j+5]-p[j+1]));
    this.delta=(t-p[j]-r*(p[j+4]-p[j]))/1000;
    if(controls){
      const k=j/4*3;
      const speed=(controls[k]+r*(controls[k+3]-controls[k]))/10;
      const pressure=pedal(controls,k,r);
      const gear=controls[k+(r<.5?2:5)]>>12;
      const next=brakes?.find(x=>x>=d/100);
      this.comparison={speed,change:game.state.speed*3.6-speed,pressure,gear,brakeIn:next==null?null:next-d/100};
    }
    // At the finish the reference stops. Never wrap it in front of a
    // slower driver until they cross the line themselves.
    if(t>=ms)return;
    const i=seek(p,0,t),u=unit((t-p[i])/(p[i+4]-p[i]));
    const lerp=k=>(p[i+k]+(p[i+k+4]-p[i+k])*u)/100;
    const q=this.track.at(lerp(1),lerp(2));
    q.roadHeading=q.heading;
    q.coach=!!this.reference.coach;
    if(controls){
      const k=i/4*3;
      q.steer=(controls[k+1]+u*(controls[k+4]-controls[k+1])-32768)*Math.PI/18000;
      q.brake=pedal(controls,k,u);
    }
    q.heading+=p[i+3]/1000+u*angle((p[i+7]-p[i+3])/1000);
    const gap=Math.hypot(q.x-game.state.x,q.y-game.state.y,q.z-game.pose.z);
    q.fade=unit((gap-3.6)/5.4)*unit((320-gap)/65);
    this.car=q;
  }
}
