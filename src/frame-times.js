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

// Require both cameras and the long tail of the frame times to fit, not
// just the fastest average. A low refresh cap isn't evidence of GPU headroom.
export function recommendQuality(results){
  const choices=['fine','native','fast'];
  for(const target of [60,45,30]){
    for(const quality of choices){
      const fits=[0,2].every(camera=>results.some(r=>r.quality===quality&&r.camera===camera&&
        r.ms>=5000&&r.fps>=target*.95&&r.p95<=1200/target&&r.stalls<=r.n*.015));
      if(fits)return {quality,target};
    }
  }
  return null;
}
