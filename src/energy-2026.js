// FIA F1 2026, Section C issue 21, C5.2 and the individual Power Unit
// Information sheets (see drive/garage/technical.js). Station along the official
// lap, in metres. Map it to the measured lap length once when entering.
// Race, race with Overtake, qualifying, free practice (MJ per lap),
// detection and activation lines, then C5.2.8(iii) race-only sectors.
const events={
  melbourne: [5278,8,8.5,7,8.5,4650,4713],
  shanghai:  [5451,8.5,9,9,9,5130,5250],
  suzuka:    [5807,8.5,9,8,9,5480,5562],
  miami:     [5412,8.5,9,8,9,4908,5057,370,1550,3100,3520],
  montreal:  [4361,8,8.5,6,8.5,3870,3982,220,1200],
  monaco:    [3337,8.5,9,9,9,2805,2950],
  spielberg: [4236,8,8.5,6,8.5,3936,4088,2170,2960,3720,3920],
  silverstone:[5891,8,8.5,6.5,8.5,5560,5631,350,1000,4950,5450],
  spa:       [7004,8.5,9,7,9,6745,6885,2400,4900],
  hungary:   [4381,8.5,9,9,9,3974,4121,1780,2700,3500,4000],
  monza:     [5793,7,7.5,5,7.5,5050,5249,2100,2800],
  madrid:    [5416,8.5,9,7.5,9,5160,5230,1500,5100],
  baku:      [6003,8.5,9,8.5,9,4177,4270,300,600,1500,2870,3700,4050],
  singapore: [4927,8.5,9,9,9,4350,4430,400,900,1750,2150,2600,3000],
  austin:    [5513,8.5,9,8.5,9,5326,5420,1300,1850,3700,5250],
  mexico:    [4304,8.5,9,8.5,9,3871,4051,2000,2900,3600,3950],
  interlagos:[4309,8,8.5,6.5,8.5,3250,3411,2000,3150],
  vegas:     [6201,8,8.5,6,8.5,5299,5400,300,500,1520,3150],
  lusail:    [5419,8,8.5,6.5,8.5,5020,5078,750,1050,1700,3100,3750,4150],
  abudhabi:  [5281,8.5,9,6.5,9,5052,5109,4300,5000]
};

export function energyMap(track){
  const {id,length}=track;
  const source=Object.hasOwn(events,id)?events[id]:null;
  // Four venues in the game lack a corresponding 2026 round. Use a
  // visible baseline here, not another GP's detection lines or zones.
  const [lap,race,pass,qualifying,practice,detection,activation,...zones]=source??
    [length,8.5,9,7,8.5,Math.max(0,length-480),Math.max(0,length-360)];
  const scale=length/lap;
  const fastDrop=!['melbourne','silverstone','spa','monza','baku','vegas'].includes(id);
  return Object.freeze({documented:!!source,dropRate:fastDrop?100000:50000,street:id==='monaco'||id==='singapore',
    fixedWing:id==='monaco',race:race*1e6,pass:pass*1e6,
    practice:practice*1e6,qualifying:qualifying*1e6,
    detection:detection*scale,activation:activation*scale,length,
    zones:Object.freeze(zones.map(q=>q*scale))});
}

export function restrictedSector(map,d){
  if(!map)return false;
  const z=map.zones;
  for(let i=0;i<z.length;i+=2)if(d>=z[i]&&d<z[i+1])return true;
  return false;
}

// C5.2.8 is an electrical DC ceiling. Use it before the motor's
// mechanical efficiency. The Rev 1 Overtake knee and Alt 2 sector are
// interpolations of the FIA plots for Monaco and Singapore.
export function deploymentCap(map,kph,race=false,pass=false,d=0){
  const limited=race&&restrictedSector(map,d);
  const overtake=(!race||pass)&&!limited;
  const k=map?.street?
    (overtake?Math.min(750-2*kph,15*(310-kph)):3.5*(300-kph)):
    (overtake?7100-20*kph:Math.min(1800-5*kph,6900-20*kph));
  return Math.max(0,Math.min(limited?250:350,k))*1000;
}

export function rechargeCap(map,race,pass,practice=false){
  if(!map)return race?(pass?9e6:8.5e6):practice?8.5e6:7e6;
  return race?(pass?map.pass:map.race):practice?map.practice:map.qualifying;
}

export const launchSpeed=C=>(C.hybrid==='electric'?50:C.hybrid==='kers'?60:100)/3.6;

// Race-specific permission. The 2026 detection and activation lines
// have no connection to where the front and rear wings may flatten.
// The gate result takes effect only at the following activation line.
export function overtakeLine(c,map,last,now,gap,eligible=true){
  if(!map||now<=last)return;
  const L=map.length;
  const crossed=x=>Math.floor((last-x)/L)<Math.floor((now-x)/L);
  if(crossed(map.detection))c.nextOvertake=eligible&&gap>0&&gap<1;
  if(crossed(map.activation)){
    c.overtakeActive=!!c.nextOvertake;
    c.nextOvertake=false;
  }
}
