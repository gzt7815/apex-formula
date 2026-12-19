// A still inspection can supersample beyond the physical panel resolution.
// While the user is dragging, cap fill rate and return to full quality at rest.
// These limits apply only to display bays, never to driving or the HUD.
export function inspectionRatio(w,h,moving=false){
  const compact=matchMedia('(pointer: coarse)').matches;
  const pixels=compact?(moving?1.75e6:4.15e6):(moving?3.1e6:8.36e6);
  const scale=moving?Math.min(1.5,Math.max(1.2,devicePixelRatio)):Math.min(3,Math.max(2,devicePixelRatio*1.22));
  return Math.min(scale,(moving?2440:4096)/Math.max(w,h),Math.sqrt(pixels/(w*h)));
}
