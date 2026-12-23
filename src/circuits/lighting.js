import {deckFrame} from './overpass.js';
import {straightFor} from './start-straight.js';
import {wrap} from './circuit.js';
import {clamp} from '../physics/spec.js';
import {protection} from './barriers.js';
import {openPit,station,activeLane} from './pit-lane.js';
import {raceLight,sun} from './event-light.js';
export {raceLight,sun};

export function lightPoles(track){
  if(raceLight(track.id)==='day')return [];
  const posts=[],rows=Math.ceil(track.length/(track.id==='bahrain'?28:track.id==='jeddah'?22:track.street?29:41));
  const {side:pitSide,split,merge}=activeLane(track);
  const decks=(track.decks??[]).map(deck=>({...deck,...deckFrame(track,deck)}));
  for(let i=0;i<rows;i++)for(const side of [-1,1]){
    const d=track.length*(i+(side===1?.73:.23))/rows;
    const x=station(d,track.length);
    // Never base a light in the open lane, on an entry taper or on the
    // roof of the tunnel. Its opposite number spans the service road.
    const laneSide=track.id==='abudhabi'&&x>283?-pitSide:pitSide;
    if(x>split-15&&x<merge+15&&(side===laneSide||track.id==='abudhabi'&&x>224&&x<338))continue;
    if(openPit(track,d,side))continue;
    // Anderson Bridge has its own lanterns. A full-width light head here
    // would cut through the bowstring and hang backwards over the river.
    if(track.anderson&&d>track.anderson[0]-7&&d<track.anderson[1]+7)continue;
    const width=Math.max(...[-1,0,1].map(k=>protection(track,d+k,side).width));
    const grid=x>=straightFor(track).start&&x<straightFor(track).end;
    const y=width+.64;
    const reach=Math.min(y-5.8,grid?4.5:track.street?4.2:6.7);
    const h=grid?15.2:track.street?10.85:13.46;
    if(decks.length){
      const a=track.at(d),mid=side*(y-reach*.5);
      const x=a.x-a.s*mid,z=a.y+a.c*mid;
      // A bounding circle includes the lamp unit at both ends, even
      // when a ramp passes the mast obliquely.
      const clearance=reach*.5+1.67;
      if(decks.some(p=>Math.abs((x-p.x)*p.c+(z-p.y)*p.s)<p.span*.5+clearance&&
        Math.abs((z-p.y)*p.c-(x-p.x)*p.s)<p.width*.5+clearance))continue;
    }
    posts.push({d,side,y,reach,h});
  }
  return posts;
}

// The same sunlight projects the player's silhouette, buildings and trees.
// Return local road coordinates: metres along the route, metres to the left.
export function cast(q,y,h) {
  return [q.d+(sun[2]*q.s-sun[0]*q.c)*h/sun[1],
    y+(sun[0]*q.s+sun[2]*q.c)*h/sun[1]];
}

// A continuous ribbon folded into eight rows. Extend each end by 24 m so
// a panel crossing a boundary can put all four vertices on the same row.
// Edge copies also let the mip filter see through the start/finish seam.
export function lightRibbon(length) {
  const rows=8,margin=24,span=length/rows,stretch=span+2*margin;
  const row=d=>Math.floor(wrap(d,length)/span)%rows;
  const origin=i=>i*span-margin;
  const uv=(d,y,i=row(d),target=[],offset=0)=>{
    let f=d-origin(i);
    if(f<-length*.5)f+=length;
    if(f>length*.5)f-=length;
    const x=clamp(f/stretch,0,1),v=(i+.5-clamp(y,-23.5,23.5)/50)/rows;
    // Store the light-map samples straight into the WebGL UNORM16
    // attribute. The moving car's CPU lookup still uses full precision.
    if(target instanceof Uint16Array){
      target[offset]=Math.round(x*65535);
      target[offset+1]=Math.round(v*65535);
    }else{
      target[offset]=x;
      target[offset+1]=v;
    }
    return target;
  };
  return {row,origin,rows,span,stretch,uv};
}
