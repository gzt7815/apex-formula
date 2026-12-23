import {specFor} from '../physics/formula-specs.js';

// Body axes in metres, relative to the cockpit. +X is forward. The centre
// of gravity is a separate origin, shared by physics, pit tools and cameras.
// Axle measurements and plan-view landmarks are exterior reconstructions.
const drawings={
  //            front   tip    rear span  front span  seat drop   front link  rear link
  apex:       [1.41, 2.594, .582,.931,  0,    'push','push'],
  sf25:       [1.49, 2.705, .615,1,    0,    'pull','pull'],
  rb19:       [1.49, 2.706, .615,1,    0,    'pull','push'],
  rb9:        [1.44, 2.412, .375,.90, .025, 'push','pull'],
  mp427:      [1.46, 2.421, .375,.90, .027, 'push','pull'],
  // Longitudinal datum fitted to overall length including both wings.
  bgp001:     [1.429, 2.328, .375,.90, .041, 'push','push'],
  f2004:      [1.257, 2.158, .50, .70, .065, 'push','push'],
  mp44:       [1.11, 1.967, .50, .779,.135, 'pull','push']
};

export function carLayout(vehicle){
  const spec=specFor(vehicle),id=spec.model;
  const [front,tip,tailSpan,span,drop,foreLink,aftLink]=drawings[id];
  const rear=front-spec.wheelbase,shift=spec.wheelbase*(1-spec.frontFraction)-front;
  // The nominal contact band, inflated section and wheel flange are
  // distinct sizes. FIA C10.7.2 (2026), 10.7 (2023/25) and 12.4 (2012/13)
  // specify mounting dimensions. Casing bulges are reconstruction values.
  const covered=id==='sf25'||id==='rb19',modern=spec.rim===18;
  const axles=[true,false].map(f=>{
    const half=id==='apex'?(f?.17:.215):covered?(f?.18:.225):id==='mp44'?(f?.155:.222):
      f?.163:id==='f2004'?.19:.1875;
    const centre=(f?spec.frontTrack:spec.rearTrack)*.5;
    const bead=id==='apex'?(f?.1575:.20065):covered?(f?.16765:.21465):
      id==='mp44'?half-(f?.01235:.01035):f?.1524:.174;
    const recess=id==='mp44'?(f?.061:.109):id==='f2004'?(f?.041:.071):
      id==='bgp001'?.033:modern?.043:.022;
    return {x:f?front:rear,front:f,centre,half,radius:f?spec.frontRadius:spec.radius,
      link:f?foreLink:aftLink,inner:centre-half,bead,face:covered?bead+.002:bead-recess,
      tread:id==='mp44'?half-.021:(f?spec.frontWidth:spec.rearWidth)*.5};
  });
  return {id,spec,modern,covered,front,rear,shift,tip,tailSpan,span,drop,axles,
    active:id==='apex',low:id==='mp44',rearEdge:rear-(modern?.755:id==='mp44'?.662:.585)};
}
