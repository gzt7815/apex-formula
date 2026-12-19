import {apex,title} from '../model/parts/studio.js';

// Reusable fabric covers in the same atlas and collision-deformation
// batch as the Armco, tyres and blocks. Original event artwork, no
// reproduction of the real circuits' commercial signage.
const inks={
  graphite:'#171c23',navy:'#142142',cobalt:'#104e9b',red:'#ca2428',
  teal:'#008984',gold:'#ffc526',green:'#006442',grape:'#493390',
  ice:'#e6e9ee',sky:'#36b1cf',claret:'#721432',ochre:'#f46419',
  violet:'#293998',wine:'#8a293d',mint:'#00a878',grey:'#66717c'
};
const panels=Object.keys(inks);
export function coverAtlas(g,place){
  for(const [i,tag] of panels.entries()){
    const dark=['gold','ice','sky'].includes(tag);
    const y=1280+i*80;
    g.save();g.translate(0,y);
    g.fillStyle=inks[tag];g.fillRect(0,0,512,80);
    const ink=dark?'#182436':'#eef1ef';
    g.fillStyle=dark?'#14192358':'#fffdfa58';g.fillRect(0,8,512,1.25);
    g.fillStyle='#161b2333';g.fillRect(0,66,512,8);
    g.fillStyle='#161d2066';g.fillRect(0,74,512,6);
    g.fillStyle='#0506091c';
    for(let j=0;j<512;j+=128)g.fillRect(j,0,1.45,80);
    apex(g,97,39,113,24,ink);
    g.fillStyle=ink;g.fillRect(193,25,2,28);
    title(g,place,333,39,Math.min(236,place.length*22),30,ink,false);
    g.restore();
  }
}

// One panel spans four physical collision segments. The photo-facing
// edge is reversed on the right, so both sets of lettering read forward.
export function coverUV(name,side,i){
  const row=panels.indexOf(name),a=side>0?i%4:4-i%4;
  return [(a+side)/4,.5-(row+.035)/32,a/4,.5-(row+.965)/32];
}

const red='#d62a26',yellow='#f7cb25',white='#f4f5ef',blue='#1755ab';
function madrid(track){
  const at=track.fromSurvey;
  const navy=at(2260),stripes=at(2540),out=at(2800);
  const left=at(1262),change=at(1318),right=at(1371);
  const rows=[[140,'graphite'],[302,'gold'],[534,'graphite'],[927,'cobalt'],
    [1190,'red'],[1258,'claret'],[1507,'cobalt'],[1652,'teal'],[1775,'graphite'],
    [2000,'sky'],[2520,'navy'],[2960,'red'],[3270,'gold'],[3520,'teal'],
    [3744,'graphite'],[4014,'green'],[4270,'graphite'],[4550,'gold'],
    [4768,'green'],[4960,'cobalt'],[5150,'graphite']].map(([d,c])=>[at(d),c]);
  return (d,side,i)=>{
    const wall=rows.find(([end])=>end>d)?.[1]??'graphite';
    const kerb=i%2?red:yellow;
    if(d>=navy&&d<out){
      if(side>0)return {wall,kerb:'#46484e',apron:'#45464b',full:true};
      if(d<stripes)return {wall:'navy',kerb:'#263c73',apron:'#21386f',full:true};
      return {wall:'red',kerb:red,outer:yellow,apron:yellow,bands:true,full:true};
    }
    if(d>left&&d<right){
      if(side<0)return {wall:'cobalt',kerb,apron:blue,full:true};
      return {wall,kerb,apron:d<change?yellow:'#474852',full:true};
    }
    const shade=wall==='green'||wall==='graphite'?red:wall==='gold'?yellow:'#138fa3';
    return {wall,kerb,apron:shade,full:true,dashes:wall==='teal'||wall==='graphite'};
  };
}

