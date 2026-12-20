import {adaptiveSteps,initialStep} from './graphics.js';

// Pipeline rendering without forcing a full CPU/GPU round trip between
// images. Leave room for just one earlier image on smooth, two on other
// presets. Count only refreshes where at least one fence actually signaled.
export class FrameQueue {
  #pending=[];
  completed=false;
  constructor(gl,limit=3){this.gl=gl;this.limit=limit;}

  ready(pipeline=false){
    const gl=this.gl;
    this.completed=false;
    while(this.#pending.length){
      const status=gl.clientWaitSync(this.#pending[0],0,0);
      if(status===gl.TIMEOUT_EXPIRED)break;
      if(status===gl.ALREADY_SIGNALED||status===gl.CONDITION_SATISFIED)this.completed=true;
      gl.deleteSync(this.#pending.shift());
    }
    return this.#pending.length<(pipeline?this.limit:1);
  }

  // Observe work in flight for the explicit display benchmark, without
  // consuming a fence or crediting a completed frame.
  busy(){
    const last=this.#pending.at(-1),gl=this.gl;
    return !!last&&gl.clientWaitSync(last,0,0)===gl.TIMEOUT_EXPIRED;
  }

  submit(){
    const gl=this.gl;
    const fence=gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE,0);
    if(fence)this.#pending.push(fence);
    gl.flush();
  }

  clear(){
    for(const fence of this.#pending)this.gl.deleteSync(fence);
    this.#pending.length=0;
    this.completed=false;
  }
}

// The browser may deliver animation ticks even while a previous image is
// still on the GPU. Only call complete for a frame which cleared its fence.
export class FrameTimes {
  constructor(){
    this.first=this.last=null;
    this.times=[];
  }
  complete(now){
    if(!Number.isFinite(now)||this.last!=null&&now<=this.last)return;
    if(this.first===null)this.first=now;
    else this.times.push(now-this.last);
    this.last=now;
  }
  result(){
    const sorted=this.times.slice().sort((a,b)=>a-b);
    const n=sorted.length,ms=this.last-this.first;
    return {n,ms,fps:ms>0?1000*n/ms:0,p95:sorted[Math.ceil(n*.95)-1]??0,
      stalls:sorted.filter(t=>t>50).length};
  }
}

// Use completed images, never input ticks or queued renders. Give the
// camera and the new drawing buffer time to settle after a transition.
export class AdaptiveResolution {
  step=initialStep;
  fps=0;
  #last=null;
  #start=0;
  #count=0;
  #late=0;
  #healthy=0;
  #stable=0;
  #nextRaise=0;
  #raisedAt=-Infinity;

  suspend(){
    this.#last=null;
    this.#stable=0;
  }

  complete(now,adaptive=true,ceiling=adaptiveSteps.length-1){
    if(!Number.isFinite(now)||this.#last!==null&&now<=this.#last)return false;
    if(this.#last===null||now-this.#last>1000){
      this.#last=now;
      this.#start=now+700;
      this.#count=this.#late=this.#stable=this.#healthy=0;
      this.fps=0;
      return false;
    }
    const previous=this.#last,dt=now-previous;
    this.#last=now;
    if(previous<this.#start){if(now>=this.#start)this.#start=now;return false;}
    this.#count++;
    // A steady 48 Hz stream has 20.8 ms intervals. Count sustained
    // sub-target cadence even without a whole 60 Hz refresh being missed.
    if(dt>1000/53){this.#late++;this.#healthy=0;}
    else this.#healthy+=dt;
    const ms=now-this.#start;
    if(ms<1250)return false;
    this.fps=1000*this.#count/ms;
    // A single hitch (e.g. compiling a shader) should not blur the track.
    const slow=this.#healthy<350&&this.#late>=3&&(this.fps<53||this.#late>this.#count*.10);
    this.#stable=this.fps>=58.5&&this.#late<=1?this.#stable+ms:0;
    this.#start=now;
    this.#count=this.#late=0;
    if(!adaptive)return false;
    if(slow&&this.step>0){
      this.step=Math.max(0,this.step-(this.fps<37?2:1));
      // If the last increase immediately overloaded the GPU, avoid hunting.
      this.#nextRaise=now+(now-this.#raisedAt<5500?30000:9000);
    }else if(this.#stable>=6000&&now>=this.#nextRaise&&this.step<ceiling){
      this.step++;
      this.#raisedAt=now;
    }else return false;
    this.#stable=0;
    // Give a reduction time to take effect. Otherwise a partially slow
    // window may force a second reduction after cadence already recovered.
    this.#start=now+(slow?1050:500);
    return true;
  }
}

// Windows occlusion and background throttling can pace RAF at one tick per
// second. Too few samples give no evidence about a sustainable graphics mode.
export const insufficient=r=>r.ms<5000||r.n<20;

// A covered Chromium window can still claim focus. Reject a heartbeat
// close to 1 Hz, but let a slow renderer producing uneven frames be timed.
export class RefreshWatch {
  #last=null;
  #limited=0;
  #recovered=0;
  suspended=false;
  sample(now,focused,renderBound=false){
    const gap=this.#last===null?0:now-this.#last;
    this.#last=now;
    if(this.suspended){
      this.#recovered=gap>0&&gap<250?this.#recovered+1:0;
      if(this.#recovered>=5){
        this.suspended=false;
        this.#limited=this.#recovered=0;
        return 'restart';
      }
      return 'hold';
    }
    // When the foreground renderer itself is still drawing, an interval
    // near 1 s is not evidence of background tab throttling.
    this.#limited=!(focused&&renderBound)&&Math.abs(gap-1000)<=(focused?45:150)?this.#limited+1:0;
    if(this.#limited<3)return 'run';
    this.suspended=true;
    return 'hold';
  }
}

// Compare the slower of both cameras. Within a target band, avoid trading
// more than 12% of usable throughput for extra pixels. Cap this at 60 Hz.
export function recommendQuality(results){
  const pairs=['fine','native','auto','fast'].map(quality=>({quality,
    views:[0,2].map(camera=>results.find(r=>r.quality===quality&&r.camera===camera))}));
  for(const target of [60,45,30]){
    const fitting=pairs.filter(p=>p.views.every(r=>r&&!insufficient(r)&&
      r.fps>=target*.95&&r.p95<=1200/target&&r.stalls<=r.n*.015));
    if(!fitting.length)continue;
    const rate=p=>Math.min(60,...p.views.map(r=>r.fps));
    const floor=.88*Math.max(...fitting.map(rate));
    return {quality:fitting.find(p=>rate(p)>=floor).quality,target};
  }
  return null;
}
