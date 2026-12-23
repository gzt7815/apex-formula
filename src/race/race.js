import {CircuitSession} from './circuit-session.js';
import {RaceTraffic,raceOptions} from './race-traffic.js';

// Keep a single public constructor for callers that can start either format.
export class RaceSession extends CircuitSession {
  constructor(mode,track,vehicle,options={}) {
    if(options.solo)super(mode,track,vehicle);
    else super(mode,track,vehicle,raceOptions(track,options,vehicle),RaceTraffic);
  }
}
