import {S,mix,spline,tau,power,group,patch,joined,plate,path,rod,oval,box,label,apex,title} from './studio.js';
import {loop} from './body.js';
import {foil} from './aero.js';
import {badge} from './survival-cell.js';
import {intake,tCamera} from './cooling.js';

// 2023 RB19. The lower edge of the cooling inlet is well ahead of the
// upper lip. The outer face rolls towards the rear floor, leaving a deep
// concave passage beneath the radiator. Sections are in metres.
const ramp=spline([
  // X      inboard top    crest   outside  waist    low     turn     rail
  [-1.83,   .106,  .309,  .303,    .149,    .287,   .217,   .132,   .174],
  [-1.535,  .152,  .385,  .328,    .324,    .237,   .156,   .221,   .091],
  [-1.234,  .184,  .434,  .401,    .518,    .289,   .151,   .279,   .079],
  [-.944,   .201,  .503,  .471,    .654,    .36,    .177,   .323,   .086],
  [-.731,   .223,  .582,  .551,    .722,    .399,   .234,   .351,   .103],
  [-.513,   .231,  .624,  .594,    .769,    .453,   .277,   .369,   .128],
  [-.311,   .242,  .645,  .616,    .777,    .498,   .343,   .38,    .153],
  [-.129,   .249,  .647,  .637,    .756,    .549,   .403,   .376,   .208],
  [.016,    .26,   .638,  .634,    .719,    .562,   .458,   .358,   .264],
  [.126,    .258,  .626,  .621,    .681,    .564,   .482,   .353,   .383],
  [.218,    .254,  .619,  .612,    .637,    .56,    .498,   .326,   .493]
]);
function pod(x,t,s,h=0){
  const [k,a,b,w,c,f,q,r]=ramp(x);
  const e=Math.min(1,Math.max(0,(x+.076)/.294));
  const concavity=.041*Math.sin(Math.PI*(x+1.83)/2.048);
  const [z,y]=loop([
    k,a, mix(k,w,.36),mix(a,b,.655)-concavity, mix(k,w,.74),b,
    w-.032,b-(b-c)*.062, w,b-(b-c)*.435, w-.009,c,
    mix(q,w,.814),mix(c,f,.83),mix(q,w,.523),f, q,f-(f-r)*.29,
    k+.044,mix(f,r,.791), k,r, k-.021,mix(a,r,.523)
  ],t);
  const [lead]=loop([-.122,0,-.139,0,-.152,0,-.161,0,-.139,0,
    -.074,0,.033,0,.108,0,.143,0,.157,0,.183,0,.049,0],t);
  const theta=(t-2.34)*tau/12;
  return [x+lead*(.5-.5*Math.cos(e*Math.PI)),y+h*Math.cos(theta),s*(z+h*Math.sin(theta))];
}
export function radiators19(car,m){
  const o=group(car,'RB19 · underbite and downwash ramp');
  const word=label((g,w,h)=>apex(g,w/2,h/2,w*.952,h*.793,'#fafbff'));
  const mark=label((g,w,h)=>title(g,'V E C T O R',w/2,h/2,w*.934,h*.707,'#f2f6fa',false));
  for(const s of S){
    const p=(x,t,h=0)=>pod(x,t,s,h);
    const seam=u=>6.014+.568*Math.cos(u*Math.PI);
    for(const [a,b,n] of [[-1.83,-1.41,31],[-1.41,-.958,34],[-.958,-.298,52],[-.298,.016,29],[.016,.218,25]]){
      const x=u=>mix(a,b,u);
      joined(o,n,u=>{
        const k=seam((x(u)+1.83)/2.048);
        return [0,2.83,k-.049,k,9.946,12];
      },[[m.orange,30],[m.orange,34],[m.ember,2],[m.carbon,39],[m.orange,18]],
      (u,t)=>p(x(u),t),true);
    }
    // The overhanging lip is part of the section. Continue into a dark
    // narrowing duct with the radiator face set well back from the inlet.
    const mouth=(v,u,d)=>{
      const [x,y,z]=p(.218,v*12);
      return [x-d,mix(y,.557,u),mix(z,s*.446,u)];
    };
    patch(o,m.orange,9,132,(u,v)=>mouth(v,.116*u,-.007*Math.sin(Math.PI*u)),true);
    patch(o,m.carbon,28,132,(u,v)=>mouth(v,.116+.104*u,.285*u),true);
    patch(o,m.hole,8,132,(u,v)=>mouth(v,.22+.78*u,.285+.013*u),true);
    path(o,m.orange,Array.from({length:33},(_,i)=>p(.218,5.785+i*.149,.0023)),.0061,.782);
    path(o,m.black,Array.from({length:27},(_,i)=>p(.218,.103+i*.148,.0013)),.0053,.639);
    if(!o.userData.driving){
      for(let j=0;j<25;j++){
        const z=s*(.31+j*.011);
        rod(o,m.dark,[-.098,.51,z],[-.174,.596,z],.0022,.0022,8);
      }
    }
    patch(o,word,63,20,(u,v)=>p(-.582+s*(u-.5)*.829,mix(5.53,3.643,v),.0044));
    patch(o,mark,31,11,(u,v)=>p(-1.129+s*(u-.5)*.196,mix(5.602,4.183,v),.0042));
    path(o,m.satin,Array.from({length:38},(_,i)=>p(-.132,.168*i,.0004)),.0008);
    // Two-part stay of the rectangular mirror pod, connected to the
    // inner rail of the tub and the upper corner of the cooling inlet.
    const frame=group(o,'Mirror with lower aero slat');
    frame.position.set(.257,.708,s*.588);
    frame.rotation.y=s*.102;
    box(frame,m.black,[0,0,0],[.069,.048,.212]);
    oval(frame,m.orange,[.031,.002,0],[.038,.025,.106]);
    box(frame,m.carbon,[-.008,-.036,0],[.086,.009,.239]);
    box(frame,m.hole,[-.036,0,0],[.009,.044,.205]);
    box(frame,m.steel,[-.04,.003,0],[.003,.035,.199]);
    for(const z of [-.108,.108])box(frame,m.carbon,[.011,-.009,z],[.082,.069,.005]);
    path(o,m.black,[[.338,.645,s*.222],[.312,.662,s*.335],[.266,.664,s*.521]],.012,.55);
    path(o,m.carbon,[[.257,.678,s*.646],[.13,.643,s*.657],p(.218,3.346)],.0085);
    rod(o,m.titanium,[.247,.664,s*.506],[.24,.514,s*.488],.0028);
  }
}

