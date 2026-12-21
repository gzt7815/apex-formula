import {painters,randomSource,skyBackdrop} from '../track/atlas-paint.js';
import {ridges} from './survey-store.js';

function send(name,canvas,seed=null){
  const image=canvas.transferToImageBitmap();
  self.postMessage({name,image,seed},[image]);
}
function done(){
  self.postMessage({done:true});
  self.close();
}

self.onmessage=({data:{track}})=>{
  if(!track){
    // The road RNG continues into the surrounding trees and stands.
    const rng=randomSource(9231);
    for(const name of ['asphalt','grass'])send(name,painters[name](null,rng),rng.state());
    done();
    return;
  }
  // Only the silhouette needs the survey. Delivery order is guaranteed
  // on this worker's single message port, even for an already cached venue.
  for(const name of ['crowd','leaves'])send(name,painters[name](track));
  const completeSky=skyBackdrop(track);
  self.onmessage=({data:{arcs}})=>{
    ridges[track.source]=arcs;
    send('sky',completeSky());
    done();
  };
};
