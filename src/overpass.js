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

// Survey smoothing starts the right kink before the end of the bridge.
// A tangent at mid-span can put the last stone pier inside the lane.
// Fit a chord, then envelope the actual two flaring walls independently.
export function andersonFrame(track){
  const [a,b]=track.anderson,p=track.at(a),q=track.at(b);
  const d=(a+b)/2,dist=Math.hypot(q.x-p.x,q.y-p.y);
  const c=(q.x-p.x)/dist,s=(q.y-p.y)/dist,x=(q.x+p.x)/2,y=(q.y+p.y)/2;
  const centre={x,y,c,s,z:track.at(d).z,d,cross:0};
  function chord(side){
    let span=0;
    for(let k=a-9;k<b+9;k+=.25){
      const wall=track.at(k,side*protection(track,k,side).width);
      const dx=wall.x-x,dy=wall.y-y;
      if(Math.abs(dx*c+dy*s)<36.5)span=Math.max(span,side*(dy*c-dx*s));
    }
    return side*(span+1.08);
  }
  return {centre,left:chord(1),right:chord(-1)};
}