// The upper shoulder is a separate volume from the sidepod. Its long,
// high shelf carries air to the outlets either side of the central pipe.
const cover=spline([
  // X     crest  spine  upper  shelf   width   base   waist
  [-2.07,  .65,   .034,  .589,  .57,    .243,   .386,  .178],
  [-1.91,  .667,  .029,  .61,   .596,   .277,   .324,  .216],
  [-1.72,  .719,  .026,  .651,  .621,   .291,   .242,  .218],
  [-1.439, .799,  .016,  .688,  .648,   .307,   .216,  .227],
  [-1.148, .869,  .018,  .718,  .65,    .334,   .198,  .239],
  [-.906,  .923,  .026,  .738,  .644,   .383,   .169,  .267],
  [-.697,  .961,  .051,  .765,  .664,   .41,    .204,  .278],
  [-.579,  .971,  .077,  .793,  .686,   .406,   .214,  .282],
  [-.468,  .973,  .091,  .814,  .7,     .379,   .248,  .279],
  [-.325,  .765,  .116,  .73,   .693,   .373,   .308,  .277],
  [-.191,  .718,  .135,  .7,    .673,   .367,   .331,  .286]
]);
function back(x,t,s,d=0){
  const [h,n,b,c,w,y,e]=cover(x);
  const [z,r]=spline([
    [0,0,h],[.681,n*.636,h-.009],[1.63,n,b+.037],[2.131,n+.041,b],
    [2.884,n+.113,c+.021],[3.49,w*.73,c+.017],[3.92,w-.036,c+.017],
    [4.352,w,c-.009],[5,w-.034,c-.079],[5.631,w-.025,mix(c,y,.533)],
    [6.5,e,y],[7,.106,y-.054],[8,0,y-.074]
  ])(t);
  const a=t<2.7?Math.PI/2:(t-3.286)*.687;
  return [x,r+d*Math.cos(a),s*(z+d*Math.sin(a))];
}
export function cowling19(car,m,l){
  const o=group(car,'RB19 · cooling shelf and roll structure');
  const number=badge(m,'Fin number'),at=-.545,tail=-2.07;
  const flash=label((g,w,h)=>title(g,'A P E X',w*.5,h*.5,w*.92,h*.801,'#faf6ef'));
  const line=label((g,w,h)=>title(g,'R A C I N G',w*.5,h*.5,w*.948,h*.71,'#f0b849',false));
  for(const s of S){
    const p=(x,t,d)=>back(x,t,s,d);
    for(const [a,b,n] of [[tail,-1.58,48],[-1.58,-.794,66],[-.794,at,24]]){
      const shell=(u,t)=>p(mix(a,b,u),t);
      joined(o,n,()=>[0,3.67,4.823,4.884,6.121,8],
        [[m.orange,53],[m.orange,21],[m.ember,2],[m.orange,22],[m.carbon,21]],shell);
    }
    patch(o,m.orange,38,43,(u,v)=>{
      const q=p(mix(at,-.191,u),2.616+v*3.523);
      return [q[0],mix(q[1],.673-.025*v,u**3),mix(q[2],s*(.271+.031*v),u**3)];
    });
    patch(o,m.orange,24,27,(u,v)=>{
      const q=p(at,2.916+.683*v);
      return [at+.264*u,mix(q[1],.693-.022*v,u),mix(q[2],s*.251*v,u)];
    });
    patch(o,m.ember,22,28,(u,v)=>{
      const [x,y,z]=lip(Math.PI*(.563+.437*v),1);
      return [x+.073*u,mix(y,.691,u),mix(s*z,s*(1-v)*.21,u)];
    });
    // Number and lettering on the vertical flank, separate from the
    // tapering line marking the outer lip of the shelf.
    patch(o,number,28,19,(u,v)=>p(-1.507+s*(u-.5)*.262,mix(2.476,.931,v),.0041));
    patch(o,flash,41,21,(u,v)=>p(-1.039+s*(u-.5)*.572,mix(2.504,1.063,v),.0048));
    patch(o,line,36,11,(u,v)=>p(-.743+s*(u-.5)*.431,mix(4.758,4.108,v),.0049));
    path(o,m.satin,Array.from({length:19},(_,i)=>p(-.592,i*.272,.001)),.00085);
    // Flow conditioners on the flanks of the airbox.
    foil(o,m.black,(u,v)=>[-.368-.156*v-.023*u,.854+.041*v-.002*u,
      s*(.066+.187*u-.022*u*v)],.007,28);
    plate(o,m.orange,[[-.449,.83],[-.416,.859],[-.554,.889],[-.559,.865]],s*.207,.005,.001);
    rod(o,m.satin,[-.447,.831,s*.08],[-.486,.874,s*.171],.004);
    const exit=(v,u)=>{
      const [x,y,z]=p(tail,8*v);
      return [x+.18*u,mix(y,.495,.271*u),z*(1-.206*u)];
    };
    patch(o,m.dark,17,81,(u,v)=>exit(v,u));
    patch(o,m.hole,6,86,(u,v)=>{
      const [x,y,z]=exit(v,1);return [x+.009*u,mix(y,.495,u),z*(1-u)];
    });
    path(o,m.carbon,Array.from({length:36},(_,i)=>exit(i/35,0)),.0054);
    path(o,m.ember,[[tail,.467,s*.212],[-1.919,.451,s*.243],[-1.777,.444,s*.261]],.003);
  }
  function lip(a,k){
    const c=power(Math.cos(a),.977),q=power(Math.sin(a),.914);
    return [-.333-.018*c,.876+.093*k*c,.106*k*q*(1-.043*c)];
  }
  intake(o,m,lip,a=>back(at,Math.min(a,tau-a)*2.843/Math.PI,a<Math.PI?1:-1),{paint:m.ember,depth:.198});
  tCamera(o,m,-.481,.961,.141);
  const x=l.rear-.328,y=.49;
  rod(o,m.titanium,[l.rear+.24,y-.068,0],[x,y,0],.069,.063,48);
  rod(o,m.hole,[x,y,0],[x-.006,y+.0007,0],.058,.058,48);
  path(o,m.steel,Array.from({length:33},(_,i)=>[x-.001,y+.06*Math.sin(tau*i/32),.06*Math.cos(tau*i/32)]),.002);
}

