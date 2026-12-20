import {DrivingSession,offTrack} from './session.js';
import {coachGhost} from './ghost.js';
import {DT} from './spec.js';

// One independent 240 Hz stint. Keep the start and flying samples separate,
// including the tyre temperatures, fuel and battery left after lap one.
export function* coachLaps(track,vehicle,report){
  const car=new DrivingSession('beginner',track,vehicle);
  car.setLesson('demo');
  for(let n=1;n<=2;n++){
    for(let tick=0;tick<240/DT&&car.lap===n;tick++){
      car.step({throttle:1});
      if(car.hits||offTrack(car.state)){
        report?.({n,hits:car.hits,d:Math.round(car.pose.d),v:Math.round(car.state.speed*3.6),offset:+car.pose.offset.toFixed(2)});
        return;
      }
    }
    const data=car.lastData;
    if(data?.lapNumber!==n||data.splits.length!==3)return;
    const lap=coachGhost(data);
    if(!lap)return;
    yield {number:n,lap};
  }
}
