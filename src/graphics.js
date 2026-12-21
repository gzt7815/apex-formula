// Cap the backing store, not a percentage of the last frame rate. In
// particular, native 3440x1440 and 3840x2160 displays fit at 1:1.
export const adaptiveSteps=[.64,.75,.87,1,1.14,1.28];
export const initialStep=adaptiveSteps.indexOf(1);
// Smooth starts within its existing minimum budget. Grow only after a
// sustained run of completed frames. Native and fine remain fixed.
export const openingStep=quality=>quality==='fast'?0:initialStep;
export function renderScale(width,height,dpr,quality='native',step=initialStep) {
  if(quality==='fast'){
    // Keep a small canvas at its chosen size. Only larger buffers have
    // room to shed pixels. The ceiling also applies on high-DPI displays.
    const pixels=width*height;
    const ceiling=Math.min(Math.max(1,dpr)*.75,1,Math.sqrt(1152000/pixels));
    const floor=Math.min(ceiling,Math.sqrt(518400/pixels));
    return Math.max(floor,ceiling*adaptiveSteps[Math.min(step,initialStep)]);
  }
  if(quality==='auto'){
    const native=Math.min(2,Math.max(1,dpr));
    const start=Math.min(native,Math.sqrt(1600000/(width*height)));
    return Math.min(native,start*adaptiveSteps[step]);
  }
  const fine=quality==='fine';
  return Math.min(Math.max(1,dpr)*(fine?1.35:1),fine?2.7:2,Math.sqrt((fine?10800000:8400000)/(width*height)));
}

// These settings influence drawing only. Visibility and the grid's
// collision envelope, braking distances and AI are independent.
const standard={asphalt:8,landscape:8,antialias:true,compact:false,displayWidth:512,mirrors:896,rearRange:380,
  full:36,middle:104,rearMiddle:36,mirrorInterval:.061,blurPairs:6};
const fast={asphalt:4,landscape:2,antialias:false,compact:true,displayWidth:320,mirrors:560,rearRange:220,
  full:14,middle:65,rearMiddle:28,mirrorInterval:.061,blurPairs:3};
// Let the existing completed-frame controller handle hysteresis. Shed
// scenery-independent work instead of cutting the minimum pixel budget.
const busy={...fast,full:6.8,middle:31,rearMiddle:12,mirrorInterval:.092};
export function detailFor(quality,step=initialStep){
  if(quality!=='fast')return standard;
  return step<=1?busy:fast;
}
