// The initial photograph and the first interactive frame must have one
// projection, including on a portrait phone and a wide-screen monitor.
export const overview={eye:[4.9,2.44,7.68],aim:[.36,.47,0],wide:3.31,tall:1.42,drop:.037};

// A still inspection can supersample beyond the physical panel resolution.
// While the user is dragging, cap fill rate and return to full quality at rest.
// These limits apply only to display bays, never to driving or the HUD.
export function inspectionRatio(w,h,moving=false){
  const compact=matchMedia('(pointer: coarse)').matches;
  const pixels=compact?(moving?1.75e6:4.15e6):(moving?3.1e6:8.36e6);
  const scale=moving?Math.min(1.5,Math.max(1.2,devicePixelRatio)):Math.min(3,Math.max(2,devicePixelRatio*1.22));
  return Math.min(scale,(moving?2440:4096)/Math.max(w,h),Math.sqrt(pixels/(w*h)));
}
