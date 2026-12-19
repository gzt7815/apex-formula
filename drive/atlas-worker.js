import {painters,randomSource} from './atlas-paint.js';
import {ridges} from './survey-store.js';

// Preserve the road random stream across the hand-off so foliage, stands
// and run-off are identical even if only one of the two road maps is ready.
self.onmessage=({data:{track,arcs}})=>{
  if(track)ridges[track.source]=arcs;
  const layers=track?['sky','leaves','crowd']:['asphalt','grass'];
  const rng=randomSource(9231);
  try{
    for(const name of layers){
      const canvas=painters[name](track,rng);
      const image=canvas.transferToImageBitmap();
      const seed=name==='asphalt'||name==='grass'?rng.state():null;
      self.postMessage({name,image,seed},[image]);
    }
  }finally{
    self.postMessage({done:true});
    self.close();
  }
};
