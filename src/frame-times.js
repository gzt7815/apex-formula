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

// Windows occlusion and background throttling can pace RAF at one tick per
// second. Too few samples give no evidence about a sustainable graphics mode.
export const insufficient=r=>r.ms<5000||r.n<20;

// Compare the slower of both cameras. Within a target band, avoid trading
// more than 12% of usable throughput for extra pixels. Cap this at 60 Hz.
export function recommendQuality(results){
  const pairs=['fine','native','fast'].map(quality=>({quality,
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
