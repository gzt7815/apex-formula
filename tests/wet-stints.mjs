import assert from 'node:assert/strict';
import {RaceSession} from '../src/race/race.js';
import {DrivingSession,offTrack} from '../src/driving/session.js';
import {garage} from '../src/cars/garage.js';
import {venue,venues} from '../src/circuits/venues.js';
import {conditions,wetCar} from '../src/cars/wet-setup.js';

const failures=[];
let starts=0,laps=0,drives=0;
for(const {id} of venues){
  const track=venue(id);
  const results=[];
  for(const weather of Object.keys(conditions)){
    let slowest=Infinity;
    for(const car of garage){
      const vehicle=wetCar(car,weather);
      const g=new RaceSession('beginner',track,vehicle,{solo:true});
      g.ranked=true;
      assert.ok(g.startFlying());
      starts++;
      const run=g.runIn;
      while(run.automatic&&g.elapsed<24)g.step({axis:-1,drs:true,brake:1});
      const handover=g.state.speed,invalid=g.invalid;
      while(g.runIn&&g.elapsed<28)g.step({throttle:1,drs:true});
      const speed=g.state.speed;
      slowest=Math.min(slowest,Math.round(speed*3.6));
      if(invalid||g.hits||g.invalid||g.runIn||g.lap!==1||g.last||g.assisted||
        !g.lapData.flying||g.distance<0||g.distance>.55||g.lapStart!==g.elapsed||
        !(speed>21&&handover>18)||g.state.drs||g.state.drsOpening||
        g.state.compound!==conditions[weather].compound)
        failures.push({id,weather,model:car.id,invalid,hits:g.hits,flag:g.invalid,run:!!g.runIn,
          handover,speed,d:g.distance,elapsed:g.elapsed});
    }
    // Full wet reference laps use the published tyre and driving code.
    // Inspect all four contact patches, independently of the assisted flag.
    const lap=new DrivingSession('beginner',track,wetCar(garage[0],weather));
    lap.setLesson('demo');
    let out=0,first;
    while(lap.lap===1&&!lap.hits&&lap.elapsed<240){
      lap.step({throttle:1});
      if(offTrack(lap.state)){first??=lap.distance;out++;}
    }
    if(lap.lap!==2||out||lap.hits||lap.last?.valid||lap.best||lap.lastData?.resets.length)
      failures.push({id,weather,lap:lap.lap,out,first,hits:lap.hits,d:lap.distance});
    laps++;
    results.push([weather,slowest,Math.round(lap.elapsed*10)/10]);

    // Free steering on a timed lap follows the player's prompts, unlike a
    // coaching lap. Include both the active-wing car and the DRS car.
    for(const car of garage.slice(0,2)){
      const game=new RaceSession('beginner',track,wetCar(car,weather),{solo:true});
      game.ranked=true;
      const ticks=16; // Match the 15 Hz instrument map on the 240 Hz clock.
      while(game.lap===1&&!game.invalid&&!game.hits&&game.elapsed<265){
        const turn=track.next(game.pose.d);
        const axis=track.gap(game.pose.d,turn)<game.state.speed*.65?turn.side:0;
        for(let tick=0;tick<ticks;tick++)game.step({axis,throttle:1});
      }
      drives++;
      if(game.lap!==2||!game.last?.valid||game.hits||game.assisted){
        const state={id,weather,model:car.id,reason:game.invalidReason,station:Math.round(game.pose.d),
          offset:+game.pose.offset.toFixed(2),speed:Math.round(game.state.speed*3.6),hits:game.hits};
        console.log('WET INPUT',JSON.stringify(state));
        failures.push(state);
      }
    }
  }
  console.log('WET',id,JSON.stringify(results));
}
console.log('Wet flying starts',starts,'reference laps',laps,'timed laps',drives,'failures',failures.length);
for(const result of failures)console.log('WET FAILURE',JSON.stringify(result));
assert.deepEqual(failures,[]);
