import {wrap} from './circuit.js';
import {clamp} from './spec.js';

export const sun=[5.4,8,8.8];
export const starter=45;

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
  const uv=(d,y,i=row(d))=>{
    let f=d-origin(i);
    if(f<-length*.5)f+=length;
    if(f>length*.5)f-=length;
    return [clamp(f/stretch,0,1),(i+.5-clamp(y,-23.5,23.5)/50)/rows];
  };
  return {row,origin,rows,span,stretch,uv};
}
