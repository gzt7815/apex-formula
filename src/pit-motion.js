import {changeSeconds} from './pit-service.js';
import {unit} from './spec.js';

function smooth(x,a,b){
  const t=unit((x-a)/(b-a));
  return t*t*(3-2*t);
}

// Everything in the box runs on the pit pilot's clock. Never run another
// stopwatch from a render frame, particularly when paused or waiting to merge.
export function pitMotion(stop) {
  if(!stop || Math.abs(stop.x-stop.box)>46)return null;
  const x=stop.x-stop.box,t=unit(stop.wait/changeSeconds);
  const inPlace=smooth(x,-13,-2)*(1-smooth(x,2,13));
  const rise=smooth(t,.018,.14)*(1-smooth(t,.79,.91));
  const remove=smooth(t,.16,.31);
  const install=smooth(t,.49,.62);
  const air=smooth(t,.09,.22)*(1-smooth(t,.64,.77));
  return {
    x,t,inPlace,rise,lift:.087*rise,
    vacant:remove===1&&!stop.fitted,
    slide:.635*(remove===1?0:remove),
    oldAway:smooth(t,.305,.462),newAligned:smooth(t,.33,.50),
    oldVisible:remove===1,newVisible:!stop.fitted,
    newSide:.635*(1-install),air,
    clear:smooth(t,.82,.986),gone:smooth(x,1,10),
    ready:smooth(x,-46,-25)*(1-smooth(x,18,46)),
    rearJack:smooth(t,0,.08),frontJack:smooth(x,-5,-.8)
  };
}