// End station in timing-line metres. A pair identifies the left and
// right walls separately. Null leaves steel, tyres or concrete exposed.
// Short alternate groups keep complementary colours in a single draw.
const emerald='#029563',grass='#218950',cornflower='#1484d4';
const sectors={
  miami:[[520,'navy'],[940,'graphite'],[1550,'mint/cobalt'],[1925,'gold'],
    [2310,'navy'],[2750,'graphite'],[3220,'green'],[3410,'graphite'],[3565,'gold'],
    [4050,'claret'],[4640,'graphite'],[4960,'gold'],[5130,'red'],[5412,'navy']],
  montreal:[[355,'gold'],[605,'graphite'],[775,'navy'],[990,null,'red'],
    [1180,'cobalt'],[1560,'graphite'],[2030,'green/cobalt'],[2340,'teal'],
    [2580,'graphite'],[2830,'violet'],[3470,'graphite'],[3850,'mint/cobalt'],
    [3920,'graphite'],[4016,'graphite','cobalt'],[4361,'gold']],
  bahrain:[[510,null],[810,'red'],[1090,'navy'],[1530,'gold'],[1830,null],[2110,'cobalt'],
    [2350,'gold'],[2550,null],[2800,'navy'],[3140,'red'],[3480,'green'],[3720,null],
    [4200,'grape'],[4770,null],[5060,'gold'],[5412,'graphite']],
  jeddah:[[270,'grape'],[635,'violet'],[890,'navy'],[1170,'gold'],[1410,'graphite'],
    [1770,'navy'],[1940,'teal'],[2250,'graphite'],[2620,'cobalt/mint'],[2860,'navy'],
    [3220,'gold'],[3580,'graphite'],[4050,'navy','graphite'],[4560,'navy'],[4850,'graphite'],
    [5280,'mint/cobalt','teal'],[5760,'cobalt/mint'],[6175,'grape']],
  melbourne:[[410,'navy'],[1000,'gold'],[1230,'navy'],[1530,'graphite'],
    [1840,'cobalt/mint'],[2140,'navy'],[2490,'green'],[3220,'navy'],[3660,'cobalt'],
    [3990,'grape'],[4280,'graphite'],[4490,'ice'],[4630,'graphite'],[5278,'navy']],
  suzuka:[[960,null],[1320,'cobalt','gold'],[1540,null,'gold'],[1750,'red'],[2190,null],
    [2550,'cobalt',null],[2760,null],[3060,'green'],[3880,null],[4170,'gold'],
    [4800,null],[5140,'cobalt'],[5320,null],[5625,'red/ice/green',null],[5807,null]],
  shanghai:[[440,'graphite'],[838,'red'],[1100,'grape'],[1360,'navy'],[1670,'grape'],
    [1850,'teal'],[2210,null],[2630,'red'],[2850,null],[3180,'green'],[3590,'navy'],
    [4130,null],[4510,'red'],[4920,'gold'],[5300,'green'],[5451,'graphite']]
};
function tint(id,d,side,i,wall){
  const left=side>0,kerb=i%2?red:white;
  if(id==='miami'){
    const cyan='#00b7c7';
    const wide=d>=1160&&d<1710&&!left;
    const black=wall==='graphite'||wall==='navy';
    return {wall,kerb:i%2?'#e05327':white,apron:wide&&d<1520?'#21a583':
      d>=3440&&d<3467&&left?'#cdc5aa':black?'#303337':cyan,
      full:true,ribbon:black||wide?cyan:null,edgeBand:wall==='green'||d>3100&&d<3420?cyan:null};
  }
  if(id==='montreal'){
    const champions=!left&&d>=3920&&d<4016;
    return {wall,kerb,apron:champions?'#225b4b':d>3840&&left?'#dc792b':red,
      full:d>3840&&d<4055||d>781&&d<850,tall:champions||!left&&d>780&&d<850};
  }
  if(id==='jeddah'){
    const wide=d>=360&&d<592||d>=2220&&d<2630||d>=4230&&d<4510||d>=5420&&d<5760;
    const apron=wide&&!left?(d<600?'#434ca7':cornflower):'#44464a';
    return {wall,kerb:i%2?emerald:white,apron,full:true,
      ribbon:wide&&!left?emerald:null};
  }
  if(id==='melbourne')return {wall,kerb:i%2?yellow:emerald,apron:'#375649'};
  if(id==='suzuka')return {wall,kerb,apron:grass,
    turf:d>4800||d<1150?'#bdab78':i%24<12?'#9b9b5b':'#919454'};
  if(id==='shanghai'){
    const hairpin=d>=4680&&d<4940;
    const apron=grass;
    const runoff=d>=1490&&d<1660?'#775396':hairpin?'#269c9b':'#398857';
    return {wall,kerb,apron,runoff,outer:d>830&&d<1080&&left?red:undefined,
      border:hairpin?'#1869ab':null};
  }
  // Sakhir. Blue escape strips around the T4 plateau, the downhill
  // left and the last two rights. Short green verge at Turn 1.
  return {wall,kerb,apron:d<720&&left?grass:d>1390&&d<1670&&!left?'#cba86e':blue,
    turf:d<=694&&left?'#8aa445':'#d9b986',runoff:'#2a70c5',border:'#d1ba93'};
}

export function courseFinish(track){
  if(track.id==='madrid')return madrid(track);
  const rows=sectors[track.id];
  if(!rows)return ()=>null;
  return (d,side,i)=>{
    const [,left,right=left]=rows.find(row=>row[0]>d)??rows.at(-1);
    const covers=(side===1?left:right)?.split('/');
    const wall=covers?.[Math.floor(i/4)%covers.length];
    return tint(track.id,d,side,i,wall);
  };
}
