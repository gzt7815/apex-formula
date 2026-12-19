import {protection} from './barriers.js';

// An overpass crosses at an angle to the racing surface. The deck is
// horizontal. The road can dip, rise, or curve underneath it.
export function deckFrame(track,{d,angle}){
  const {x,y,z,heading}=track.at(d);
  return {x,y,z,c:Math.cos(heading+angle),s:Math.sin(heading+angle)};
}
export function deckPiers(track,deck){
  const {x,y,c,s}=deckFrame(track,deck);
  const slots=[];
  for(const side of [-1,1]){
    for(let u=12;u<deck.span/2-1;u+=1){
      const pos=side*u;
      let safe=true;
      // Include both ends of the beam seat as well as the pedestal.
      for(const y0 of [-.5,0,.5]){
        const off=y0*deck.width;
        const a=track.project(x+pos*c-off*s,y+pos*s+off*c);
        if(Math.abs(a.offset)<protection(track,a.d,Math.sign(a.offset)).width+3.1){
          safe=false;break;
        }
      }
      if(safe){slots.push(pos);break;}
    }
  }
  return slots;
}
