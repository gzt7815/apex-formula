import {changeSeconds} from './pit-service.js';
import {unit} from '../physics/spec.js';

function smooth(x,a,b){
  const t=unit((x-a)/(b-a));
  return t*t*(3-2*t);
}

// FL, FR, RL, RR. A few hundredths between crews, one common time at
// which the physical car can be given its new compound. While a tyre is
// partly on the spindle it stays attached to the car's detailed wheel mesh.
const offsets=[.008,.021,0,.029];
function corner(t,delta,fitted){
  const remove=smooth(t,.147+delta,.292+delta);
  const oldVisible=remove===1;
  const oldAway=smooth(t,.292+delta,.484+delta);
  const newAligned=smooth(t,.352+delta,.483+delta);
  const install=smooth(t,.483+delta,.62);
  const lock=smooth(t,.642+delta,.728+delta);
  const air=smooth(t,.092+delta,.203+delta)*(1-smooth(t,.525+delta,.642+delta));
  return {
    oldVisible,newVisible:!fitted,vacant:oldVisible&&!fitted,
    slide:oldVisible?0:.635*remove,remove,oldAway,newAligned,newSide:.635*(1-install),
    // Roll the removed tyre behind the hub while the incoming one is
    // still forward of it. The two paths cannot pass through each other.
    oldX:-1.04*oldAway,newX:1.03*(1-newAligned),
    oldZ:.635*remove+.126*oldAway,newZ:.635*(1-install)+.09*(1-newAligned),
    air,lock,release:smooth(t,.728+delta,.861+delta),
    spinning:t>.038+delta&&t<.102+delta||t>.64+delta&&lock<1
  };
}

// Everything in the box runs on the pit pilot's clock. Never run another
// stopwatch from a render frame, particularly when paused or waiting to merge.
export function pitMotion(stop) {
  if(!stop || Math.abs(stop.x-stop.box)>46)return null;
  const x=stop.x-stop.box,t=unit(stop.wait/changeSeconds);
  const inPlace=smooth(x,-8,-.3)*(1-smooth(x,1.3,8));
  const rise=smooth(t,.022,.136)*(1-smooth(t,.781,.872));
  const wheels=offsets.map(d=>corner(t,d,stop.fitted));
  return {
    x,t,inPlace,rise,lift:.087*rise,wheels,
    vacant:wheels.every(w=>w.vacant),
    oldVisible:wheels.every(w=>w.oldVisible),newVisible:!stop.fitted,
    clear:smooth(t,.832,.986),gone:smooth(x,1,10),
    ready:smooth(x,-46,-25)*(1-smooth(x,18,46)),
    rearJack:smooth(x,-4.7,-.52),frontJack:smooth(x,-9,-1.7),
    shot:smooth(x,-17,-2)*(1-smooth(x,1,14)),
    green:stop.departed
  };
}
