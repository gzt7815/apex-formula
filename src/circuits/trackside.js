import {origins} from './venues.js';
import {protection} from './barriers.js';
import {pitStrip,station,pitPose,yasPass} from './pit-lane.js';

// Approximate venue landmarks, measured along our in-game route from the
// control line, not survey or ticketing coordinates. Positive is driver's left.
export const stands={
  bahrain:[[384,608,1],[1108,1350,1],[1960,2100,-1],[3150,3310,-1],[4450,4738,1]],
  jeddah:[[346,506,-1],[824,968,-1],[2230,2410,-1],[4200,4328,-1],[5340,5532,-1]],
  melbourne:[[254,382,1],[910,1070,1],[1304,1416,1],[1800,1928,1],[3170,3314,-1],[3404,3552,1],[3980,4108,1],[4510,4606,-1],[4672,4880,1,'terrace']],
  suzuka:[[296,520,1],[820,996,-1],[1216,1376,1],[1960,2110,1],[2570,2714,-1],[3440,3568,-1],[5080,5240,1]],
  miami:[[230,358,1],[910,1054,-1],[1320,1544,-1],[2780,3004,-1],[3060,3188,1,'terrace'],[3220,3300,-1],[4590,4782,-1]],
  montreal:[[328,504,-1,'terrace'],[460,604,1,'terrace'],[1290,1466,-1,'terrace'],[2660,2950,1,'terrace'],[2960,3072,1,'terrace'],[3910,4102,1]],
  monaco:[[236,316,1],[703,783,-1],[1060,1124,1],[2300,2332,-1],[2470,2566,1],[2680,2824,-1],[3030,3110,1]],
  portimao:[[324,484,1,'terrace'],[657,801,1,'terrace'],[1290,1498,-1,'terrace'],[1960,2104,1,'terrace'],[3046,3222,-1,'terrace'],[3334,3558,1,'terrace'],[3690,3882,1,'terrace']],
  hungary:[[232,392,1],[766,926,-1],[1400,1560,-1],[2010,2138,1],[3144,3288,1],[3660,3852,1]],
  madrid:[[231,359,1],[876,988,1],[1616,1680,1],[2180,2564,1,'bowl'],[2680,2920,1,'terrace'],[2960,3104,-1],[3732,3812,1],[4000,4160,-1],[4520,4700,1]],
  baku:[[230,358,-1],[412,524,-1],[1150,1342,-1],[1790,1934,-1],[2930,3058,1],[4730,4938,-1],[5280,5490,-1]],
  istanbul:[[216,392,-1,'terrace'],[920,1080,-1],[1800,1944,1,'terrace'],[2280,2504,-1,'terrace'],[3180,3372,-1,'terrace'],[4510,4670,-1,'terrace']],
  singapore:[[240,416,-1],[1310,1470,1],[1540,1684,-1],[2490,2618,-1],[3830,3980,-1],[4420,4580,-1]],
  austin:[[247,407,-1,'terrace'],[810,938,-1],[1270,1430,1],[2140,2300,-1],[3260,3548,-1,'terrace'],[3860,4084,-1],[4500,4692,1]],
  mexico:[[708,820,1],[850,1138,1,'terrace'],[1154,1202,1,'terrace'],[1270,1350,1,'terrace'],
    [1840,2032,-1],[2104,2296,1,'terrace'],[2480,2640,-1],[3470,3614,1,'terrace']],
  vegas:[[222,366,-1],[1160,1400,-1],[1610,1786,-1],[1880,2040,1],[2350,2510,1],[4900,5092,-1],[5230,5454,-1]],
  lusail:[[410,650,1],[876,1020,-1],[1920,2080,-1],[2680,2824,1],[3740,3900,1],[4610,4770,1]],
  abudhabi:[[249,393,1],[819,979,-1],[1949,2077,-1],[4775,4903,1]],
  shanghai:[[309,437,1],[4332,4588,1],[4760,4888,1],[4944,5120,-1]],
  monza:[[430,606,1],[1772,1852,-1],[3470,3614,-1],[4640,4816,1],[5290,5514,1]],
  spielberg:[[425,825,1],[1180,1276,1],[2010,2106,1],[3790,3918,1]],
  spa:[[262,390,1],[508,700,1,'terrace'],[700,940,1,'endurance'],
    [1145,1273,1,'raidillon'],[2326,2438,1],[3810,3970,-1,'terrace'],[6680,6760,-1]],
  silverstone:[[230,374,1],[787,915,1],[1868,1980,-1],[2100,2388,1],
    [2900,3076,1],[3605,3749,-1],[3855,3983,-1],[4950,5094,1],[5506,5666,1]],
  interlagos:[[170,298,-1],[298,394,-1],[472,664,-1],[684,924,-1],
    [1110,1398,-1,'terrace'],[1422,1582,-1,'terrace'],[1989,2165,1,'terrace'],[3870,4046,-1,'terrace'],[4080,4144,-1]]
};

// Stand rows were digitised in the route frame, like the turn anchors.
for(const [id,delta] of Object.entries(origins)){
  for(const row of stands[id]){row[0]+=delta;row[1]+=delta;}
}
export function occupied(id,d,side) {
  return stands[id]?.some(([a,b,s])=>s===side && d>a-10 && d<b+10)
    || (id==='spielberg' && side<0 && d<765+origins.spielberg)
    || (id==='silverstone' && side<0 && d>2620 && d<2960)
    || (id==='spa' && side<0 && d>485 && d<1005)
    || (id==='monza' && Math.abs(d-3528)<26);
}

// Use the footprint of each module, including the cantilever and the
// supporting columns. A grandstand on one bend must not cross a nearby bend.
export function standBase(track,d,side){
  const outer=(distance,side)=>{
    // The road above the Yas tunnel is open to traffic. A six-metre-deep
    // grandstand footing, however, must clear the buried lane as well.
    const lane=track.pitLane&&pitStrip(track,station(distance,track.length));
    return Math.max(protection(track,distance,side).width,
      lane?.side===side?Math.max(lane.apron,lane.centre+3.02):0);
  };
  let y=Math.max(...[-9,0,9].map(x=>outer(d+x,side)))+4;
  const q=track.at(d);
  if(track.pitLane&&track.id==='abudhabi'&&d>yasPass.start-75&&d<yasPass.end+75){
    for(let x=yasPass.start;x<yasPass.end;x++){
      const p=pitPose(track,x),dx=p.x-q.x,dy=p.y-q.y;
      if(Math.abs(dx*q.c+dy*q.s)<11.65)y=Math.max(y,side*(dy*q.c-dx*q.s)+3.68);
    }
  }
  for(const dx of [-8.5,0,8.5])for(const dy of [-1.65,5,11.75]){
    const s=(y+dy)*side;
    const p=track.project(q.x+dx*q.c-s*q.s,q.y+dx*q.s+s*q.c);
    if(Math.abs(p.offset)<outer(p.d,Math.sign(p.offset))+1)return null;
  }
  return y;
}

export function terraceGroups(track){
  return (stands[track.id]??[]).map(([start,end,side,kind])=>{
    const rows=[];
    for(let d=start+8;d<end;d+=16){
      const setback=standBase(track,d,side);
      if(setback)rows.push({d,setback});
    }
    return {start,end,side,kind,rows};
  });
}
