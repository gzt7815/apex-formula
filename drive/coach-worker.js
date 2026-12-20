import {venue} from '../src/venues.js';
import {coachLaps} from '../src/coach-ghost.js';

// No DOM, timing credentials, IndexedDB, graphics or input devices.
self.onmessage=({data:{id,vehicle,pitLane,qualifying}})=>{
  try{
    const track=venue(id);
    track.pitLane=pitLane;
    for(const {number,lap} of coachLaps(track,vehicle,null,{qualifying})){
      self.postMessage({number,lap},[lap.points.buffer,lap.controls.buffer]);
    }
  }finally{self.postMessage({done:true});}
};
