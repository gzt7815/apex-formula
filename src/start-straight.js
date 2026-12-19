import {activeLane,pitBox,pitStrip,MAX_GRID} from './pit-lane.js';
import {protection} from './barriers.js';

// Plan distances in metres from the control line, in the same direction
// as the racing line. Positive stand offsets face the opposite bank of the
// pit lane, whichever side the pit lane is on. Source notes: PLACES-LICENSE.md.
// The hall ends are fitted to 8 m panels. Short open extensions keep the
// same twelve service positions usable even at temporary street garages.
// Bank = [start,end,front setback,rows,section]. A split bank has a cross
// aisle or hospitality suite below its upper deck.
function layout(from,to,face,roof,upper,banks,trim,seat){
  return Object.freeze({from,to,face,roof,upper,banks,trim,seat,
    start:Math.min(from,...banks.map(b=>b[0])),
    end:Math.max(to,...banks.map(b=>b[1]))});
}

export const straights=Object.freeze({
  bahrain:layout(-188,212,25.6,'tent',1,[
    [-140,206,21,27,'tent']
  ],'#d4c195','#864349'),
  jeddah:layout(-60,228,25.6,'red-sea',2,[
    [-46,224,16,23,'mesh']
  ],'#46c8b8','#326980'),
  melbourne:layout(-252,148,25.6,'park',1,[
    [-144,-8,18,19,'open'],[0,146,18,21,'canopy']
  ],'#598467','#39546a'),
  suzuka:layout(-12,348,25.6,'suzuka',2,[
    [10,198,34,31,'double'],[208,268,36,18,'suite'],[273,366,26,15,'open']
  ],'#d04843','#457195'),
  shanghai:layout(-20,300,30,'gallery',2,[
    [-56,332,18,34,'lotus']
  ],'#ac3035','#a13b45'),
  miami:layout(-92,188,25.6,'marina',2,[
    [-66,182,20,21,'canopy'],[189,250,21,15,'open']
  ],'#55b9bb','#568aa4'),
  montreal:layout(-316,20,25.6,'timber',2,[
    [-174,14,19,24,'open'],[22,130,20,14,'open']
  ],'#b98458','#445562'),
  monaco:layout(-108,140,25.6,'quay',1,[
    [31,75,15.6,7,'loge']
  ],'#d2c4af','#a2474f'),
  portimao:layout(-20,340,26.2,'algarve',2,[
    [-20,354,20,29,'wave']
  ],'#d3d8d4','#317298'),
  silverstone:layout(-20,356,25.6,'wing',1,[
    [-42,54,31,24,'blade'],[192,276,22,19,'canopy'],[282,380,26,17,'open']
  ],'#bdced9','#45658a'),
  spielberg:layout(-76,228,25.6,'alpine',1,[
    [-136,282,19,25,'cantilever']
  ],'#c1c8cb','#375383'),
  spa:layout(-28,284,25.6,'ardennes',2,[
    [14,106,22,22,'cantilever'],[122,223,21,18,'open']
  ],'#d5b455','#a83f46'),
  hungary:layout(12,324,25.6,'stepped',4,[
    [22,292,18,30,'blade']
  ],'#c7d0d4','#54738c'),
  monza:layout(-12,324,25.6,'rettifilo',2,[
    [-220,-76,24,19,'open'],[16,237,19.7,23,'lattice'],[250,318,27,22,'lattice'],[336,408,23,15,'open']
  ],'#a22c35','#a6403c'),
  madrid:layout(-44,308,28,'ifema',2,[
    [-62,100,19,19,'mesh'],[112,326,21,23,'canopy']
  ],'#b93e31','#5b697f'),
  baku:layout(4,284,25.6,'boulevard',1,[
    [-60,227,18,21,'canopy'],[235,322,20,15,'open']
  ],'#498699','#415d75'),
  istanbul:layout(-36,356,29,'bosporus',2,[
    [-32,362,24,26,'arch']
  ],'#b2493c','#437897'),
  singapore:layout(-108,228,25.6,'bay',2,[
    [-92,10,16.5,23,'open'],[18,219,17,25,'open']
  ],'#cfc9ab','#42516e'),
  austin:layout(-28,332,28,'austin',2,[
    [-28,282,19,25,'suite']
  ],'#b65d43','#414d57'),
  mexico:layout(-28,276,29,'mexico',2,[
    [10,186,26,25,'double'],[200,286,26,23,'blade']
  ],'#308378','#46776f'),
  interlagos:layout(12,268,25.6,'paulista',2,[
    [-50,50,18,19,'blade'],[70,128,18,20,'canopy']
  ],'#e7cf57','#408361'),
  vegas:layout(-44,260,25.6,'plaza',3,[
    [-68,202,19,24,'open']
  ],'#db514b','#414252'),
  lusail:layout(-116,292,25.6,'lusail',2,[
    [-112,304,24,24,'shell']
  ],'#b4b5b6','#774758'),
  abudhabi:layout(-68,300,25.6,'sail',2,[
    [-76,284,18,24,'sail']
  ],'#a9cbd4','#568893')
});

export const straightFor=track=>straights[track.id]??straights.monza;

// Register the timing stands against the actual front of the divider. Its
// offset changes between an open lane and an inaccessible demonstration
// lane. The back must also clear the outside tyres of a passing car.
export function timingPosts(track){
  const {side}=activeLane(track),posts=[];
  for(let i=0;i<MAX_GRID;i++){
    const x=pitBox(i)-2;
    const ends=[-2.4,0,2.4].map(dx=>x+dx);
    const wall=Math.max(...ends.map(d=>protection(track,d,side).width));
    const lane=Math.min(...ends.map(d=>pitStrip(track,d).centre));
    if(lane-wall>3.45)posts.push({x,y:wall+.96,index:i});
  }
  return posts;
}

export function mainBanks(track){
  const side=-activeLane(track).side;
  return straightFor(track).banks.map(([a,b,y,rows,section])=>{
    const count=Math.round((b-a)/14),length=(b-a)/count;
    let front=y;
    for(let x=a;x<=b;x+=2)front=Math.max(front,protection(track,x,side).width+3.2);
    const split=['suite','double','lotus','wave','blade'].includes(section)&&rows>=18;
    const lower=split?Math.floor(rows*.48):rows;
    const aisle=split?(section==='suite'?3.55:2.35):0;
    const raise=split?(section==='suite'?3.15:1.75):0;
    const back=front+(rows-1)*.8+aisle,top=1.22+(rows-1)*.49+raise;
    return {a,b,front,rows,section,count,length,lower,aisle,raise,back,top};
  });
}
