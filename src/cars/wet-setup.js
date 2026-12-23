import {garage} from './garage.js';
import {setupFor} from '../physics/spec.js';

// One fixed class per stint. Water is the tyre model's normalised film,
// rain is its replenishment rate. A damp surface can drain with no new rain.
// Keep the long-run level inside its class so waiting never yields a dry lap.
export const conditions=Object.freeze({
  damp: {compound:'inter',water:.20,rain:0,   sun:.16,airTemp:19,trackTemp:22,grip:.825,range:[.13,.27]},
  light:{compound:'inter',water:.40,rain:.13,sun:.10,airTemp:17,trackTemp:19,grip:.795,range:[.30,.48]},
  heavy:{compound:'wet',  water:.74,rain:.54,sun:.04,airTemp:16,trackTemp:17,grip:.68, range:[.62,.87]}
});

// Wet aero and brake balance follow McLaren's engineering notes. Magnitudes
// are game calibrations. Start from the chassis, never a saved dry tune,
// and retain the driver's paint, number and model identity.
export function wetCar(selected,weather){
  if(!Object.hasOwn(conditions,weather))throw RangeError('Unknown wet conditions');
  const factory=garage.find(car=>car.model===selected.model);
  const base=setupFor(factory.setup);
  const heavy=weather==='heavy';
  const setup=setupFor({...base,
    frontWing:base.frontWing+(heavy?.15:.10),rearWing:base.rearWing+(heavy?.23:.16),
    rideFront:base.rideFront+(heavy?.006:.003),rideRear:base.rideRear+(heavy?.008:.004),
    spring:heavy?.86:.92,damping:heavy?.93:.96,
    brakePressure:heavy?.91:.96,engineBrake:heavy?.72:.84,
    diffPower:base.diffPower*(heavy?.80:.90),diffCoast:base.diffCoast*1.04
  });
  return {...selected,weather,compound:conditions[weather].compound,setup,
    bias:heavy?.55:.557,fuel:14,custom:false,modifiedChassis:true};
}
