import {CAR} from './spec.js';
import {modelOf} from './generations.js';

// Empty race mass includes a driver. Gear road speeds, force curves, fuel
// maps, aero coefficients and tyre parameters are game calibrations. No
// private team data. Mechanical capabilities stay intrinsic to a chassis.
function build(model,patch){
  const v={...CAR,...patch,model};
  v.mass=v.dryMass+10;
  v.gearKph=Object.freeze(v.gearKph);
  return Object.freeze(v);
}
const mechanical={hybrid:null,motor:0,motorTorque:0,capacity:0,release:0,recovery:0,
  exhaust:0,wing:null,rim:13,induction:'na',frontWidth:.27,rearWidth:.325,
  radius:.33,frontRadius:.33,frontTrack:1.52,rearTrack:1.46,
  frontInertia:1.15,rearInertia:1.43};
const eight={...mechanical,cylinders:8,maxFlow:160,efficiency:.34,idle:4550,launch:9500,
  shiftRPM:17500,cutRPM:18000,upTime:.066,downTime:.048,frontFraction:.46,
  gearKph:[104,135,164,196,234,276,327],height:.29};
const kers={...eight,hybrid:'kers',wing:'drs',motor:60000,motorTorque:120,
  capacity:400000,release:400000,recovery:400000,frontWidth:.245};
export const platforms=Object.freeze({
  sf25:CAR,
  apex:build('apex',{wheelbase:3.4,frontTrack:1.62,rearTrack:1.525,frontWidth:.28,rearWidth:.375,
    frontRadius:.3525,radius:.355,dryMass:770,yawInertia:1050,frontFraction:.456,height:.296,
    wing:'active',hybrid:'electric',power:750000,motor:350000,motorTorque:500,exhaust:0,
    maxFlow:72,efficiency:.48,capacity:4e6,release:9e6,recovery:8.5e6,
    lift:3.03,drag:.633,aeroFront:.445,mu:1.795,maxBrakeForce:34900,
    frontInertia:1.29,rearInertia:1.61,shiftRPM:12000,cutRPM:12700,
    gearKph:[105,129,159,193,228,268,308,353]}),
  rb19:build('rb19',{wheelbase:3.59,dryMass:798,yawInertia:1178,frontFraction:.458,
    lift:3.63,drag:.683,aeroFront:.444,mu:1.835,maxBrakeForce:36700,shiftRPM:12100,
    gearKph:[107,131,161,194,230,268,306,349]}),
  rb9:build('rb9',{...kers,wheelbase:3.45,dryMass:642,yawInertia:878,
    lift:2.98,drag:.628,power:616000,aeroFront:.449,mu:1.764,maxBrakeForce:29700}),
  mp427:build('mp427',{...kers,wheelbase:3.48,dryMass:640,yawInertia:901,
    lift:2.83,drag:.611,power:619000,mu:1.752,maxBrakeForce:29400,
    gearKph:[103,133,162,195,231,274,331]}),
  bgp001:build('bgp001',{...eight,wheelbase:3.18,dryMass:605,yawInertia:779,
    lift:2.43,drag:.573,power:555000,aeroFront:.448,mu:1.72,maxBrakeForce:27400,
    gearKph:[104,135,164,196,231,272,324]}),
  f2004:build('f2004',{...mechanical,cylinders:10,wheelbase:3.05,dryMass:600,
    frontTrack:1.47,rearTrack:1.405,yawInertia:736,frontFraction:.448,grooves:4,
    lift:2.72,drag:.665,power:663000,mu:1.628,maxBrakeForce:26900,
    maxFlow:205,efficiency:.315,shiftRPM:18600,cutRPM:19200,idle:4750,launch:10200,
    upTime:.088,downTime:.062,gearKph:[111,142,172,207,246,291,346]}),
  // Honda lists the bare 540 kg MP4/4. Add a 70 kg driver for dynamics.
  mp44:build('mp44',{...mechanical,cylinders:6,induction:'twin',wheelbase:2.875,
    dryMass:610,frontTrack:1.824,rearTrack:1.67,frontWidth:.29845,rearWidth:.41402,
    frontRadius:.318,radius:.33,yawInertia:694,frontFraction:.433,height:.267,
    lift:1.95,drag:.556,power:510000,aeroFront:.416,mu:1.57,maxBrakeForce:23500,
    maxFlow:170,efficiency:.283,shiftRPM:11750,cutRPM:12300,idle:3000,launch:6100,
    upTime:.221,downTime:.175,gearKph:[113,146,182,222,270,324]})
});
export function specFor(vehicle){
  const id=typeof vehicle==='string'?vehicle:modelOf(vehicle);
  return Object.hasOwn(platforms,id)?platforms[id]:CAR;
}
export const wingName=v=>v.wing==='active'?'直道模式':v.wing==='drs'?'DRS':'固定翼';
export const energyName=v=>v.hybrid==='kers'?'KERS':v.hybrid?'BOOST':v.induction==='twin'?'双涡轮':'自然吸气';
