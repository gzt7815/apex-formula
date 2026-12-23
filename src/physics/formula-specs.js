import {CAR} from './spec.js';
import {modelOf} from '../cars/generations.js';

// Empty race mass includes a driver. Gear road speeds, force curves, fuel
// maps, aero coefficients and tyre parameters are game calibrations. No
// private team data. Mechanical capabilities stay intrinsic to a chassis.
function build(model,patch){
  const v={...CAR,...patch,model};
  v.mass=v.dryMass+10;
  v.gearKph=Object.freeze(v.gearKph);
  return Object.freeze(v);
}
// Red Bull publishes HP without an ICE / electric breakdown. Interpret
// the RB9 figure as V8 output and RB19 as the hybrid total for calibration.
// The public figure, the interpretation and the simulated limits are
// shown separately in the garage.
const hp=745.6998715822702;
const mechanical={regRPM:null,hybrid:null,motor:0,motorTorque:0,capacity:0,release:0,recovery:0,
  exhaust:0,wing:null,rim:13,induction:'na',frontWidth:.27,rearWidth:.325,
  radius:.33,frontRadius:.33,frontTrack:1.474,rearTrack:1.425,
  frontInertia:1.15,rearInertia:1.43};
const eight={...mechanical,cc:2400,cylinders:8,regRPM:18000,maxFlow:160,efficiency:.34,coolingScale:1.81,raceFuelPerKm:.575,fuelCapacity:187,idle:4550,launch:9500,
  shiftRPM:17500,cutRPM:18000,upTime:.066,downTime:.048,frontFraction:.46,
  gearKph:[104,135,164,196,234,276,327],height:.29};
const kers={...eight,hybrid:'kers',wing:'drs',motor:60000,motorTorque:120,
  capacity:400000,release:400000,recovery:400000,frontWidth:.245};
export const platforms=Object.freeze({
  sf25:CAR,
  apex:build('apex',{engine:'Ferrari 067/6',regRPM:null,wheelbase:3.4,frontTrack:1.56,rearTrack:1.47,frontWidth:.28,rearWidth:.375,
    frontRadius:.3525,radius:.355,dryMass:770,yawInertia:1050,frontFraction:.456,height:.296,
    wing:'active',hybrid:'electric',power:750000,motor:350000,motorTorque:500,exhaust:0,
    // The 350 kW rating is at the DC bus. A 4 MJ usable state-of-
    // charge window and up to 9 MJ recharge bound possible expenditure.
    energyFlow:3000,maxFlow:null,raceFuelPerKm:.292,fuelCapacity:96,efficiency:.48,capacity:4e6,release:13e6,recovery:9e6,
    lift:3.03,drag:.633,aeroFront:.445,mu:1.795,maxBrakeForce:34900,
    frontInertia:1.29,rearInertia:1.61,shiftRPM:12000,cutRPM:12700,
    gearKph:[105,129,159,193,228,268,308,353]}),
  rb19:build('rb19',{engine:'Honda RBPT RBPTH001',ratedHP:900,power:900*hp,fuelCapacity:105,
    wheelbase:3.59,dryMass:798,yawInertia:1178,frontFraction:.458,
    lift:3.63,drag:.683,aeroFront:.444,mu:1.835,maxBrakeForce:36700,shiftRPM:12100,
    gearKph:[107,131,161,194,230,268,306,349]}),
  rb9:build('rb9',{...kers,engine:'Renault RS27-2013',maxFlow:170,wheelbase:3.45,dryMass:642,yawInertia:878,
    lift:2.98,drag:.628,ratedHP:750,power:750*hp+kers.motor,aeroFront:.449,mu:1.764,maxBrakeForce:29700}),
  mp427:build('mp427',{...kers,engine:'Mercedes-Benz FO 108Y',wheelbase:3.48,dryMass:640,yawInertia:901,
    lift:2.83,drag:.611,power:619000,mu:1.752,maxBrakeForce:29400,
    gearKph:[103,133,162,195,231,274,331]}),
  bgp001:build('bgp001',{...eight,engine:'Mercedes-Benz FO 108W',wheelbase:3.18,dryMass:605,yawInertia:779,
    lift:2.43,drag:.573,power:555000,aeroFront:.448,mu:1.72,maxBrakeForce:27400,
    gearKph:[104,135,164,196,231,272,324]}),
  f2004:build('f2004',{...mechanical,engine:'Ferrari 053',cc:2997,cylinders:10,
    wheelbase:3.05,dryMass:605,
    frontTrack:1.47,rearTrack:1.405,yawInertia:736,frontFraction:.448,grooves:4,
    lift:2.72,drag:.665,power:636000,peakRPM:18300,mu:1.628,maxBrakeForce:26900,
    maxFlow:205,efficiency:.315,coolingScale:2.21,raceFuelPerKm:.665,fuelCapacity:216,shiftRPM:18600,cutRPM:19200,idle:4750,launch:10200,
    upTime:.088,downTime:.062,gearKph:[111,142,172,207,246,291,346]}),
  // Honda's machine page lists 540 kg. The driver allowance and the
  // conversion of the 150-litre limit to kg (0.836 kg/l) are assumptions.
  // RA168E, Honda R&D Technical Review vol 1, fig 3. Two operating points,
  // metric PS. Do not convert the translated machine page as SAE hp.
  mp44:build('mp44',{...mechanical,engine:'Honda RA168E',cc:1494,bank:80,cylinders:6,
    induction:'twin',maxBar:2.5,regRPM:12300,wheelbase:2.875,
    bareMass:540,driver:70,dryMass:540+70,frontTrack:1.824,rearTrack:1.67,frontWidth:.29845,rearWidth:.41402,
    frontRadius:.318,radius:.33,yawInertia:694,frontFraction:.433,height:.267,
    lift:1.95,drag:.556,power:504000,economyPower:456000,bsfc:314,economyBSFC:272,aeroFront:.416,mu:1.57,maxBrakeForce:23500,
    maxFlow:170,efficiency:3.6e6/(314*43000),coolingScale:1.83,
    raceFuelPerKm:.418,fuelCapacity:150*.836,shiftRPM:11750,cutRPM:12300,idle:3000,launch:6100,
    upTime:.221,downTime:.175,gearKph:[113,146,182,222,270,324]})
});
export function specFor(vehicle){
  const id=typeof vehicle==='string'?vehicle:modelOf(vehicle);
  return Object.hasOwn(platforms,id)?platforms[id]:CAR;
}
export const wingName=v=>v.wing==='active'?'直道模式':v.wing==='drs'?'DRS':'固定翼';
export const energyName=v=>v.hybrid==='kers'?'KERS':v.hybrid?'BOOST':v.induction==='twin'?'高功率':'自然吸气';
