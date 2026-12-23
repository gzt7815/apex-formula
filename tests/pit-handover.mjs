import assert from 'node:assert/strict';
import {venue,rounds} from '../src/circuits/venues.js';
import {RaceSession} from '../src/race/race.js';
import {garage} from '../src/cars/garage.js';
import {DT} from '../src/physics/spec.js';
import {angle} from '../src/circuits/circuit.js';

// Same follow session as the cockpit run. Reserve one lap later and keep
// the accelerator depressed until the controller has exited the first corner.
const failed=[];
for(const id of rounds.map(r=>r.id)){
  const game=new RaceSession('beginner',venue(id),garage[0],{solo:true});
  game.setLesson('follow');
  const {track,state:s,paddock:field}=game,p=field.player;
  const target=2*track.length;
  const finish=target+Math.max(track.turns[0].end+190,field.layout.exit+260);
  let arrival,departure,phase,stopTime=0,depth=0,worstSpeedChange=0,yaw=0;
  const report={id};
  try{
    assert.ok(field.request());
    field.shiftStop(1);
    field.tyre(1);
    const tyre=p.next;
    assert.equal(p.requested,target);
    for(let i=0;i<510/DT&&game.distance<finish;i++){
      const v=s.speed,a=s.heading,x=s.x,y=s.y,prior=!!game.guided;
      game.step({throttle:1,axis:0});
      if(!game.guided&&!prior)continue;
      const distance=Math.hypot(s.x-x,s.y-y);
      if(!prior){
        arrival=game.distance;
        const start=game.guided.initial;
        report.tangent=[start.y,start.rate,start.capture].map(x=>+x.toFixed(3));
        report.pickup=[+(arrival-target).toFixed(2),+v.toFixed(1),+distance.toFixed(2),+angle(s.heading-a).toFixed(4)];
        assert.ok(Math.abs(arrival-target-field.layout.entry)<1);
        assert.ok(distance<.8&&Math.abs(angle(s.heading-a))<.04,'step at entry');
      }
      if(!game.guided){
        departure=game.distance;
        report.release=[+(departure-target).toFixed(2),+v.toFixed(1),+distance.toFixed(2),+angle(s.heading-a).toFixed(4)];
        assert.ok(Math.abs(departure-target-field.layout.exit)<.6);
        assert.ok(distance<.65&&Math.abs(angle(s.heading-a))<.04,'step at exit');
        continue;
      }
      if(game.guided.inBox)stopTime+=DT;
      if(phase!==game.guided.phase)(report.phases??=[]).push(phase=game.guided.phase);
      depth=Math.max(depth,game.guided.pose.depth);
      if(Math.abs(s.speed-v)>worstSpeedChange){
        worstSpeedChange=Math.abs(s.speed-v);
        report.dvAt=+game.guided.x.toFixed(2);
      }
      if(Math.abs(angle(s.heading-a))>yaw){
        yaw=Math.abs(angle(s.heading-a));
        report.yawAt=+game.guided.x.toFixed(2);
        if(id==='austin'){
          const q=game.guided.pose;
          report.turn=[q.offset,q.k,q.heading,s.speed,q.lengthScale,game.guided.x];
        }
      }
    }
    assert.ok(arrival&&departure&&game.distance>=finish);
    assert.ok(worstSpeedChange<=.101,'braking impulse '+worstSpeedChange+' m/s');
    assert.ok(yaw<.021,'pit rotation '+yaw+' rad');
    if(id==='austin'||id==='abudhabi'||id==='portimao')assert.ok(yaw<.011,'excess entry rotation '+id+' '+yaw);
    assert.equal(game.lesson,'follow');
    assert.ok(game.lastData?.invalid&&!game.lastData.valid,'no pit credit');
    assert.equal(game.hits,0);
    assert.ok(p.stops===1&&tyre===s.compound&&Math.abs(stopTime-2.7)<.01);
    if(id==='abudhabi')assert.ok(depth>6);
  }catch(error){console.error('HANDOVER FAILURE',id,error);failed.push(id);}
  console.log('HANDOVER',JSON.stringify({...report,hits:game.hits,stops:p.stops,wait:+stopTime.toFixed(2),
    lesson:game.lesson,d:Math.round(game.distance),depth,yaw:+yaw.toFixed(4),dv:+worstSpeedChange.toFixed(3)}));
}
assert.deepEqual(failed,[]);
