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

export function courseFinish(track){
  if(track.id==='madrid')return madrid(track);
  return ()=>null;
}
