import {coverUV} from './course-finish.js';
import {protection} from '../../src/circuits/barriers.js';

// Approximate reference points in metres from the control line. Independent
// of the working starter, motorway decks and the pedestrian links at grid.
const spans={
  portimao:[[520,'navy'],[1208,'green'],[1500,'green'],[2105,'cobalt'],[3064,'gold'],[3903,'red']],
  istanbul:[[567,'red'],[1195,'gold'],[1703,'ice'],[2388,'gold'],[3240,'green'],[4046,'grape'],[4280,'grape'],[4706,'grape']],
  vegas:[[697,'graphite'],[1048,'green'],[1480,'gold'],[2168,'violet'],[2803,'ice'],[3928,'violet'],[4850,'graphite'],[5848,'navy']],
  lusail:[[588,'claret'],[972,'navy'],[1620,'green'],[2203,'claret'],[2730,'grape'],[3704,'navy'],[4347,'gold'],[5027,'claret']],
  abudhabi:[[560,'navy'],[1150,'cobalt'],[1565,'gold'],[1958,'navy'],[2365,'green'],[2905,'navy'],
    [3429,'gold'],[3987,'ice'],[4180,'graphite'],[4813,'graphite']],
  singapore:[[617,'gold'],[1536,'gold'],[2404,'navy'],[3231,'navy'],[3754,'green'],[4092,'cobalt']],
  austin:[[451,'navy'],[1040,'green'],[1710,'mint'],[2374,'navy'],[2920,'teal'],
    [3632,'gold'],[4397,'claret'],[5182,'cobalt']],
  mexico:[[465,'green'],[872,'green'],[1478,'navy'],[1793,'grape'],[2460,'gold'],[3345,'cobalt']],
  interlagos:[[236,'navy'],[997,'mint'],[1800,'grape'],[2604,'grape'],[3587,'green'],[3900,'navy']],
  baku:[[1280,'gold'],[2360,'navy'],[3620,'green'],[3900,'cobalt'],[4425,'cobalt'],
    [5135,'graphite'],[5515,'graphite']],
  hungary:[[961,'navy'],[1450,'green'],[2507,'gold'],[3365,'mint'],[3680,'gold']],
  monza:[[491,'gold'],[1970,'mint'],[2360,'green'],[3758,'graphite'],[4465,'claret']],
  spa:[[855,'navy'],[1580,'cobalt'],[2245,'gold'],[3620,'green'],[5570,'green'],[6510,'navy']],
  spielberg:[[1120,'navy'],[2015,'gold'],[2470,'navy'],[3580,'navy']],
  silverstone:[[1750,'navy'],[2952,'graphite'],[3450,'green'],[4700,'green'],[5365,'navy']],
  suzuka:[[1460,'gold'],[2885,'green'],[4065,'gold'],[5015,'cobalt']],
  bahrain:[[1230,'gold'],[2035,'cobalt'],[3635,'red'],[4620,'navy']],
  shanghai:[[1324,'navy'],[2510,'red'],[3880,'green'],[4530,'gold']],
  jeddah:[[810,'navy'],[2040,'teal'],[3010,'gold'],[4010,'navy'],[5450,'mint']],
  melbourne:[[746,'gold'],[1325,'navy'],[2630,'green'],[3805,'navy']],
  miami:[[807,'navy'],[2160,'navy'],[2890,'graphite'],[4125,'claret'],[4700,'gold']],
  montreal:[[1535,'graphite'],[2420,'violet'],[3290,'graphite'],[3778,'mint']]
};

export const eventBridges=track=>spans[track.id]??[];

export function drawEventBridges(track,frame,faces){
  for(const [d,cover] of eventBridges(track)){
    const road=track.at(d);
    // A level span, even above a cambered approach. Feet stop behind
    // the wall, including the flare of the wall in a braking zone.
    const {point,box,tube}=frame({...road,cross:0});
    const post=dir=>dir*(Math.max(...[-1,0,1].map(x=>protection(track,d+x,dir).width))+1.18);
    const a=post(1),b=post(-1),w=a-b,mid=(a+b)/2;
    const dark='#333b43',silver='#82949d';
    for(const y of [a,b]){
      box(0,y,-1,1.7,1.19,1.94,'#797e80');
      for(const x of [-.54,.54])box(x,y,.94,.18,.45,7.3,dark);
      for(let i=0;i<5;i++){
        const x=i%2?.54:-.54;
        tube([x,y,1+i],[-x,y,2+i],.065,.065,silver,4);
      }
    }
    box(0,mid,6.14,1.27,w+.62,1.95,dark);
    box(0,mid,6.04,1.52,w+.74,.12,silver);
    box(0,mid,8.09,1.42,w+.7,.13,silver);
    for(let y=b+.6;y<a;y+=2.4){
      tube([-.67,y,6],[.67,y,6],.06,.06,dark,4);
      tube([.7,y,6.2],[.7,Math.min(a,y+2.4),8],.07,.07,silver,4);
    }
    const tiles=Math.max(1,Math.round(w/12.5));
    const [,top,,bottom]=coverUV(cover,1,0);
    for(let j=0;j<tiles;j++){
      const l=a+.29-(w+.58)*j/tiles,r=a+.29-(w+.58)*(j+1)/tiles;
      faces.quad(point(-.65,l,6.16),point(-.65,r,6.16),
        point(-.65,r,8.08),point(-.65,l,8.08),'#fff',1,top,0,bottom);
    }
  }
}
