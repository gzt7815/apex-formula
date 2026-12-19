import {relief} from './relief.js';

// Visual terrain only. Heights are relative to each circuit's timing line,
// so a fixed negative scenery height is not below every asphalt surface.
export function landscapeFloor(track) {
  const sections=track.sections;
  if(!sections?.length)return -29;
  let lowest=Infinity;
  for(const {z,cross,edge} of sections)
    lowest=Math.min(lowest,z-Math.abs(cross)*Math.max(45,edge));
  return Math.floor(Math.min(lowest,relief(track)?.low??lowest)-(track.id==='abudhabi'?11:6));
}

// The terrain grid is coarser than the track and spans both verges.
// Crossfall extends two metres past the painted edge (see sectionAt).
// At Madrid T12 that edge can be over two metres below the centre.
export const roadCeiling=p=>p.z-1.15-Math.abs(p.cross)*(p.edge+2);

// Do not let a sloping roadside skirt extend farther than the surveyed
// clearance to another part of the course, especially in a deep valley.
export function shoulderLimit(track,d,side,inner) {
  const clearance=side>0?track.clearance?.left:track.clearance?.right;
  if(!clearance)return Math.max(inner,45);
  const i=((Math.round(d/track.step)%clearance.length)+clearance.length)%clearance.length;
  return Math.max(inner,Math.min(45,clearance[i]-.25));
}
