import {angle} from './circuit.js';
import {unit} from './spec.js';

// An independent display track. One position for each 2 m telemetry sample.
// Time and station are both monotone, so playback and same-place comparison
// can each seek in either direction without a frame counter or a second car.
export function recordGhost(data){
  if(!data?.finished||!data.valid||data.invalid||data.tracedAssists||data.resets.length)return null;
  const {length,samples,elapsed}=data;
  const count=samples.length;
  if(count<2||samples[0].d>1||length-samples.at(-1).d>2.01)return null;
  const points=new Int32Array(4*(count+1));
  let i=0;
  for(const {t,d,offset,yaw} of samples){
    const ms=Math.round(t*1000),cm=Math.round(d*100);
    if(i&&(cm<=points[i-3]||ms<=points[i-4]))continue;
    if(d>=length||t>=elapsed)break;
    points[i]=i?ms:0;
    points[i+1]=i?cm:0;
    points[i+2]=Math.round(offset*100);
    points[i+3]=Math.round(angle(yaw)*1000);
    i+=4;
  }
  if(!i)return null;
  const end=samples.at(-1);
  points.set([Math.round(elapsed*1000),Math.round(length*100),Math.round(end.offset*100),Math.round(angle(end.yaw)*1000)],i);
  const lap={points:points.slice(0,i+4),ms:points[i]};
  return usable(lap,length)?lap:null;
}

function usable(lap,length){
  const p=lap?.points;
  if(!(p instanceof Int32Array)||p.length<8||p.length%4||p.length>4*(length+2)||
    p[0]!==0||p[1]!==0||p.at(-4)!==lap.ms||p.at(-3)!==Math.round(length*100))return false;
  for(let i=0;i<p.length;i+=4){
    if(Math.abs(p[i+2])>3000||Math.abs(p[i+3])>3142)return false;
    if(i&&(p[i]<=p[i-4]||p[i+1]<=p[i-3]||p[i+1]-p[i-3]>320))return false;
  }
  return true;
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
    const {id}=game.vehicle;
    this.track=game.track;
    this.key=[this.track.layoutId??'line1',game.ranked?'qualifying':'practice',this.track.id,id,game.mode].join('/');
    this.store=store;
    this.ready=Promise.resolve().then(()=>store?.read(this.key)).then(lap=>{
      if(usable(lap,this.track.length)&&(!this.best||lap.ms<this.best.ms))this.best=lap;
    }).catch(()=>{this.temporary=true;});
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
    this.delta=null;
    if(!enabled||!this.best||!game.started||game.assisted||game.guided||game.invalid)return;
    const {points:p,ms}=this.best;
    const t=(game.elapsed-game.lapStart)*1000;
    const d=100*(game.distance-(game.lap-1)*this.track.length);
    if(d<0||t<0)return;
    const j=seek(p,1,d),r=unit((d-p[j+1])/(p[j+5]-p[j+1]));
    this.delta=(t-p[j]-r*(p[j+4]-p[j]))/1000;
    // At the finish the reference stops. Never wrap it in front of a
    // slower driver until they cross the line themselves.
    if(t>=ms)return;
    const i=seek(p,0,t),u=unit((t-p[i])/(p[i+4]-p[i]));
    const lerp=k=>(p[i+k]+(p[i+k+4]-p[i+k])*u)/100;
    const q=this.track.at(lerp(1),lerp(2));
    q.roadHeading=q.heading;
    q.heading+=p[i+3]/1000+u*angle((p[i+7]-p[i+3])/1000);
    const gap=Math.hypot(q.x-game.state.x,q.y-game.state.y,q.z-game.pose.z);
    q.fade=unit((gap-3.6)/5.4)*unit((320-gap)/65);
    this.car=q;
  }
}
