import test from 'node:test';
import assert from 'node:assert/strict';
import {garage} from '../../../src/cars/garage.js';
import {compounds,presets,planFor,prepareCar} from '../../../src/cars/setup.js';
import {setupFor} from '../../../src/physics/spec.js';
import {wetCar,conditions} from '../../../src/cars/wet-setup.js';
import {venue} from '../../../src/circuits/venues.js';
import {RaceSession} from '../../../src/race/race.js';
import {PersonalGhost} from '../../../src/driving/ghost.js';
import {TrackSurface} from '../../../src/physics/track.js';

const tyres={damp:'inter',light:'inter',heavy:'wet'};
test('Every dry preset is replaced on the selected chassis without writing back',()=>{
  assert.deepEqual(compounds,['soft','medium','hard']);
  assert.doesNotMatch(JSON.stringify(presets),/rain|wet|雨/);
  assert.deepEqual(Object.keys(conditions),Object.keys(tyres));
  for(const car of garage){
    const factory=setupFor(car.setup);
    for(const [weather,compound] of Object.entries(tyres)){
      const reference=wetCar(car,weather);
      assert.equal(reference.compound,compound);
      assert.ok(reference.bias<car.bias&&reference.setup.rideRear>factory.rideRear);
      assert.ok(reference.setup.frontWing>factory.frontWing&&reference.setup.rearWing>factory.rearWing);
      for(const key of Object.keys(presets)){
        const selected={...prepareCar(car,planFor(car,key)),paint:0x21416b,number:'87'};
        const before=structuredClone(selected);
        const result=wetCar(selected,weather);
        assert.deepEqual(result,{...reference,paint:selected.paint,number:selected.number});
        assert.deepEqual(selected,before);
      }
    }
  }
  assert.throws(()=>wetCar(garage[0],'dry'),RangeError);
});

test('Film, tyre service, wing lock and personal ghosts respect the actual stint',()=>{
  const track=venue('interlagos');
  for(const car of garage.slice(0,2)){
    const dry=prepareCar(car,planFor(car,'qualifying'));
    const game=new RaceSession('beginner',track,dry,{solo:true});
    game.ranked=true;
    const keys=new Set([new PersonalGhost(game).key]);
    assert.equal(game.road.drsEnabled,true);
    assert.equal(game.state.compound,'soft');
    for(const [weather,compound] of Object.entries(tyres)){
      const session=new RaceSession('beginner',track,wetCar(dry,weather),{solo:true});
      session.ranked=true;
      assert.ok(session.state.drsBlocked);
      assert.equal(session.state.trackTemp,conditions[weather].trackTemp);
      keys.add(new PersonalGhost(session).key);
      for(const mode of ['beginner','manual']){
        session.car.setAssists(mode);
        session.car.reset(69);
        // Even an active-zone signal and a manual/automatic demand together
        // cannot move either flap when race control has locked the wings.
        const road=session.sample();
        assert.equal(road.drsEnabled,false);
        assert.equal(road.drsZone,false);
        for(let i=0;i<75;i++){
          session.car.step({throttle:1,drs:i%2===0},{...road,drsZone:true,detection:true,gapSeconds:.5});
          const s=session.state;
          assert.ok(s.drsBlocked&&!s.drs&&!s.drsAvailable&&!s.drsOpening&&!s.frontOpening);
          assert.equal(s.compound,compound);
          assert.equal(s.rain,conditions[weather].rain);
          assert.ok(s.wheels.every(w=>w.water>.1));
        }
      }
      assert.ok(session.paddock.request());
      for(const dir of [-1,1]){
        session.paddock.tyre(dir);
        assert.equal(session.paddock.player.next,compound);
      }
    }
    assert.equal(keys.size,4);
  }
});

test('Standing water stays within its class even on a drying line',()=>{
  for(const c of Object.values(conditions)){
    const surface=new TrackSurface({...c,length:100,strips:3});
    surface.advance(3600);
    for(let i=0;i<5000;i++)surface.pass(0,{load:2500},95);
    assert.ok(surface.water.every(value=>value>=c.range[0]-1e-6&&value<=c.range[1]+1e-6));
    assert.equal(surface.rain,c.rain);
  }
});
