import {fromWGS84,relief} from './relief.js';
import {pitStrip} from './pit-lane.js';
import {protection} from './barriers.js';

// OSM contributors, ODbL 1.0. See PLACES-LICENSE.md.
// [way / node, longitude, latitude, CCW azimuth from east, base radius].
// Offsets below are metres east and north of the corresponding reference.
export const sites={
  bahrain:[187123438,50.511544,26.035464,49.2,18.5],
  suzuka:[184107083,136.538867,34.845991,126.6,18],
  miami:[171419981,-80.238837,25.957920,0,0],
  montreal:[26288030,-73.531427,45.514093,0,38],
  portimao:[157736297,-8.628459,37.232290,8.3,23.3],
  singapore:[230082125,103.863125,1.289410,38.2,48],
  austin:[7911006730,-97.637901,30.134249,24,10],
  mexico:[1315412542,-99.095560,19.405033,0,0],
  vegas:[976405284,-115.162067,36.121244,0,79],
  abudhabi:[1387292013,54.606521,24.467467,0,0]
};
export const outerStadium=[[52,-178],[-16,-136],[-65,-113],[-117,-73],[-182,-34],[-52,177],[3,142],[74,108],[111,78],[181,34]];
// Pairs of points at the inner and upper edges of each stadium bank.
export const stadiumSeating=[
  [[[46,72],[46,107]],[[-60,71],[-63,107]],[[-62,68],[-78,101]],[[-64,61],[-94,83]],[[-67,31],[-100,35]]],
  [[[-70,4],[-104,8]],[[-73,-37],[-109,-40]],[[-68,-39],[-98,-62]],[[-59,-41],[-84,-70]],[[30,-63],[21,-98]]]
];
export const hotelWings=[
  [[-149,-26],[-143,-12],[-126,1],[-108,6],[-18,11],[-18,-21],[-102,-38],[-137,-36]],
  [[26,-47],[13,63],[23,74],[37,59],[47,19],[53,-36],[45,-61],[34,-57]]
];
export const hotelLink=[[-18,11],[11,16],[17,21],[20,-13],[14,-9],[-18,-21]];
// Each pair is the inner and outer point of a radial section. Real stands
// span long tangents and continue around the outside of the hairpin.
export const yasBanks=[
  [168411369,54.605311,24.478691,[
    [[51,43],[75,48]],[[40,64],[54,83]],[[21,74],[32,96]],[[-1,71],[7,100]],
    [[-17,57],[-36,81]],[[-77,-105],[-98,-95]]]],
  [168411369,54.605311,24.478691,[[[73,-120],[91,-113]],[[51,43],[75,48]]]],
  [133907352,54.601425,24.468696,[
    [[36,143],[14,148]],[[-27,-32],[-49,-37]],[[-26,-44],[-46,-61]],
    [[-19,-53],[-37,-71]],[[66,-102],[53,-120]]]],
  [133907079,54.604311,24.465144,[[[-92,94],[-111,71]],[[108,-68],[89,-92]]]],
  [133907081,54.608195,24.462984,[[[-94,55],[-106,34]],[[105,-34],[96,-56]]]]
];

export const reservedShapes=new Set([
  ...yasBanks.map(bank=>bank[0]),
  ...Object.values(sites).map(a=>a[0]),520940413,1228229328,377679562,1315400018,1315400019
]);

export function siteFrame(track,site=sites[track.id]){
  if(!site)return;
  const [,lon,lat,bearing=0]=site;
  const {x,y}=fromWGS84(track,lon,lat);
  const a=bearing*Math.PI/180-Math.atan2(track.geo.s,track.geo.c);
  const {d}=track.project(x,y);
  return {x,y,c:Math.cos(a),s:Math.sin(a),d,z:track.at(d).z,scale:track.geo.scale};
}


// The uphill road runs immediately behind Bico do Pato. Site the pavilion
// on the far bank in geographic coordinates, including the terrain height.
// The hospitality frontage is measured from the outer pit apron at T3.
export function saoPauloFrames(track){
  const d=track.fromSurvey(604),q=track.at(d);
  let y=0;
  for(let s=d-32;s<=d+32;s+=2)y=Math.max(y,protection(track,s,1).width,pitStrip(track,s).apron);
  const suite={...track.at(d,y+14),c:q.c,s:q.s,cross:0};
  const a=fromWGS84(track,-46.70057,-23.69807);
  const dome={...a,c:1,s:0,z:relief(track)?.at(a.x,a.y)??track.at(3734).z,cross:0};
  return {suite,dome};
}
