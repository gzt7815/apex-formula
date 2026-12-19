import {painters,randomSource} from './atlas-paint.js';
import {ridges} from './survey-store.js';

// Preserve the road random stream across the hand-off so foliage, stands
// and run-off are identical even if only one of the two road maps is ready.
self.onmessage=({data:{track,arcs}})=>{
  ridges[track.source]=arcs;
  const rng=randomSource(9231);
  try{
    for(const name of ['asphalt','grass','sky','leaves','crowd']){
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
