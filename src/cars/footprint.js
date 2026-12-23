import {CAR} from '../physics/spec.js';
import {carLayout} from './car-layout.js';

// Plan-view surfaces in metres about the centre of mass. The rear wing
// is narrower than the exposed tyres. Do not fill the air around it with
// a full-width bumper. The front wing and front wheels form one envelope.
const front=CAR.wheelbase*(1-CAR.frontFraction),rear=front-CAR.wheelbase;
const zone=(min,max,w)=>({x:(min+max)/2,h:(max-min)/2,w});
export const footprint=[
  zone(-2.42,rear-CAR.radius,.647),
  zone(rear-CAR.radius,rear+CAR.radius,1),
  zone(rear+CAR.radius,front-CAR.radius,.84),
  zone(front-CAR.radius,2.98,1)
];

// Cache only the fixed chassis dimensions. Some track tools supply just
// poses, in which case keep the original generic 5.4 m reference car.
const envelopes=new Map();
export function footprintFor(spec){
  if(!spec?.model)return footprint;
  if(envelopes.has(spec.model))return envelopes.get(spec.model);
  const l=carLayout(spec),[f,r]=l.axles;
  const F=f.x+l.shift,R=r.x+l.shift;
  const parts=[
    zone(l.rearEdge+l.shift,R-r.radius,l.tailSpan),
    zone(R-r.radius,R+r.radius,r.centre+r.half),
    zone(R+r.radius,F-f.radius,l.low?.795:l.modern?.82:.78),
    zone(F-f.radius,F+f.radius,f.centre+f.half)
  ];
  const tip=l.tip+l.shift;
  if(l.active){
    // SF-26 main plane leads the nose by 39 mm at the centre but the
    // outer footplates sit behind it. Approximate the sweep with slices.
    // Nest the slices back to the same chord so an impact deeper than a
    // single 30 mm step cannot pass through its leading edge in one tick.
    const start=F+f.radius;
    for(const [offset,width] of [[-.132,l.span+.004],[-.098,.56],[-.05,.395],[.009,.245],[.039,.124]]){
      parts.push(zone(start,tip+offset,width));
    }
  }else parts.push(zone(F+f.radius,tip,l.span));
  envelopes.set(spec.model,parts);
  return parts;
}
