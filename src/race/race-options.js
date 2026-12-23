import {activeLane,MAX_GRID} from '../circuits/pit-lane.js';
import {specFor} from '../physics/formula-specs.js';
import {clamp} from '../physics/spec.js';

// The grid preview and the live field read exactly the same race plan.
export const drivers=[
  ['林澈','#0dbbaa','medium','28'],['COSTA','#d32956','soft','67'],['KLEIN','#5274ff','medium','12'],
  ['ITO','#faf3db','hard','05'],['SILVA','#ffd02e','soft','54'],['PARK','#a26bfa','medium','18'],
  ['WELLS','#ee6339','hard','33'],['卢昱','#40cced','soft','47'],['MÜLLER','#ace146','medium','91'],
  ['MARTIN','#afbeca','hard','24'],['ROCHA','#fa79a3','medium','06']
];
export const raceLevels={club:'入门',sport:'进阶',pro:'专家'};
export const raceLengths=['3','5','10','25%','50%','100%'];
export const gridChoices={front:'头排',mid:'中游',last:'末位'};
export function raceOptions(track,choice={},vehicle) {
  const cfg=activeLane(track);
  const distance=raceLengths.includes(String(choice.distance))?String(choice.distance):'5';
  const laps=distance.endsWith('%')?Math.ceil(cfg.laps*parseInt(distance,10)/100):Number(distance);
  const size=[4,8,MAX_GRID].includes(Number(choice.size))?Number(choice.size):8;
  const level=Object.hasOwn(raceLevels,choice.level)?choice.level:'sport';
  const grid=Object.hasOwn(gridChoices,choice.grid)?choice.grid:'mid';
  const slot=grid==='front'?0:grid==='last'?size-1:Math.floor(size/2);
  const metres=track.length*laps-cfg.start;
  // Enough for a dry race plus a margin. Never refill at a stop or recovery.
  // The game runs dry tyre stops only, also for cars of the refuelling
  // era. These are distance allowances, not period tank specifications.
  const C=specFor(vehicle);
  const fuel=clamp(3+metres*.001*C.raceFuelPerKm,8,C.fuelCapacity);
  const wearScale=clamp(126000/metres,1,9);
  return {distance,laps,metres,grid,size,level,slot,fuel,wearScale};
}

// Stable driver traits, never scaled by the player's position or times.
// Higher precision changes how early a driver weighs the next corner.
const profiles=[
  ['晚刹进攻',.86,.51,.54],['直道突围',.73,.65,.67],['长距离控胎',.36,.94,.42],
  ['稳守内线',.42,.73,.91],['晚刹进攻',.93,.38,.59],['交叉走线',.67,.81,.62],
  ['长距离控胎',.41,.96,.52],['直道突围',.80,.48,.75],['稳守内线',.54,.66,.90],
  ['交叉走线',.58,.84,.68],['晚刹进攻',.76,.55,.77]
];

export function temperament(index,level){
  const [label,attack,save,defend]=profiles[index%profiles.length];
  const precision=level==='pro'?1:level==='sport'?.78:.55;
  return {label,attack,save,defend,precision};
}
