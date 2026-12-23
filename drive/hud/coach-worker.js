import {venue} from '../../src/circuits/venues.js';
import {coachLaps} from '../../src/academy/coach-ghost.js';
import {prepareLine} from '../../src/driving/racing-line.js';

// No DOM, timing credentials, IndexedDB, graphics or input devices.
self.onmessage=({data:{id,vehicle,pitLane,qualifying,line}})=>{
  try{
    const track=venue(id);
    track.pitLane=pitLane;
    // The main session has already received the fitted course. If the
    // profile is missing or invalid, racingLine fits the circuit as usual.
    prepareLine(track,line);
    for(const {number,lap} of coachLaps(track,vehicle,null,{qualifying})){
      self.postMessage({number,lap},[lap.points.buffer,lap.controls.buffer]);
    }
  }finally{self.postMessage({done:true});}
};
