import {gZone,title} from '../../model/parts/studio.js';

// Reusable fabric covers in the same atlas and collision-deformation
// batch as the Armco, tyres and blocks. Original event artwork, no
// reproduction of the real circuits' commercial signage.
const inks={
  graphite:'#0a1322',navy:'#061b44',cobalt:'#0744b2',red:'#ca2428',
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
    gZone(g,99,39,161,24,ink,true);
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
  const crest=at(1775),bridge=at(1900),island=at(2062),apex=at(2110);
  const exit=at(2204),navy=at(2260),stripes=at(2540),out=at(2800);
  const left=at(1262),change=at(1318),right=at(1371);
  const rows=[[140,'graphite'],[302,'gold'],[534,'graphite'],[927,'cobalt'],
    [960,'graphite'],[1507,'cobalt'],[1775,'teal'],[1900,'graphite'],
    [2204,'claret'],[2520,'navy'],[2960,'red'],[3270,'gold'],[3520,'teal'],
    [3744,'graphite'],[4014,'green'],[4270,'graphite'],[4550,'gold'],
    [4768,'green'],[4960,'cobalt'],[5150,'graphite']].map(([d,c])=>[at(d),c]);
  return (d,side,i)=>{
    const wall=rows.find(([end])=>end>d)?.[1]??'graphite';
    const kerb=i%2?red:yellow;
    // A short black and white section over the ridge gives way to the
    // claret footbridge and the paved island inside the left at T11.
    if(d>=crest&&d<bridge)return {wall:Math.floor(i/4)%2?'graphite':'ice',
      kerb,apron:'#42464c',full:true};
    if(d>=bridge&&d<island)return {wall,kerb:'#49464c',apron:'#41454b',full:true};
    if(d>=island&&d<exit)return side>0?
      {wall,kerb,apron:d<apex?yellow:'#853653',ribbon:'#473d45',seam:'#50bcdf',full:true}:
      {wall,tall:true,kerb:'#49454c',apron:'#49444a',full:true};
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
  portimao:[[544,'navy'],[750,'cobalt'],[1080,'navy'],[1557,'green'],[1890,'teal'],
    [2220,'cobalt'],[2770,'green'],[3245,'gold'],[3620,'navy'],[4086,'red'],[4653,'navy']],
  istanbul:[[326,'navy'],[597,'green'],[1030,'red'],[1205,'green'],[1602,'gold'],[1855,'ice'],
    [2320,'navy'],[2512,'gold'],[3245,'green'],[3414,'navy'],[3684,'cobalt'],[3938,'green'],
    [4336,'grape'],[4712,'green'],[5235,'grape'],[5338,'navy']],
  vegas:[[262,'green'],[371,'ice'],[827,'graphite'],[1068,'green'],[1385,'gold'],
    [1640,'wine'],[1967,'graphite'],[2152,'cobalt'],[2295,'grape'],[2494,'red'],
    [2960,'navy'],[3194,'ice'],[3482,'navy'],[3940,'claret'],[4256,'sky'],
    [4657,'grape'],[4892,'graphite'],[5152,'navy'],[5238,'cobalt','navy'],
    [5728,'navy'],[5999,'graphite'],[6201,'green']],
  lusail:[[646,'claret'],[1096,'navy'],[1396,'graphite'],[1853,'green'],[2114,'navy'],
    [2589,'claret'],[2880,'grape'],[3212,'navy'],[3594,'red'],[3898,'graphite'],
    [4318,'navy'],[4618,'gold'],[4920,'navy'],[5419,'claret']],
  abudhabi:[[414,'graphite'],[789,'navy'],[1080,'teal'],[1435,'cobalt'],[1716,'gold'],
    [2234,'navy'],[2540,'green'],[2810,'graphite'],[3321,'navy'],[3800,'gold','graphite'],
    [4063,'ice'],[4700,'graphite'],[4976,'navy'],[5281,'graphite']],
  singapore:[[322,'gold'],[593,'navy'],[826,'gold'],[1075,'mint/cobalt'],[1504,'navy'],
    [1840,'gold'],[2100,'graphite'],[2295,'claret'],[2600,'navy'],[2742,'ice'],
    [2994,'red'],[3090,'cobalt','sky'],[3380,'navy'],[3680,'cobalt'],[3820,'green'],
    [4130,'navy'],[4340,'cobalt'],[4465,'gold'],[4645,'mint/cobalt'],[4927,'gold']],
  austin:[[529,'navy'],[725,'gold'],[1070,null],[1520,'mint/cobalt'],[1840,null],
    [2100,'green'],[2390,'navy'],[2645,'cobalt'],[2810,'teal'],[3450,null],
    [3880,'gold'],[4122,'graphite'],[4390,'claret'],[4690,'navy'],[4890,null],
    [5164,'cobalt'],[5398,'graphite'],[5513,'navy']],
  mexico:[[623,'green/cobalt'],[962,'ice','green'],[1450,'graphite'],[1770,'grape'],
    [2100,'cobalt'],[2190,'sky'],[2600,'gold'],[2815,'green','cobalt'],[3000,'red',null],
    [3118,'red','cobalt'],[3640,'cobalt'],[3770,'graphite','green'],[3880,'graphite'],
    [3940,'red','navy'],[4080,'claret'],[4304,'green/cobalt']],
  interlagos:[[478,'navy'],[628,'red','mint'],[1055,'mint/cobalt'],[1280,null,'green'],
    [1540,null,'claret'],[1760,'grape','red'],[2000,'grape',null],[2250,'grape','red'],
    [2435,'graphite'],[2540,'grape'],[2895,'gold'],[3090,'violet'],[3390,'graphite'],
    [3815,'green'],[4098,'navy'],[4309,'navy']],
  baku:[[620,'claret'],[706,'claret','gold'],[1540,'gold'],[1735,'navy'],[2054,'graphite'],
    [2538,'navy'],[2760,'red'],[2815,'wine','red'],[3350,'navy'],[3540,'green'],[3762,'graphite'],
    [4460,'cobalt'],[4920,'graphite'],[5240,'red/ice','graphite'],[5680,'grey'],[6003,'claret']],
  hungary:[[780,'red'],[1270,'navy'],[1440,'cobalt'],[1720,'green/cobalt',null],
    [2010,null],[2260,'graphite'],[2570,'gold'],[2805,'navy'],[3145,'mint/cobalt'],
    [3490,'mint/cobalt'],[3580,'cobalt'],[3880,'gold'],[4120,'claret'],[4245,'red'],[4381,'cobalt','red']],
  monza:[[870,'gold'],[935,null,'violet'],[1170,'graphite'],[1695,'mint/cobalt','claret'],
    [2020,'mint/cobalt'],[2240,'graphite'],[2530,'graphite','cobalt'],[2930,'cobalt'],
    [3790,null],[4110,'navy'],[4340,'green'],[5010,null],[5400,'claret','cobalt'],
    [5560,'claret'],[5793,'gold']],
  silverstone:[[375,'graphite'],[745,null],[1230,'navy'],[1600,null],[2040,'navy'],
    [2390,'green'],[2540,null],[2910,'ice'],[3310,'graphite'],[3620,null],[4000,'navy',null],
    [4345,null],[4810,'green'],[5130,'navy'],[5400,null],[5610,'violet'],[5891,'graphite']],
  spielberg:[[380,'navy'],[594,'green'],[890,'cobalt',null],[1230,null],[1525,'navy'],
    [1800,null],[2095,'gold'],[2340,'navy'],[2570,null],[2880,'navy'],
    [3210,'green'],[3610,null],[3850,'red/ice'],[4050,'navy'],[4326,'graphite']],
  spa:[[260,'graphite'],[456,'gold','red'],[795,null,'navy'],[1150,'navy'],[1375,'red/ice'],
    [1710,null],[1940,'cobalt'],[2270,null],[2600,'gold'],[2880,null],[3300,'green'],
    [3540,'navy'],[3940,null],[4230,'claret'],[4750,null],[5240,'teal'],[5650,'green'],
    [6090,null],[6400,'gold'],[6705,'navy'],[6870,'red'],[7004,'graphite']],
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
  if(id==='portimao'){
    const opening=left&&d>533&&d<829;
    return {wall,kerb,apron:opening?'#047363':emerald,runoff:opening?'#087a89':
      d>2890&&d<3470?'#586469':'#53575d',border:opening?blue:white,turf:i%24<12?'#a2a65c':'#a7a659'};
  }
  if(id==='istanbul'){
    const outside=d>2413&&d<3035&&!left;
    return {wall,kerb,apron:outside?emerald:d>3370&&d<3683?blue:'#087568',
      runoff:outside||d<597?'#238859':d>4720?'#685191':d>3370&&d<3680?'#2569a8':'#555960',
      border:outside?'#91b764':null,turf:i%24<12?'#99a45b':'#98a65d'};
  }
  if(id==='vegas'){
    const sphere=d>1770&&d<2460,strip=d>3126&&d<5320;
    return {wall,kerb,full:true,apron:strip?'#44474c':sphere?'#393e4a':'#444650',
      ribbon:sphere?(d<2085?blue:d<2231?'#4e3a90':red):null,
      edgeBand:!left&&d<303?i%2?red:white:d>5830?'#f4eacb':null};
  }
  if(id==='lusail'){
    const jade='#02a59a',orange='#ed682c',magenta='#a6124a',ink='#243d8c',pink='#dc5092';
    const zone=d<630||d>5090?0:d<1950?1:d<2570?2:d<3390?3:d<4270?4:5;
    const base=[ink,orange,blue,'#633c9a',jade,orange][zone];
    const palette=[[pink,ink,'#114fa0',pink,ink],[orange,'#b63343',orange,orange],
      [blue,'#4a388f',jade,blue],[jade,'#524b9e',orange,jade],[jade,red,jade,ink],[orange,pink,ink,orange]];
    return {wall,kerb:i%2?magenta:white,apron:base,runoff:base,border:white,
      bands:palette[zone],turf:'#c7aa85'};
  }
  if(id==='abudhabi'){
    const black='#202731',aqua='#0da8b1',dark='#00858f';
    const outer=!left&&d>248&&d<485,hotel=d>3895&&d<4753;
    const climb=d>498&&d<1076;
    return {wall,kerb,apron:hotel?aqua:outer?red:dark,runoff:outer?red:hotel?black:aqua,
      bands:climb?[aqua,black,aqua,black,dark]:outer?[red,red,white,red]:null,
      border:hotel?aqua:'#ecf2eb'};
  }
  if(id==='singapore'){
    const y=(!left&&d<350)||d>4318&&d<4430;
    const blueZone=d>340&&d<600||d>4250&&d<=4318;
    const pit=!left&&(d<325||d>4780);
    return {wall,kerb,full:true,apron:y?yellow:blueZone?blue:'#42464d',
      ribbon:blueZone&&left||y?yellow:d>926&&d<1075?emerald:null,
      edgeBand:pit?yellow:d>4320&&d<4724?blue:null};
  }
  if(id==='austin'){
    const flag=d>700&&d<1110&&left||d>4340&&d<4920&&left;
    const lake=d>2465&&d<2720&&!left;
    const summit=!left&&d>=554&&d<710;
    return {wall,kerb,apron:flag||summit?red:d>1890&&d<2200?'#008a93':emerald,
      turf:i%25<12?'#b9a570':'#bcad70',runoff:flag?blue:lake?'#0496b7':red,
      bands:flag?[red,white,red,white,blue,white,red]:null,
      border:lake?'#175cb0':d>1460&&d<2100?'#d9cdbc':null};
  }
  if(id==='mexico'){
    const stadium=d>3620&&d<4095,exit=stadium&&d>3875&&d<3960;
    return {wall,kerb,apron:exit?blue:emerald,
      runoff:exit?blue:stadium?(d<3765?'#46484c':'#198651'):
        d>2060&&d<2155?blue:'#46484c',turf:i%24<12?'#73a347':'#67913a',
      lip:'#264c9b',border:d>2700&&d<3040?white:null};
  }
  if(id==='interlagos'){
    const senna=d>422&&d<530&&!left,inner=d>2310&&d<2431&&!left;
    const blueZone=senna||inner||d>=3880&&d<4050;
    return {wall,kerb:[yellow,'#039c48','#2244a4'][i%3],
      apron:blueZone?blue:d<314||d>4140?'#008741':grass,runoff:blueZone?'#23478b':
        d>3060&&d<3420?'#445156':'#079648',turf:i%20<10?'#7f9645':'#889c4d'};
  }
  if(id==='baku'){
    const oldTown=d>2580&&d<2950;
    return {wall,kerb,apron:oldTown&&left?d<2810?'#187466':'#18264a':'#45484f',
      ribbon:d>2515&&d<2580&&left?'#04775f':null,full:true};
  }
  if(id==='hungary'){
    const chicane=d>=2360&&d<2480,exit=d>3155&&d<3300&&left;
    const last=!left&&d>=3790&&d<3940;
    return {wall,kerb,apron:chicane&&left?'#a39b8e':d<1160?'#ccbc9f':
      d>1970&&d<2330?'#ceb89b':last?yellow:exit?'#1fa8be':emerald,
      turf:i%22<11?'#a19b55':'#a69f61',runoff:chicane?left?'#343641':'#18a474':
      last?yellow:exit?'#149ed6':'#704a75',border:chicane&&left?yellow:null};
  }
  if(id==='monza')return {wall,kerb:[red,white,emerald,white][i%4],
    apron:emerald,runoff:d>3930?'#656973':'#368962',turf:i%20<10?'#70963b':'#618c39'};
  if(id==='silverstone'){
    const luffield=!left&&d>2088&&d<2328;
    const vale=d>5435&&d<5645;
    const copse=left&&d>3080&&d<3300,club=left&&d>5650&&d<5840;
    return {wall,kerb,apron:luffield?blue:vale?'#223465':club||copse?emerald:grass,
      runoff:luffield?'#1157b8':copse||vale?'#202e58':'#445056',teeth:club,border:vale?'#374680':null,
      turf:i%24<12?'#869949':'#90a051'};
  }
  if(id==='spielberg')return {wall,kerb,apron:d>360&&d<590?grass:blue,runoff:'#bf2027'};
  if(id==='spa'){
    const island=d>=6699&&d<6783&&!left;
    const escape=d>=1040&&d<1205&&!left;
    return {wall,kerb:i%2?red:yellow,apron:island?yellow:grass,
      runoff:island?yellow:escape?'#70747a':d>6783&&left?'#bc2b28':'#59636b',
      turf:i%25<13?'#749446':'#809e4b',border:d>=2950&&d<3210?'#258660':null};
  }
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
  if(id==='suzuka'){
    const degner=left&&d>=2320&&d<2500;
    return {wall,kerb,apron:degner?i%2?emerald:white:grass,seam:degner?'#66b2d0':null,
      turf:d>4800||d<1150?'#bdab78':i%24<12?'#9b9b5b':'#919454'};
  }
  if(id==='shanghai'){
    const hairpin=d>=4680&&d<4940;
    const six=d>=1490&&d<1660;
    const runoff=six?d>1570?'#626568':'#775396':hairpin?'#269c9b':'#398857';
    return {wall,kerb,apron:six?emerald:grass,runoff,seam:six&&left?'#77b7d3':null,
      outer:d>830&&d<1080&&left||six&&!left?red:undefined,
      border:hairpin?'#1869ab':null};
  }
  // Sakhir. Blue escape strips around the T4 plateau, the downhill
  // left and the last two rights. Short green verge at Turn 1.
  const eight=left&&d>2100&&d<2320,ten=!left&&d>2690&&d<2810;
  return {wall,kerb,apron:eight?'#17a99d':d<720&&left?grass:d>1390&&d<1670&&!left?'#cba86e':blue,
    turf:d<=694&&left?'#8aa445':'#d9b986',runoff:ten?'#764795':'#2a70c5',
    border:eight?'#27aaa2':ten?null:'#d1ba93'};
}

export function courseFinish(track){
  if(track.id==='madrid')return madrid(track);
  if(track.quay){
    const groups=[[300,406,'claret'],[618,716,'green'],[770,911,'claret'],[980,1030,'navy'],
      [1094,1150,'red'],[1197,1308,'claret'],[1385,1480,'green'],[2362,2446,'navy'],
      [2486,2556,'claret'],[2650,2706,'ice'],[2869,2957,'red'],[2982,3023,'claret']]
      .map(([a,b,wall])=>[track.fromSurvey(a),track.fromSurvey(b),wall]);
    return (d,side)=>{
      if(d>track.tunnel[1]&&d<track.quay.start)return {wall:side<0&&d>track.quay.entry-52?'green':'claret'};
      const span=groups.find(([a,b])=>d>=a&&d<b);
      if(!span||side>0&&d>track.turns[11].apex&&d<track.turns[16].apex)return null;
      return {wall:span[2]};
    };
  }
  const rows=sectors[track.id];
  if(!rows)return ()=>null;
  return (d,side,i)=>{
    const [,left,right=left]=rows.find(row=>row[0]>d)??rows.at(-1);
    const covers=(side===1?left:right)?.split('/');
    const wall=covers?.[Math.floor(i/4)%covers.length];
    return tint(track.id,d,side,i,wall);
  };
}