// Deeply scooped four-element nose wing. All wing tips wrap upward
// into the outer fence, whose rear corner is much higher than the flap.
export function front19(car,m,l){
  const o=group(car,'RB19 · four-element inboard-loaded front wing');
  const span=spline([
    // half-span     leading    trailing    slot heights
    [0,     2.775,2.344,.071,.108,.137,.161,.184],
    [.142,  2.746,2.329,.084,.122,.153,.183,.213],
    [.269,  2.712,2.293,.095,.13,.155,.191,.228],
    [.396,  2.676,2.233,.11, .139,.17,.212,.252],
    [.508,  2.628,2.161,.117,.146,.178,.227,.266],
    [.684,  2.556,2.046,.114,.133,.164,.205,.247],
    [.811,  2.521,1.977,.102,.127,.151,.185,.215],
    [.923,  2.47, 1.959,.093,.121,.134,.163,.197],
    [.971,  2.453,1.973,.097,.116,.137,.166,.197]
  ]);
  const marks=label((g,w,h)=>apex(g,w/2,h/2,w*.951,h*.763,'#fffefd'));
  const number=badge(m,'Endplate serial');
  const limits=[0,.355,.645,.839,1];
  const w=[.971,.959,.944,.927];
  const planes=[];
  for(let i=0;i<4;i++){
    const panel=(u,t)=>{
      const z=(2*u-1)*w[i],q=Math.abs(z);
      const [a,b,...heights]=span(q);
      const tip=Math.max(0,(q-w[i]+.069)/.069);
      const x=mix(a,b,mix(limits[i]-(i?.034:0),limits[i+1],t));
      return [x,mix(heights[i]+(i?.011:0),heights[i+1],.387*t+.613*t*t)
        +tip**3*(.099-.016*i)-.0035*Math.sin(t*Math.PI),z];
    };
    planes.push(foil(o,i===0?m.orange:m.carbon,panel,i===0?.013:.009,144));
  }
  for(const s of S){
    const point=(j,z,t,d)=>planes[j](.5+s*z/(w[j]*2),t,1,d);
    patch(o,marks,39,11,(u,v)=>point(1,.49+s*(.5-u)*.563,.161+.693*v,.0018));
    patch(o,marks,39,9,(u,v)=>point(3,.563+s*(.5-u)*.299,.135+.795*v,.0018));
    patch(o,m.ember,48,3,(u,v)=>point(3,.081+.818*u,.952+.048*v,.0009));
    const contour=[[2.469,.108],[2.452,.179],[2.415,.237],[2.352,.303],[2.235,.378],
      [2.122,.435],[2.014,.469],[1.976,.469],[1.953,.448],[1.943,.137],[1.992,.089],
      [2.269,.087],[2.417,.091]];
    const z=y=>.971-(y-.104)*.133;
    const panel=plate(o,m.orange,contour,0,.01,.0026);
    const pos=panel.geometry.attributes.position;
    for(let i=0;i<pos.count;i++)pos.setZ(i,pos.getZ(i)+s*z(pos.getY(i)));
    panel.geometry.computeVertexNormals();
    const edge=(x,y,d=0)=>[x,y,s*(z(y)+d)];
    path(o,m.carbon,contour.slice(0,9).map(([x,y])=>edge(x,y,.0003)),.0043);
    patch(o,number,29,14,(u,v)=>{
      const x=2.131+s*(u-.5)*.216;
      return edge(x,.279+.111*v-(x-2.131)*.228,.0094);
    });
    foil(o,m.black,(u,v)=>edge(2.383-.398*v-.018*u,.185+.091*v**2+.011*u,
      .002+u*.041*Math.sin(2.912*v)),.0052,17);
    foil(o,m.carbon,(u,v)=>[2.445-.511*v,.085+.009*v+.005*Math.cos(6.24*u),s*(.908+.087*u)],.005,22);
    for(let i=0;i<3;i++){
      for(const at of [[.246,.56,.805],[.181,.341,.681,.872],[.156,.264,.547,.789]][i]){
        const a=point(i,at,.927),b=point(i+1,at,.195,.0019);
        rod(o,m.titanium,a,b,.0036,.0026,9);
        oval(o,m.black,b,[.013,.0035,.006]);
      }
      const q=point(i+1,w[i+1],.582);
      rod(o,m.carbon,q,edge(q[0],q[1]),.006);
    }
    for(const at of [.166,.869]){
      const c=point(2,at,.76),e=point(3,at,.55);
      path(o,m.carbon,[point(1,at,.799),c,e],.0032);
      rod(o,m.titanium,e,[e[0],e[1]+.023,e[2]],.0036);
      oval(o,m.black,e,[.019,.009,.008]);
    }
  }
}
